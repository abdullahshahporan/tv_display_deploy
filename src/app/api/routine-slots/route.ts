// ==========================================
// API: /api/routine-slots
// Single Responsibility: HTTP layer — delegates to Supabase
// DRY: Uses shared query constants & response helpers
// ==========================================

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

/** Check for room time conflicts, excluding slots for the same course (combined slots allowed). */
async function hasRoomConflict(
  roomNumber: string,
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  courseId: string | null,
  excludeSlotId?: string,
): Promise<boolean> {
  let query = supabase
    .from('routine_slots')
    .select('id, offering_id, course_offerings!inner(course_id)')
    .eq('room_number', roomNumber)
    .eq('day_of_week', dayOfWeek)
    .lt('start_time', endTime)
    .gt('end_time', startTime);

  if (excludeSlotId) query = query.neq('id', excludeSlotId);

  const { data: conflicts } = await query;

  // Filter out same-course conflicts (combined slots are allowed)
  const realConflicts = (conflicts || []).filter((c: Record<string, unknown>) => {
    const offering = c.course_offerings as { course_id?: string } | null;
    return offering?.course_id !== courseId;
  });

  return realConflicts.length > 0;
}

// ── GET /api/routine-slots ─────────────────────────────

export async function GET(request: NextRequest) {
  const guard = guardSupabase(isSupabaseConfigured());
  if (guard) return guard;

  try {
    const { searchParams } = new URL(request.url);
    const term = searchParams.get('term');
    const section = searchParams.get('section');
    const forDate = searchParams.get('date'); // optional: filter slots valid on this date

    // Date-scoped consumers (Schedule and all TV surfaces) share the canonical
    // resolver so CR, teacher, and admin bookings cannot drift between clients.
    if (forDate && /^\d{4}-\d{2}-\d{2}$/.test(forDate)) {
      const resolved = await resolveTvScheduleRange(forDate, 1);
      let slots = resolved.days[forDate].map((slot) => ({
        id: slot.id,
        offering_id: '',
        room_number: slot.roomNumber,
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
          teachers: {
            full_name: slot.teacherName || '',
            teacher_uid: '',
          },
        },
        rooms: { room_number: slot.roomNumber, room_type: null },
      }));

      if (section) slots = slots.filter((slot) => slot.section === section);
      if (term) {
        slots = slots.filter(
          (slot) => deriveTermFromCode(slot.course_offerings.courses.code) === term,
        );
      }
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

    if (forDate) {
      const checkDate = new Date(forDate + 'T00:00:00Z');
      const dow = checkDate.getUTCDay();

      // Keep slots that are valid on this date:
      // - Permanent slots (no valid_from): match by day_of_week
      // - Date-scoped slots (valid_from set): match by date range (ignore day_of_week)
      filtered = filtered.filter((slot: Record<string, unknown>) => {
        const vFrom = slot.valid_from ? new Date(slot.valid_from + 'T00:00:00Z') : null;
        const vUntil = slot.valid_until ? new Date(slot.valid_until + 'T00:00:00Z') : null;

        if (!vFrom && !vUntil) {
          return slot.day_of_week === dow;
        }
        return (!vFrom || checkDate >= vFrom) && (!vUntil || checkDate <= vUntil);
      });

      // Normalize day_of_week for date-scoped slots to match the actual date
      filtered = filtered.map((slot: Record<string, unknown>) =>
        slot.valid_from ? { ...slot, day_of_week: dow } : slot
      );

      // ── Merge approved CR room requests for this date ──
      // This ensures CR bookings appear on Schedule/TV even if routine_slot sync failed
      try {
        const { data: crRequests } = await supabase
          .from('cr_room_requests')
          .select(`
            id, course_code, room_number, day_of_week,
            start_time, end_time, term, session, section, request_date,
            teachers!cr_room_requests_teacher_user_id_fkey(full_name, teacher_uid)
          `)
          .eq('request_date', forDate)
          .eq('status', 'approved')
          .not('room_number', 'is', null);

        if (crRequests && crRequests.length > 0) {
          const codes = [...new Set(crRequests.map((r: Record<string, unknown>) => r.course_code as string))];
          const { data: courseRows } = await supabase
            .from('courses')
            .select('code, title, credit, course_type')
            .in('code', codes);
          const courseMap = new Map((courseRows || []).map((c: Record<string, unknown>) => [c.code, c]));

          for (const cr of crRequests) {
            // Skip if already represented by a synced routine_slot
            const alreadySynced = filtered.some((s: Record<string, unknown>) =>
              s.room_number === cr.room_number &&
              s.start_time === cr.start_time &&
              s.end_time === cr.end_time &&
              s.valid_from != null
            );
            if (alreadySynced) continue;

            const course = courseMap.get(cr.course_code as string) as Record<string, unknown> | undefined;
            const teachers = cr.teachers as unknown as { full_name: string; teacher_uid: string };
            filtered.push({
              id: `cr-${cr.id}`,
              offering_id: '',
              room_number: cr.room_number,
              day_of_week: dow,
              start_time: cr.start_time,
              end_time: cr.end_time,
              section: cr.section || null,
              valid_from: cr.request_date,
              valid_until: cr.request_date,
              created_at: cr.request_date,
              rrule: null,
              course_offerings: {
                id: '',
                term: cr.term,
                session: cr.session,
                batch: null,
                courses: course
                  ? { code: course.code, title: course.title, credit: course.credit, course_type: course.course_type }
                  : { code: cr.course_code, title: cr.course_code, credit: 0, course_type: 'Theory' },
                teachers,
              },
              rooms: { room_type: null, room_number: cr.room_number },
            });
          }
        }
      } catch (mergeErr) {
        console.error('Merge CR bookings into schedule failed:', mergeErr);
      }

      // ── Merge approved teacher room booking requests for this date ──
      try {
        const { data: teacherBookings } = await supabase
          .from('room_booking_requests')
          .select(`
            id, offering_id, room_number, day_of_week,
            start_time, end_time, section, booking_date,
            course_offerings!rbr_offering_fkey(
              id, term, session, batch,
              courses(code, title, credit, course_type),
              teachers!course_offerings_teacher_user_id_fkey(full_name, teacher_uid)
            ),
            rooms!rbr_room_fkey(room_type, room_number)
          `)
          .eq('booking_date', forDate)
          .eq('status', 'approved');

        if (teacherBookings && teacherBookings.length > 0) {
          for (const tb of teacherBookings) {
            const alreadySynced = filtered.some((s: Record<string, unknown>) =>
              s.room_number === tb.room_number &&
              s.start_time === tb.start_time &&
              s.end_time === tb.end_time &&
              s.valid_from != null
            );
            if (alreadySynced) continue;

            if (tb.course_offerings) {
              filtered.push({
                id: `tb-${tb.id}`,
                offering_id: tb.offering_id,
                room_number: tb.room_number,
                day_of_week: dow,
                start_time: tb.start_time,
                end_time: tb.end_time,
                section: tb.section || null,
                valid_from: tb.booking_date,
                valid_until: tb.booking_date,
                created_at: tb.booking_date,
                rrule: null,
                course_offerings: tb.course_offerings,
                rooms: tb.rooms || { room_type: null, room_number: tb.room_number },
              });
            }
          }
        }
      } catch (mergeErr) {
        console.error('Merge teacher bookings into schedule failed:', mergeErr);
      }

      // ── Merge admin direct bookings (admin_direct_bookings table) ──
      try {
        const { data: adminBookings } = await supabase
          .from('admin_direct_bookings')
          .select('id, room_number, day_of_week, start_time, end_time, label, booking_type, booking_date')
          .eq('booking_date', forDate)
          .eq('status', 'approved');

        if (adminBookings && adminBookings.length > 0) {
          for (const ab of adminBookings) {
            // Skip if already covered by another synced slot
            const alreadySynced = filtered.some((s: Record<string, unknown>) =>
              s.room_number === ab.room_number &&
              s.start_time === ab.start_time &&
              s.end_time === ab.end_time &&
              s.valid_from != null
            );
            if (alreadySynced) continue;

            filtered.push({
              id: `ab-${ab.id}`,
              offering_id: '',
              room_number: ab.room_number,
              day_of_week: dow,
              start_time: ab.start_time,
              end_time: ab.end_time,
              section: null,
              valid_from: ab.booking_date,
              valid_until: ab.booking_date,
              created_at: ab.booking_date,
              rrule: null,
              booking_type: ab.booking_type,
              course_offerings: {
                id: '',
                term: '',
                session: '',
                batch: null,
                courses: {
                  code: ab.label || 'Reserved',
                  title: ab.label || 'Admin Booking',
                  credit: 0,
                  course_type: 'Reserved',
                },
                teachers: null,
              },
              rooms: { room_type: null, room_number: ab.room_number },
            });
          }
        }
      } catch (mergeErr) {
        console.error('Merge admin direct bookings into schedule failed:', mergeErr);
      }
    } else {
      // No date given: return only permanent slots (exclude date-scoped bookings)
      filtered = filtered.filter((slot: Record<string, unknown>) => !slot.valid_from);
    }

    if (term) {
      filtered = filtered.filter((slot: Record<string, unknown>) => {
        const offerings = slot.course_offerings as { courses?: { code?: string } } | null;
        const code = offerings?.courses?.code || '';
        return deriveTermFromCode(code) === term;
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
    const { offering_id, room_number, day_of_week, start_time, end_time, section, valid_from, valid_until } = body;

    const fieldCheck = requireFields({ offering_id, room_number, day_of_week, start_time, end_time });
    if (!fieldCheck.valid) return badRequest(fieldCheck.error!);

    // Get the course_id for conflict check
    const { data: incomingOffering } = await supabase
      .from('course_offerings')
      .select('course_id')
      .eq('id', offering_id)
      .single();

    const courseId = incomingOffering?.course_id ?? null;

    if (await hasRoomConflict(room_number, day_of_week, start_time, end_time, courseId)) {
      return conflict('Room is already booked for this time slot');
    }

    const { data, error } = await supabase
      .from('routine_slots')
      .insert({
        offering_id, room_number, day_of_week, start_time, end_time, section,
        valid_from: valid_from || null,
        valid_until: valid_until || null,
      })
      .select(ROUTINE_SLOT_WITH_DETAILS)
      .single();

    if (error) throw error;
    const scheduleType = data.valid_from ? 'makeup_class' : 'new_schedule';
    await Promise.all([
      sendStudentScheduleNotification(
        data.valid_from ? 'makeup_class' : 'class_rescheduled',
        data as unknown as Record<string, unknown>,
      ),
      sendTeacherScheduleNotification(scheduleType, data as unknown as Record<string, unknown>),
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
    const { id, ...updates } = body;

    const idCheck = requireField(id, 'id');
    if (!idCheck.valid) return badRequest(idCheck.error!);

    const { data: existingSlot } = await supabase
      .from('routine_slots')
      .select(ROUTINE_SLOT_WITH_DETAILS)
      .eq('id', id)
      .maybeSingle();

    if (!existingSlot) return notFound('Slot not found');

    // If changing room/time, check for conflicts
    if (updates.room_number || updates.start_time || updates.end_time || updates.day_of_week !== undefined) {
      const { data: existing } = await supabase.from('routine_slots').select('*').eq('id', id).single();
      if (!existing) return notFound('Slot not found');

      const room = updates.room_number || existing.room_number;
      const day = updates.day_of_week ?? existing.day_of_week;
      const start = updates.start_time || existing.start_time;
      const end = updates.end_time || existing.end_time;

      // Simple conflict check (no same-course exemption for patch)
      const { data: conflicts } = await supabase
        .from('routine_slots')
        .select('id')
        .eq('room_number', room)
        .eq('day_of_week', day)
        .lt('start_time', end)
        .gt('end_time', start)
        .neq('id', id);

      if (conflicts && conflicts.length > 0) return conflict('Room conflict at this time');
    }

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
      await Promise.all([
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

    await Promise.all([
      sendStudentScheduleNotification('class_cancelled', existingSlot as unknown as Record<string, unknown>),
      sendTeacherScheduleNotification('class_cancelled', existingSlot as unknown as Record<string, unknown>),
    ]);
    return noContent();
  } catch (error: unknown) {
    return internalError(extractErrorMessage(error, 'Failed to delete routine slot'));
  }
}
