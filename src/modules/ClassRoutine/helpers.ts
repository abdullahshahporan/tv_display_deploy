// ==========================================
// Helper functions for ClassRoutine module
// ==========================================

import { DBRoutineSlotWithDetails } from '@/lib/supabase';
import { DisplaySlot, TeacherInfo } from './types';
import { PERIODS, BREAK_AFTER_PERIOD } from './constants';

/**
 * Extract teacher initials from full name.
 * e.g. "Dr. Wahid Ibn Sufian" → "WIS"
 */
export function getTeacherInitials(fullName: string): string {
  if (!fullName) return '??';
  const parts = fullName.replace(/^(Dr\.|Prof\.|Mr\.|Ms\.|Mrs\.)\s*/i, '').trim().split(/\s+/);
  return parts.map((p) => p[0]?.toUpperCase() || '').join('');
}

/**
 * Format multiple teacher initials for display.
 * e.g. teacher codes MAH and SM → "MAH/SM"
 */
export function formatCombinedTeacherInitials(teachers: TeacherInfo[]): string {
  if (teachers.length === 0) return '';
  return teachers.map(teacherCode).join('/');
}

/** Short code shown in the routine (SS, MAH, AWH); generated ids fall back to initials. */
export function teacherCode(t: TeacherInfo): string {
  const code = t.teacher_uid.replace(/^external:/, '');
  return code && !/^T-[A-F0-9]{10}$/i.test(code) ? code : getTeacherInitials(t.full_name);
}

// ── Printed routine format (matches the department's routine sheet) ──

/**
 * First line of a printed cell: "CSE 4105c" for a theory class taught jointly,
 * "CSE 4106 (A1)" for a lab group. The section is not repeated (it is the sheet heading).
 */
export function printedCourseLine(slot: DisplaySlot): string {
  const joint = slot.slot_kind !== 'supervisor' && slot.course_type === 'Theory' && slot.teachers.length > 1 && !slot.class_label;
  return `${slot.course_code}${joint ? 'c' : ''}${slot.class_label ? ` (${slot.class_label})` : ''}`;
}

/** Second line: "(SH/NFS)" for theory, "(IH + SH)" for lab teachers; empty for supervision. */
export function printedTeacherLine(slot: DisplaySlot): string {
  if (slot.slot_kind === 'supervisor' || slot.teachers.length === 0) return '';
  const separator = slot.course_type === 'Theory' ? '/' : ' + ';
  return `(${slot.teachers.map(teacherCode).join(separator)})`;
}

const DESIGNATION_RANK: Record<string, number> = { PROFESSOR: 0, ASSOCIATE_PROFESSOR: 1, ASSISTANT_PROFESSOR: 2, LECTURER: 3 };

/** "List of Teachers": department teachers by seniority, visiting teachers last. */
export function printedTeacherList(slots: DisplaySlot[]): string[] {
  const unique = new Map<string, TeacherInfo>();
  for (const slot of slots) for (const t of slot.teachers) if (!unique.has(t.teacher_uid)) unique.set(t.teacher_uid, t);
  const rank = (t: TeacherInfo) => (t.visiting ? 10 : DESIGNATION_RANK[t.designation ?? ''] ?? 5);
  return [...unique.values()]
    .sort((a, b) => rank(a) - rank(b) || a.full_name.localeCompare(b.full_name))
    .map((t) => {
      const code = teacherCode(t);
      const name = t.full_name === code ? code : `${t.full_name} (${code})`;
      return t.department ? `${name} (${t.department})` : name;
    });
}

/** "Theory: CSE 501, Lab: CSE 104 (4112, 4116), CSE 305 (4102)" built from the slots. */
export function buildRoomNote(slots: DisplaySlot[]): string {
  const theory = new Set<string>();
  const labs = new Map<string, Set<string>>();
  for (const slot of slots) {
    if (slot.slot_kind === 'supervisor' || !slot.room_number) continue;
    if (slot.course_type === 'Lab') {
      const numbers = labs.get(slot.room_number) ?? new Set<string>();
      numbers.add(slot.course_code.replace(/^\D+/, ''));
      labs.set(slot.room_number, numbers);
    } else {
      theory.add(slot.room_number);
    }
  }
  const sortText = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
  const parts: string[] = [];
  if (theory.size) parts.push(`Theory: ${[...theory].sort(sortText).join(', ')}`);
  if (labs.size) {
    parts.push(`Lab: ${[...labs].sort(([a], [b]) => sortText(a, b))
      .map(([room, codes]) => `${room} (${[...codes].sort(sortText).join(', ')})`).join(', ')}`);
  }
  return parts.join(', ');
}

