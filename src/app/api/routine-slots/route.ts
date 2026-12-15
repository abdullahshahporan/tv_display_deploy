// ==========================================
// API: /api/routine-slots
// Single Responsibility: HTTP layer — delegates to Supabase
// DRY: Uses shared query constants & response helpers
// ==========================================

import { routineConflict, routineCandidateFromRow, validateRoutineTime, validateRoutineDates, type RoutineCandidate } from '@/lib/routineValidation';
import { badRequest, conflict, guardSupabase, internalError, noContent, notFound, ok } from '@/lib/apiResponse';
import { buildStudentAudience, createNotification, notifyTeacherScheduleChanged } from '@/lib/notifications';
import { ROUTINE_SLOT_WITH_DETAILS } from '@/lib/queryConstants';
import { requireServerSession } from '@/lib/serverAuth';
import { isSupabaseConfigured, supabase } from '@/lib/supabaseServer';
import { requireField, requireFields } from '@/lib/validators';
import { resolveTvScheduleRange } from '@/services/tvScheduleResolver';
import { NextRequest, NextResponse } from 'next/server';

// ── Helpers ────────────────────────────────────────────

function extractErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function normalizeValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function formatSlotDate(slot: Record<string, unknown>): string {
  const validFrom = normalizeValue(slot.valid_from);
  const validUntil = normalizeValue(slot.valid_until);
  if (validFrom && validUntil && validFrom !== validUntil) {
    return `${validFrom} to ${validUntil}`;
  }
  return validFrom || 'the updated schedule';
}

async function sendStudentScheduleNotification(
  type: 'class_cancelled' | 'class_rescheduled' | 'makeup_class',
  slot: Record<string, unknown>,
) {
  const offering = slot.course_offerings as {
    term?: string;
    courses?: { code?: string; title?: string };
  } | null;

  const courseCode = offering?.courses?.code?.trim();
  if (!courseCode) return;

  const courseTitle = offering?.courses?.title?.trim() || courseCode;
  const audience = buildStudentAudience({
    courseCode,
    term: offering?.term ?? null,
    section: normalizeValue(slot.section),
  });
  const room = normalizeValue(slot.room_number) || 'TBA';
  const startTime = normalizeValue(slot.start_time) || 'TBA';
  const endTime = normalizeValue(slot.end_time) || 'TBA';
  const scheduleDate = formatSlotDate(slot);
  const dayIndex = typeof slot.day_of_week === 'number' ? slot.day_of_week : Number(slot.day_of_week ?? -1);
  const dayLabel = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayIndex] || 'the updated day';
  const isDateScoped = !!normalizeValue(slot.valid_from);

  const payloadByType = {
    makeup_class: {
      title: `Makeup class scheduled for ${courseCode}`,
      body: `${courseTitle} has a makeup class on ${scheduleDate}, ${startTime}-${endTime}, Room ${room}.`,
    },
    class_rescheduled: {
      title: `Class rescheduled for ${courseCode}`,
      body: isDateScoped
        ? `${courseTitle} now runs on ${scheduleDate}, ${startTime}-${endTime}, Room ${room}.`
        : `${courseTitle} now runs on ${dayLabel}, ${startTime}-${endTime}, Room ${room}.`,
    },
    class_cancelled: {
      title: `Class cancelled for ${courseCode}`,
      body: isDateScoped
        ? `${courseTitle} on ${scheduleDate}, ${startTime}-${endTime} has been cancelled.`
        : `The ${dayLabel} ${startTime}-${endTime} class for ${courseTitle} has been cancelled.`,
    },
  }[type];

  await createNotification({
    type,
    title: payloadByType.title,
    body: payloadByType.body,
    targetType: audience.targetType,
    targetValue: audience.targetValue,
    targetYearTerm: audience.targetYearTerm,
    createdByRole: 'ADMIN',
    metadata: {
      offering_id: slot.offering_id,
      course_code: courseCode,
      course_title: courseTitle,
      room_number: room,
      start_time: startTime,
      end_time: endTime,
      valid_from: normalizeValue(slot.valid_from),
      valid_until: normalizeValue(slot.valid_until),
    },
    dedupeKey: `${type}:${slot.id}:${normalizeValue(slot.valid_from) || 'weekly'}:${startTime}:${endTime}:${room}`,
  });
}

