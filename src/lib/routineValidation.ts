export interface RoutineCandidate {
  roomNumber: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  courseId: string | null;
  teacherUserId: string | null;
  teacherCode?: string | null;
  section: string | null;
  classLabel?: string | null;
  term?: string | null;
  session?: string | null;
  validFrom: string | null;
  validUntil: string | null;
  excludeSlotId?: string;
}

export function routineCandidateFromRow(row: Record<string, unknown>): RoutineCandidate {
  const offering = row.course_offerings as Record<string, unknown> | null;
  return {
    roomNumber: row.room_number as string | null, dayOfWeek: Number(row.day_of_week),
    startTime: String(row.start_time), endTime: String(row.end_time),
    courseId: offering?.course_id as string | null, teacherUserId: offering?.teacher_user_id as string | null,
    teacherCode: offering?.external_teacher_name as string | null,
    term: offering?.term as string | null, session: offering?.session as string | null,
    section: (row.section as string | null) || null, classLabel: (row.class_label as string | null) || null,
    validFrom: (row.valid_from as string | null) || null, validUntil: (row.valid_until as string | null) || null,
  };
}

export function routineTimeMinutes(value: unknown): number {
  if (typeof value !== 'string' || !/^\d{1,2}:\d{2}(?::00)?$/.test(value)) return NaN;
  const [hour, minute] = value.split(':').map(Number);
  return hour < 24 && minute < 60 ? hour * 60 + minute : NaN;
}

export function validateRoutineTime(day: unknown, start: unknown, end: unknown): string | null {
  if (!Number.isInteger(day) || Number(day) < 0 || Number(day) > 4) return 'Day must be Sunday to Thursday (0–4)';
  const from = routineTimeMinutes(start), until = routineTimeMinutes(end);
  if (!Number.isFinite(from) || !Number.isFinite(until)) return 'Use a valid HH:MM time';
  if (from >= until) return 'End time must be after start time';
  if (from < 480 || until > 1020) return 'Routine times must be within 08:00–17:00';
  if ((from < 640 && until > 630) || (from < 870 && until > 790)) return 'A class cannot run through a routine break';
  return null;
}

export function validateRoutineDates(from: unknown, until: unknown): string | null {
  for (const date of [from, until]) {
    if (date == null || date === '') continue;
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return 'Dates must be valid YYYY-MM-DD values';
  }
  if (from && until && String(from) > String(until)) return 'Valid-until date must not be before valid-from date';
  return null;
}

export function routineConflict(a: RoutineCandidate, b: RoutineCandidate): string | null {
  // A new weekly routine must not be blocked by an expired one-day booking.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  if (!a.validFrom && b.validUntil && b.validUntil < today) return null;
  if (a.dayOfWeek !== b.dayOfWeek || routineTimeMinutes(a.startTime) >= routineTimeMinutes(b.endTime) ||
      routineTimeMinutes(a.endTime) <= routineTimeMinutes(b.startTime)) return null;
  if ((a.validFrom || '0000') > (b.validUntil || '9999') || (b.validFrom || '0000') > (a.validUntil || '9999')) return null;
  const sameTeacher = a.teacherUserId ? a.teacherUserId === b.teacherUserId
    : !!a.teacherCode && a.teacherCode.toUpperCase() === b.teacherCode?.toUpperCase();
  const sameClass = !!a.courseId && a.courseId === b.courseId && a.section === b.section &&
    (a.classLabel || '') === (b.classLabel || '') && a.term === b.term && a.session === b.session &&
    a.roomNumber === b.roomNumber && a.startTime.slice(0, 5) === b.startTime.slice(0, 5) && a.endTime.slice(0, 5) === b.endTime.slice(0, 5);
  if (sameClass) return sameTeacher ? 'This teacher is already in this routine slot' : null;
  if (a.roomNumber && a.roomNumber === b.roomNumber) return `Room ${a.roomNumber} is already booked at this time`;
  if (sameTeacher) return 'This teacher already has another class at this time';
  return null;
}