/**
 * Sheet heading: "SEC - A", except 4th year 2nd term, which runs as elective groups:
 * "Group-1 (CV/BME/DM)" using the short names in the course titles, e.g. "Computer Vision (CV)".
 */
export function printedSectionHeading(term: string, section: string, slots: DisplaySlot[]): string {
  if (term !== '4-2') return `SEC - ${section}`;
  const group = /^[A-Z]$/.test(section) ? section.charCodeAt(0) - 64 : section;
  const electives = [...new Set(slots
    .filter((s) => s.course_type === 'Theory' && /^CSE/i.test(s.course_code))
    .map((s) => s.course_title.match(/\(([A-Za-z]{2,6})\)\s*$/)?.[1])
    .filter((x): x is string => Boolean(x)))];
  return `Group-${group}${electives.length ? ` (${electives.join('/')})` : ''}`;
}

/**
 * Format multiple teacher full names for display.
 * e.g. ["Dr. Wahid", "Dr. Dulal"] → "Dr. Wahid, Dr. Dulal"
 */
export function formatCombinedTeacherNames(teachers: TeacherInfo[]): string {
  if (teachers.length === 0) return 'Unknown';
  return teachers.map((t) => t.full_name).join(', ');
}

/**
 * Get dark-mode background color for a course type.
 */
export function getSlotColor(courseType: string): string {
  switch (courseType?.toLowerCase()) {
    case 'theory':
      return 'bg-blue-900/60 border-blue-500/40';
    case 'lab':
      return 'bg-green-900/60 border-green-500/40';
    case 'sessional':
      return 'bg-purple-900/60 border-purple-500/40';
    default:
      return 'bg-gray-800/60 border-gray-500/40';
  }
}

/**
 * Slot tint for a course type (theme tokens, so it works in light and dark).
 */
export function getSlotColorLight(courseType: string): string {
  switch (courseType?.toLowerCase()) {
    case 'theory':
      return 'bg-info-soft border-info/30';
    case 'lab':
    case 'sessional':
      return 'bg-brand-soft border-brand/30';
    case 'thesis':
    case 'project':
      return 'bg-accent-soft border-accent/30';
    default:
      return 'bg-surface-sunken border-line-strong';
  }
}

/** "08:00:00" → "8:00" (12-hour clock without AM/PM, as printed on KUET routines). */
export function formatClock(time: string): string {
  const [h, m] = time.split(':').map(Number);
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')}`;
}

/**
 * Convert "HH:MM" to minutes since midnight.
 */
export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Check if a display slot's time range overlaps a given period.
 */
export function slotMatchesPeriod(
  slot: DisplaySlot,
  period: { start: string; end: string }
): boolean {
  const ss = timeToMinutes(slot.start_time);
  const se = timeToMinutes(slot.end_time);
  const ps = timeToMinutes(period.start);
  const pe = timeToMinutes(period.end);
  return ss < pe && se > ps;
}

/**
 * Get how many period columns a display slot spans.
 */
export function getSlotSpan(slot: DisplaySlot): number {
  const sm = timeToMinutes(slot.start_time);
  const em = timeToMinutes(slot.end_time);
  let span = 0;
  for (const p of PERIODS) {
    const ps = timeToMinutes(p.start);
    const pe = timeToMinutes(p.end);
    if (sm < pe && em > ps) span++;
  }
  return Math.max(span, 1);
}

/**
 * True when a slot that STARTS in an earlier period runs into this one, so the
 * earlier cell's colSpan already covers it. (Measuring from the period where a
 * slot was merely found hid the class after every multi-period lab.)
 */