/** Notify the teacher who owns the offering about their schedule change. */
async function sendTeacherScheduleNotification(
  type: 'class_cancelled' | 'class_rescheduled' | 'makeup_class' | 'new_schedule',
  slot: Record<string, unknown>,
) {
  try {
    const offeringId = slot.offering_id as string | null;
    if (!offeringId) return;

    // Fetch teacher_user_id from course_offerings (not included in ROUTINE_SLOT_WITH_DETAILS)
    const { data: offeringRow } = await supabase
      .from('course_offerings')
      .select('teacher_user_id')
      .eq('id', offeringId)
      .maybeSingle();

    const teacherUserId = offeringRow?.teacher_user_id as string | null;
    if (!teacherUserId) return;

    const offering = slot.course_offerings as { term?: string; courses?: { code?: string; title?: string } } | null;
    const courseCode = offering?.courses?.code?.trim();
    if (!courseCode) return;

    const courseTitle = offering?.courses?.title?.trim() || courseCode;
    const dayIndex = typeof slot.day_of_week === 'number' ? slot.day_of_week : Number(slot.day_of_week ?? -1);
    const dayLabel = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayIndex] ?? 'the updated day';

    await notifyTeacherScheduleChanged({
      teacherUserId,
      courseCode,
      courseTitle,
      changeType: type,
      dayLabel,
      startTime: normalizeValue(slot.start_time) ?? undefined,
      endTime: normalizeValue(slot.end_time) ?? undefined,
      room: normalizeValue(slot.room_number) ?? undefined,
      scheduleDate: normalizeValue(slot.valid_from) ?? undefined,
    });
  } catch (err) {
    console.error('[routine-slots] Failed to send teacher schedule notification:', err);
  }
}

/** Derive term from course code digits (e.g., "CSE 3201" → "3-2"). */
function deriveTermFromCode(code: string): string | null {
  const digits = code.replace(/\D/g, '');
  if (digits.length < 2) return null;
  return `${digits[0]}-${digits[1]}`;
}

async function findSlotConflict(c: RoutineCandidate): Promise<string | null> {
  let query = supabase
    .from('routine_slots')
    .select('id, room_number, day_of_week, start_time, end_time, section, class_label, valid_from, valid_until, course_offerings(course_id, teacher_user_id, external_teacher_name, term, session)')
    .eq('day_of_week', c.dayOfWeek)
    .lt('start_time', c.endTime)
    .gt('end_time', c.startTime);
  if (c.excludeSlotId) query = query.neq('id', c.excludeSlotId);

  const { data, error } = await query;
  if (error) throw error;

  for (const row of (data ?? []) as Array<Record<string, unknown>>) {
    const message = routineConflict(c, routineCandidateFromRow(row));
    if (message) return message;
  }
  return null;
}

// ── GET /api/routine-slots ─────────────────────────────

