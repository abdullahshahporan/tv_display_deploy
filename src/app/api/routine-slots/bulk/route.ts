// ==========================================
// API: /api/routine-slots/bulk
// Bulk import routine slots into DB.
// Auto-creates missing courses and rooms. Outside teachers remain routine-only.
// ==========================================

import { NextRequest, NextResponse } from 'next/server';
import { routineConflict, routineCandidateFromRow, validateRoutineTime } from '@/lib/routineValidation';
import { badRequest, guardSupabase, internalError } from '@/lib/apiResponse';
import { requireServerSession } from '@/lib/serverAuth';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabaseAdmin';

// ── Types ──────────────────────────────────────────────

interface ParsedSlot {
  day_of_week: number;
  start_time: string;
  end_time: string;
  course_code: string;
  course_title: string;
  course_type: string;
  class_label?: string;
  slot_kind?: 'class' | 'supervisor';
  teacher_name: string;
  room_number: string | null;
  section: string;
  term: string;
  session: string;
}

interface BulkResult {
  inserted: number;
  updated: number;
  skipped: number;
  errors: string[];
  created_courses: string[];
  created_rooms: string[];
  created_teachers: string[];
}

// ── Helpers ────────────────────────────────────────────

/** Normalize time to HH:MM:SS format */
function normalizeTime(t: string): string {
  const parts = t.split(':');
  if (parts.length === 2) return `${parts[0].padStart(2, '0')}:${parts[1]}:00`;
  return t;
}

/** Derive term from course code digits e.g. "CSE 3201" → "3-2" */
function deriveTermFromCode(code: string): string | null {
  const digits = code.replace(/[^0-9]/g, '');
  if (digits.length >= 2) {
    const year = parseInt(digits[0]);
    const sem = parseInt(digits[1]);
    if (year >= 1 && year <= 4 && sem >= 1 && sem <= 2) {
      return `${year}-${sem}`;
    }
  }
  return null;
}

/** Normalize course code: "CSE3201" → "CSE 3201", trim, uppercase */
function normalizeCourseCode(raw: string): string {
  let code = raw.trim().toUpperCase();
  code = code.replace(/([A-Z])(\d)/, '$1 $2');
  return code;
}

// ── POST Handler ───────────────────────────────────────

