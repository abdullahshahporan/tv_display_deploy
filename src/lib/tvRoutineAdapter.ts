import { getDateKeyWeekday, type RoutineDisplaySlot } from '../../shared/tv-display/domain';
import type { DBRoutineSlotWithDetails } from '@/types/database';

export function routineDisplaySlotToDb(slot: RoutineDisplaySlot): DBRoutineSlotWithDetails {
  return {
    id: slot.id,
    offering_id: '',
    room_number: slot.roomNumber || null,
    class_label: slot.classLabel || null,
    slot_kind: slot.slotKind || 'class',
    day_of_week: getDateKeyWeekday(slot.date),
    start_time: slot.startTime,
    end_time: slot.endTime,
    section: slot.section,
    valid_from: slot.date,
    valid_until: slot.date,
    created_at: slot.date,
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
    rooms: slot.slotKind === 'supervisor' ? null : { room_number: slot.roomNumber, room_type: null },
  };
}