export async function GET(request: NextRequest) {
  // Teacher names are not public: TVs read the schedule through /api/tv-display/snapshot instead.
  const auth = await requireServerSession(request);
  if (auth.response) return auth.response;

  const guard = guardSupabase(isSupabaseConfigured());
  if (guard) return guard;

  try {
    const { searchParams } = new URL(request.url);
    const term = searchParams.get('term');
    const section = searchParams.get('section');
    const forDate = searchParams.get('date');
    if (forDate && validateRoutineDates(forDate, null)) return badRequest('Invalid routine date'); // optional: filter slots valid on this date

    // Date-scoped consumers (Schedule and all TV surfaces) share the canonical
    // resolver so CR, teacher, and admin bookings cannot drift between clients.
    if (forDate && /^\d{4}-\d{2}-\d{2}$/.test(forDate)) {
      const resolved = await resolveTvScheduleRange(forDate, 1);
      let slots = resolved.days[forDate].map((slot) => ({
        id: slot.id,
        offering_id: '',
        room_number: slot.roomNumber || null,
        class_label: slot.classLabel || null,
        slot_kind: slot.slotKind || 'class',
        day_of_week: new Date(`${forDate}T00:00:00Z`).getUTCDay(),
        start_time: slot.startTime,
        end_time: slot.endTime,
        section: slot.section,
        valid_from: slot.source === 'routine' ? null : slot.date,
        valid_until: slot.source === 'routine' ? null : slot.date,
        created_at: slot.date,
        source: slot.source,
        booking_type: slot.bookingType,
        course_offerings: {
          id: '',
          term: slot.term || '',
          session: slot.session || '',
          batch: null,
          courses: {
            code: slot.courseCode,
            title: slot.courseTitle,
            credit: 0,
            course_type: slot.bookingType || 'Theory',
          },
          teachers: slot.teacherName ? { full_name: slot.teacherName, teacher_uid: '' } : null,
        },
        rooms: slot.roomNumber ? { room_number: slot.roomNumber, room_type: null } : null,
      }));

      if (section) slots = slots.filter((slot) => slot.section === section);
      if (term) {
        slots = slots.filter(
          (slot) => (slot.course_offerings.term || deriveTermFromCode(slot.course_offerings.courses.code)) === term,
        );
      }
      const session = searchParams.get('session');
      if (session) slots = slots.filter(slot => slot.course_offerings.session === session);
      return NextResponse.json(slots);
    }

    let query = supabase
      .from('routine_slots')
      .select(ROUTINE_SLOT_WITH_DETAILS)
      .order('day_of_week')
      .order('start_time');

    if (section) query = query.eq('section', section);

    const { data, error } = await query;
    if (error) throw error;

    let filtered = data || [];

    // Dated requests have already returned through the canonical TV resolver.
    filtered = filtered.filter((slot: Record<string, unknown>) => !slot.valid_from);

    if (term) {
      filtered = filtered.filter((slot: Record<string, unknown>) => {
        const offerings = slot.course_offerings as { courses?: { code?: string } } | null;
        const code = offerings?.courses?.code || '';
        return ((slot.course_offerings as { term?: string } | null)?.term || deriveTermFromCode(code)) === term;
      });
    }

    const session = searchParams.get('session');
    if (session) {
      filtered = filtered.filter((slot: Record<string, unknown>) => {
        const offering = slot.course_offerings as { session?: string } | null;
        return offering?.session === session;
      });
    }

    filtered = filtered.map((slot: Record<string, unknown>) => {
      const offering = slot.course_offerings as { external_teacher_name?: string; teachers?: unknown } | null;
      if (!offering?.external_teacher_name || offering.teachers) return slot;
      return { ...slot, course_offerings: { ...offering,
        teachers: { full_name: offering.external_teacher_name, teacher_uid: `external:${offering.external_teacher_name}` },
      } };
    });

    return NextResponse.json(filtered);
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to fetch routine slots'));
  }
}

// ── POST /api/routine-slots ────────────────────────────