export function buildRoutineCells(slots: DisplaySlot[], dayValue: number) {
  const active = PERIODS.map(period => slots.filter(slot => slot.day_of_week === dayValue && slotMatchesPeriod(slot, period)));
  const cells: { start: number; span: number; slots: DisplaySlot[] }[] = [];
  for (let index = 0; index < PERIODS.length;) {
    const start = index;
    const current = active[index];
    index++;
    while (current.length > 0 && index < PERIODS.length && !BREAK_AFTER_PERIOD.includes(PERIODS[index - 1].id) &&
      active[index].length === current.length && active[index].every(slot => current.includes(slot))) index++;
    cells.push({ start, span: index - start, slots: current });
  }
  return cells;
}

export function getRoutineCellSpan(slots: DisplaySlot[], dayValue: number, periodIndex: number): number {
  return buildRoutineCells(slots, dayValue).find(cell => cell.start === periodIndex)?.span || 1;
}

export function isPeriodCovered(slots: DisplaySlot[], dayValue: number, periodIndex: number): boolean {
  return !buildRoutineCells(slots, dayValue).some(cell => cell.start === periodIndex);
}

/**
 * Generate a grouping key for identifying combined slots.
 * Slots with the same key are combined (same course, same day/time/room/section).
 */
function getGroupingKey(slot: DBRoutineSlotWithDetails): string {
  const courseCode = slot.course_offerings?.courses?.code || '';
  return `${courseCode}|${slot.day_of_week}|${slot.start_time}|${slot.end_time}|${slot.room_number || ''}|${slot.section}|${slot.class_label || ''}|${slot.slot_kind || 'class'}`;
}

/**
 * Group raw DB slots into DisplaySlots.
 * Slots sharing the same course + day + time + room + section are merged
 * into a single DisplaySlot with multiple teachers.
 */
export function groupSlotsForDisplay(
  rawSlots: DBRoutineSlotWithDetails[]
): DisplaySlot[] {
  const groupMap = new Map<string, DBRoutineSlotWithDetails[]>();

  for (const slot of rawSlots) {
    const key = getGroupingKey(slot);
    const existing = groupMap.get(key);
    if (existing) {
      existing.push(slot);
    } else {
      groupMap.set(key, [slot]);
    }
  }

  const displaySlots: DisplaySlot[] = [];

  for (const [, group] of groupMap) {
    const primary = group[0];
    const teachers: TeacherInfo[] = [];
    const seenTeacherUids = new Set<string>();

    for (const slot of group) {
      const uid = slot.course_offerings?.teachers?.teacher_uid;
      const name = slot.course_offerings?.teachers?.full_name;
      if (uid && !seenTeacherUids.has(uid)) {
        seenTeacherUids.add(uid);
        teachers.push({ full_name: name || 'Unknown', teacher_uid: uid, designation: slot.course_offerings?.teachers?.designation ?? null });
      } else if (!uid) {
        const offering = slot.course_offerings;
        const external = offering?.external_teacher_name?.trim();
        if (external && !seenTeacherUids.has(`external:${external}`)) {
          seenTeacherUids.add(`external:${external}`);
          teachers.push({
            full_name: offering?.external_teacher_full_name?.trim() || external,
            teacher_uid: `external:${external}`,
            department: offering?.external_teacher_department?.trim() || null,
            visiting: true,
          });
        }
      }
    }

    displaySlots.push({
      id: primary.id,
      slotIds: group.map((s) => s.id),
      day_of_week: primary.day_of_week,
      start_time: primary.start_time,
      end_time: primary.end_time,
      section: primary.section || '',
      class_label: primary.class_label || '',
      slot_kind: primary.slot_kind || 'class',
      room_number: primary.rooms?.room_number || primary.room_number || '',
      room_type: primary.rooms?.room_type || null,
      course_code: primary.course_offerings?.courses?.code || '',
      course_title: primary.course_offerings?.courses?.title || '',
      course_credit: primary.course_offerings?.courses?.credit || 0,
      course_type: primary.course_offerings?.courses?.course_type || '',
      offering_term: primary.course_offerings?.term || '',
      offering_session: primary.course_offerings?.session || '',
      teachers,
      isCombined: group.length > 1,
      rawSlots: group,
    });
  }

  return displaySlots;
}