export async function POST(request: NextRequest) {
  // ── Auth guard ──
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;

  const guard = guardSupabase(isSupabaseAdminConfigured());
  if (guard) return guard;

  try {
    const body = await request.json();
    const slots: ParsedSlot[] = body.slots || body.items || [];

    if (!Array.isArray(slots) || slots.length === 0) {
      return badRequest('slots/items array is required');
    }

    const db = getSupabaseAdmin();

    const result: BulkResult = {
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: [],
      created_courses: [],
      created_rooms: [],
      created_teachers: [],
    };

    // ── Batch pre-fetch all reference data ──
    const [
      { data: allRooms, error: roomsError },
      { data: allCourses, error: coursesError },
      { data: allTeachers, error: teachersError },
      { data: allOfferings, error: offeringsError },
      { data: allSlots, error: slotsError },
    ] = await Promise.all([
      db.from('rooms').select('room_number'),
      db.from('courses').select('id, code'),
      db.from('teachers').select('user_id, full_name, teacher_uid'),
      db.from('course_offerings').select('id, course_id, teacher_user_id, external_teacher_name, term, session'),
      db.from('routine_slots').select('id, offering_id, day_of_week, start_time, end_time, section, room_number, class_label, slot_kind, valid_from, valid_until, course_offerings(course_id, teacher_user_id, external_teacher_name, term, session)'),
    ]);
    const lookupError = roomsError || coursesError || teachersError || offeringsError || slotsError;
    if (lookupError) throw lookupError;

    const workingSlots: Record<string, unknown>[] = [...(allSlots || [])];
    const roomSet = new Set((allRooms || []).map(r => r.room_number));
    const courseMap = new Map((allCourses || []).map(c => [c.code, c.id]));
    const teacherList = allTeachers || [];
    const teacherByName = new Map(teacherList.map(t => [t.full_name.toLowerCase(), t.user_id]));
    const teacherByCode = new Map(teacherList.map(t => [t.teacher_uid.toUpperCase(), t.user_id]));
    const offeringIndex = new Map(
      (allOfferings || []).map(o => [`${o.course_id}:${o.teacher_user_id || o.external_teacher_name || 'supervisor'}:${o.term}:${o.session}`, o.id]),
    );
    const slotIndex = new Map(
      (allSlots || []).map(s => [`${s.offering_id}:${s.day_of_week}:${s.start_time}:${s.end_time}:${s.section || ''}:${s.room_number || ''}:${s.class_label || ''}`, s.id]),
    );

    // ── Process slots sequentially but with in-memory lookups ──
    // We still insert missing resources one at a time (they are rare)
    // but the core lookup path is O(1) in-memory.

    for (const slot of slots) {
      try {
        if (!slot || typeof slot.course_code !== 'string' || !slot.course_code.trim()) { result.errors.push('Each row needs a course code'); continue; }
        const courseCode = normalizeCourseCode(slot.course_code);
        const term = slot.term || deriveTermFromCode(courseCode) || '';
        const session = slot.session || '';
        const section = slot.section || '';
        const slotKind = slot.slot_kind || 'class';
        const classLabel = String(slot.class_label || '').trim();
        const roomNumber = slotKind === 'supervisor' ? null : String(slot.room_number || '').trim();
        if (!['class', 'supervisor'].includes(slotKind) ||
            (slotKind === 'class' && (!roomNumber || !String(slot.teacher_name || '').trim())) ||
            (slotKind === 'supervisor' && (slot.room_number || slot.teacher_name))) {
          result.errors.push(`${courseCode}: class slots need a teacher and room; supervisor slots need neither.`);
          continue;
        }
        if (!/^[1-4]-[12]$/.test(term) || !/^\d{4}-\d{4}$/.test(session) || !/^[A-Z]$/.test(section)) {
          result.errors.push(`${courseCode}: invalid term, session or section.`);
          continue;
        }
        const timeError = validateRoutineTime(slot.day_of_week, slot.start_time, slot.end_time);
        if (timeError) { result.errors.push(`${courseCode}: ${timeError}`); continue; }
        const teacherCodes = slotKind === 'supervisor' ? [''] : [...new Set(String(slot.teacher_name || '').split('/').map(code => code.trim().toUpperCase()).filter(Boolean))];
        if (teacherCodes.length === 0 || teacherCodes.some(code => code && !/^[A-Z0-9]{1,12}$/.test(code))) {
          result.errors.push(`${courseCode}: teacher codes must be letters or digits separated by /.`);
          continue;
        }

        // 1. Room — check in-memory first
        if (roomNumber && !roomSet.has(roomNumber)) {
          const isLab = /lab/i.test(roomNumber);
          const { error: roomErr } = await db
            .from('rooms')
            .insert({
              room_number: roomNumber,
              building_name: 'Academic Building',
              capacity: isLab ? 60 : 80,
              room_type: isLab ? 'lab' : 'classroom',
              is_active: true,
            });
          if (roomErr) {
            // Might be a race-condition duplicate, that's OK
            if (!roomErr.message.includes('duplicate') && !roomErr.message.includes('unique')) {
              result.errors.push(`Room "${roomNumber}": ${roomErr.message}`);
              continue;
            }
          } else {
            result.created_rooms.push(roomNumber);
          }
          roomSet.add(roomNumber);
        }

        // 2. Course — check in-memory
        let courseId = courseMap.get(courseCode);
        if (!courseId) {
          const credit = /lab|sessional/i.test(slot.course_type) ? 1.5 : 3;
          const { data: newCourse, error: courseErr } = await db
            .from('courses')
            .insert({
              code: courseCode,
              title: slot.course_title || `Course ${courseCode}`,
              credit,
              course_type: /lab|sessional/i.test(slot.course_type) ? 'Lab' : /project|thesis/i.test(slot.course_type) ? 'Project' : 'Theory',
            })
            .select('id')
            .single();

          if (courseErr) {
            result.errors.push(`Course "${courseCode}": ${courseErr.message}`);
            continue;
          }
          courseId = newCourse.id;
          courseMap.set(courseCode, courseId);
          result.created_courses.push(courseCode);
        }

        // One combined CSV cell creates one slot per teacher. The display groups them.
        const pending: { key: string; insert: Record<string, unknown>; candidate: Record<string, unknown> }[] = [];
        for (const teacherName of teacherCodes) {
          const teacherUserId = teacherName ? teacherByCode.get(teacherName) || teacherByName.get(teacherName.toLowerCase()) || null : null;
          const offeringKey = `${courseId}:${teacherUserId || teacherName || 'supervisor'}:${term}:${session}`;
          let offeringId = offeringIndex.get(offeringKey);

          if (!offeringId) {
            const { data: newOffering, error: oErr } = await db
              .from('course_offerings')
              .insert({ course_id: courseId, teacher_user_id: teacherUserId,
                external_teacher_name: teacherUserId || slotKind === 'supervisor' ? null : teacherName, term, session, is_active: true })
              .select('id')
              .single();

            if (oErr) {
              throw new Error(`Offering ${teacherName}: ${oErr.message}`);
            }
            offeringId = newOffering.id;
            offeringIndex.set(offeringKey, offeringId);
          }

          const startTime = normalizeTime(slot.start_time);
          const endTime = normalizeTime(slot.end_time);
          const baseKey = `${offeringId}:${slot.day_of_week}:${startTime}:${endTime}:${section}:${roomNumber || ''}:`;
          const slotKey = `${baseKey}${classLabel}`;
          if (slotIndex.has(slotKey)) {
            result.skipped++;
            continue;
          }
          const candidate = { room_number: roomNumber, day_of_week: slot.day_of_week, start_time: startTime,
            end_time: endTime, section, class_label: classLabel, valid_from: null, valid_until: null,
            course_offerings: { course_id: courseId, teacher_user_id: teacherUserId,
              external_teacher_name: teacherUserId ? null : teacherName, term, session } };
          const clash = workingSlots.concat(pending.map(item => item.candidate))
            .map(existing => routineConflict(routineCandidateFromRow(candidate), routineCandidateFromRow(existing))).find(Boolean);
          if (clash) throw new Error(clash);
          pending.push({ key: slotKey, candidate, insert: { offering_id: offeringId, room_number: roomNumber,
            day_of_week: slot.day_of_week, start_time: startTime, end_time: endTime, section,
            class_label: classLabel || null, slot_kind: slotKind } });
        }
        if (pending.length) {
          const { data: insertedRows, error: insertError } = await db.from('routine_slots')
            .insert(pending.map(item => item.insert)).select('id, offering_id');
          if (insertError) throw insertError;
          for (const item of pending) {
            const inserted = insertedRows?.find(row => row.offering_id === item.insert.offering_id);
            if (!inserted) throw new Error('Imported slot was not returned');
            result.inserted++;
            slotIndex.set(item.key, inserted.id);
            workingSlots.push({ ...item.candidate, id: inserted.id });
          }
        }
      } catch (slotErr: unknown) {
        const msg = slotErr instanceof Error ? slotErr.message : 'Unknown error';
        result.errors.push(`${slot.course_code}: ${msg}`);
      }
    }

    return NextResponse.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Bulk import failed';
    return internalError(msg);
  }
}