export async function POST(request: NextRequest) {
  // ── Auth guard: admin/head only ──
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;

  const guard = guardSupabase(isSupabaseConfigured());
  if (guard) return guard;

  try {
    const body = await request.json();
    const { room_number, day_of_week, start_time, end_time, section, valid_from, valid_until } = body;
    if (body.slot_kind && !['class', 'supervisor'].includes(body.slot_kind)) return badRequest('Invalid slot type');
    const slotKind = body.slot_kind === 'supervisor' ? 'supervisor' : 'class';
    const classLabel = String(body.class_label || '').trim() || null;

    const fieldCheck = requireFields({ day_of_week, start_time, end_time,
      ...(slotKind === 'class' ? { offering_id: body.offering_id || body.offering_ids?.length, room_number } : { course_id: body.course_id, term: body.term, session: body.session }) });
    if (!fieldCheck.valid) return badRequest(fieldCheck.error!);
    if (slotKind === 'supervisor' && (room_number || body.offering_id)) return badRequest('Supervisor meeting must not have a room or assigned teacher');
    const shapeError = validateRoutineTime(day_of_week, start_time, end_time);
    if (shapeError) return badRequest(shapeError);
    const dateError = validateRoutineDates(body.valid_from, body.valid_until);
    if (dateError) return badRequest(dateError);

    let offeringId = body.offering_id as string;
    if (slotKind === 'supervisor') {
      const { data: course, error: courseError } = await supabase.from('courses').select('id').eq('id', body.course_id).maybeSingle();
      if (courseError) throw courseError;
      if (!course) return badRequest('Course not found');
      const { data: existingOffering, error: offeringError } = await supabase.from('course_offerings')
        .select('id').eq('course_id', body.course_id).eq('term', body.term).eq('session', body.session)
        .is('teacher_user_id', null).is('external_teacher_name', null).maybeSingle();
      if (offeringError) throw offeringError;
      if (existingOffering) offeringId = existingOffering.id;
      else {
        const { data: newOffering, error: createError } = await supabase.from('course_offerings')
          .insert({ course_id: body.course_id, teacher_user_id: null, external_teacher_name: null,
            term: body.term, session: body.session, is_active: true }).select('id').single();
        if (createError) throw createError;
        offeringId = newOffering.id;
      }
    }
    const ids = slotKind === 'supervisor' ? [offeringId] : body.offering_ids || [offeringId];
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 8 || ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length) return badRequest('Choose valid, distinct teacher assignments');
    const { data: offerings, error: offeringError } = await supabase.from('course_offerings')
      .select('id, course_id, teacher_user_id, external_teacher_name, term, session, is_active').in('id', ids);
    if (offeringError) throw offeringError;
    if (!offerings || offerings.length !== ids.length) return badRequest('Course assignment not found');
    if (offerings.some(o => !o.is_active || (slotKind === 'class' && !o.teacher_user_id && !o.external_teacher_name))) return badRequest('Choose active teacher assignments');
    if (offerings.some(o => o.course_id !== offerings[0].course_id || o.term !== offerings[0].term || o.session !== offerings[0].session)) return badRequest('Combined teachers must belong to the same course, term and session');
    for (const offering of offerings) {
      const conflictMessage = await findSlotConflict({
        roomNumber: slotKind === 'supervisor' ? null : room_number, dayOfWeek: day_of_week,
        startTime: start_time, endTime: end_time, courseId: offering.course_id,
        teacherUserId: offering.teacher_user_id, teacherCode: offering.external_teacher_name,
        term: offering.term, session: offering.session, classLabel, section: section || null,
        validFrom: valid_from || null, validUntil: valid_until || null,
      });
      if (conflictMessage) return conflict(conflictMessage);
    }
    if (slotKind === 'supervisor') {
      const { data: existing, error: duplicateError } = await supabase.from('routine_slots').select('id')
        .eq('offering_id', offeringId).eq('day_of_week', day_of_week).eq('start_time', start_time)
        .eq('end_time', end_time).eq('section', section).limit(1);
      if (duplicateError) throw duplicateError;
      if (existing?.length) return conflict('This supervisor meeting is already in the routine');
    }
    const { data: rows, error } = await supabase.from('routine_slots').insert(ids.map(id => ({
      offering_id: id, room_number: slotKind === 'supervisor' ? null : room_number,
      class_label: classLabel, slot_kind: slotKind, day_of_week, start_time, end_time, section,
      valid_from: valid_from || null, valid_until: valid_until || null,
    }))).select(ROUTINE_SLOT_WITH_DETAILS);
    const data = rows?.[0];
    if (error) throw error;
    if (!data) throw new Error('No routine slot was saved');
    const scheduleType = data.valid_from ? 'makeup_class' : 'new_schedule';
    await Promise.allSettled([
      sendStudentScheduleNotification(
        data.valid_from ? 'makeup_class' : 'class_rescheduled',
        data as unknown as Record<string, unknown>,
      ),
      ...(rows || []).map(row => sendTeacherScheduleNotification(scheduleType, row as unknown as Record<string, unknown>)),
    ]);
    return ok(data);
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to add routine slot'));
  }
}

// ── PATCH /api/routine-slots ───────────────────────────

export async function PATCH(request: NextRequest) {
  // ── Auth guard: admin/head only ──
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;

  const guard = guardSupabase(isSupabaseConfigured());
  if (guard) return guard;

  try {
    const body = await request.json();
    const { id } = body;

    const idCheck = requireField(id, 'id');
    if (!idCheck.valid) return badRequest(idCheck.error!);

    // Only schedule fields are editable; offering changes go through delete + add.
    const updates: Record<string, unknown> = {};
    for (const key of ['room_number', 'day_of_week', 'start_time', 'end_time', 'section', 'valid_from', 'valid_until', 'class_label'] as const) {
      if (body[key] !== undefined) updates[key] = body[key] === '' ? null : body[key];
    }
    if (Object.keys(updates).length === 0) return badRequest('Nothing to update');

    const { data: existingSlot } = await supabase
      .from('routine_slots')
      .select(ROUTINE_SLOT_WITH_DETAILS)
      .eq('id', id)
      .maybeSingle();

    if (!existingSlot) return notFound('Slot not found');

    const { data: existing } = await supabase
      .from('routine_slots')
      .select('*, course_offerings(course_id, teacher_user_id, external_teacher_name, term, session)')
      .eq('id', id)
      .single();
    if (!existing) return notFound('Slot not found');

    const merged = { ...existing, ...updates } as Record<string, unknown>;
    const shapeError = validateRoutineTime(merged.day_of_week, merged.start_time, merged.end_time);
    if (shapeError) return badRequest(shapeError);
    const dateError = validateRoutineDates(merged.valid_from, merged.valid_until);
    if (dateError) return badRequest(dateError);
    if (merged.slot_kind === 'supervisor' && merged.room_number) return badRequest('Supervisor meetings do not have an assigned room');
    if (merged.slot_kind !== 'supervisor' && !merged.room_number) return badRequest('A class needs a room');


    const offering = existing.course_offerings as { course_id?: string; teacher_user_id?: string | null; external_teacher_name?: string | null; term?: string; session?: string } | null;
    const conflictMessage = await findSlotConflict({
      roomNumber: (merged.room_number as string | null) ?? null,
      dayOfWeek: merged.day_of_week as number,
      startTime: merged.start_time as string,
      endTime: merged.end_time as string,
      courseId: offering?.course_id ?? null,
      teacherUserId: offering?.teacher_user_id ?? null,
      teacherCode: offering?.external_teacher_name, term: offering?.term, session: offering?.session, classLabel: merged.class_label as string | null,
      section: (merged.section as string | null) ?? null,
      validFrom: (merged.valid_from as string | null) ?? null,
      validUntil: (merged.valid_until as string | null) ?? null,
      excludeSlotId: id,
    });
    if (conflictMessage) return conflict(conflictMessage);

    const { data, error } = await supabase
      .from('routine_slots')
      .update(updates)
      .eq('id', id)
      .select(ROUTINE_SLOT_WITH_DETAILS)
      .single();

    if (error) throw error;

    const changedSchedule = [
      'room_number',
      'day_of_week',
      'start_time',
      'end_time',
      'section',
      'valid_from',
      'valid_until',
    ].some((key) => (existingSlot as Record<string, unknown>)[key] !== (data as Record<string, unknown>)[key]);

    if (changedSchedule) {
      await Promise.allSettled([
        sendStudentScheduleNotification('class_rescheduled', data as unknown as Record<string, unknown>),
        sendTeacherScheduleNotification('class_rescheduled', data as unknown as Record<string, unknown>),
      ]);
    }
    return ok(data);
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to update routine slot'));
  }
}

// ── DELETE /api/routine-slots ──────────────────────────

export async function DELETE(request: NextRequest) {
  // ── Auth guard: admin/head only ──
  const auth = await requireServerSession(request, { adminLike: true });
  if (auth.response) return auth.response;

  const guard = guardSupabase(isSupabaseConfigured());
  if (guard) return guard;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) return badRequest('id is required');

    const { data: existingSlot } = await supabase
      .from('routine_slots')
      .select(ROUTINE_SLOT_WITH_DETAILS)
      .eq('id', id)
      .maybeSingle();

    if (!existingSlot) return notFound('Slot not found');

    const { error } = await supabase.from('routine_slots').delete().eq('id', id);
    if (error) throw error;

    await Promise.allSettled([
      sendStudentScheduleNotification('class_cancelled', existingSlot as unknown as Record<string, unknown>),
      sendTeacherScheduleNotification('class_cancelled', existingSlot as unknown as Record<string, unknown>),
    ]);
    return noContent();
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to delete routine slot'));
  }
}
