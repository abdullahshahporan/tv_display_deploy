"use client";

import { Button } from '@/components/ui/Button';
import { Alert, Spinner } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { CalendarPlus } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DAYS, PERIODS } from './constants';
import { formatClock } from './helpers';

interface CourseOffering {
  id: string;
  course_id: string;
  teacher_user_id: string;
  term: string | null;
  session: string;
  courses: { code: string; title: string } | null;
  teachers: { full_name: string; teacher_uid?: string } | null;
  external_teacher_name?: string | null;
  external_teacher_full_name?: string | null;
  is_active?: boolean;
}

interface Room {
  room_number: string;
  room_type: string | null;
  is_active: boolean;
  capacity?: number | null;
}

interface UniqueCourse {
  course_id: string;
  code: string;
  title: string;
}

export interface AddSlotPayload {
  offering_id?: string;
  offering_ids?: string[];
  course_id?: string;
  term?: string;
  session?: string;
  room_number: string | null;
  class_label?: string;
  slot_kind?: 'class' | 'supervisor';
  day_of_week: number;
  start_time: string;
  end_time: string;
  section: string;
}

interface AddRoutineSlotProps {
  show: boolean;
  onClose: () => void;
  /** Saves one slot; must throw with a readable message on failure. */
  onSave: (data: AddSlotPayload) => Promise<void>;
  /** Called once after every slot in the submission was saved (or some were). */
  onSaved: (savedCount: number) => void;
  term: string;
  session: string;
  section: string;
}

function getTermFromCode(code: string): string | null {
  const digits = code.replace(/\D/g, '');
  if (digits.length < 2) return null;
  return `${digits[0]}-${digits[1]}`;
}

const periodLabel = (p: (typeof PERIODS)[number]) => `Period ${p.id} (${formatClock(p.start)}–${formatClock(p.end)})`;

export default function AddRoutineSlot({ show, onClose, onSave, onSaved, term, session, section }: AddRoutineSlotProps) {
  const [offerings, setOfferings] = useState<CourseOffering[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedTeacher, setSelectedTeacher] = useState(''); // offering_id or 'combined'
  const [slotKind, setSlotKind] = useState<'class' | 'supervisor'>('class');
  const [classLabel, setClassLabel] = useState('');
  const [allCourses, setAllCourses] = useState<UniqueCourse[]>([]);
  const [formData, setFormData] = useState({ room_number: '', day_of_week: 0, period_start: 0, period_end: 0 });

  const fetchData = useCallback(async () => {
    setLoadingData(true);
    setFetchError(null);
    try {
      const [offeringsRes, roomsRes, coursesRes] = await Promise.all([fetch('/api/course-offerings'), fetch('/api/rooms'), fetch('/api/courses')]);
      if (!offeringsRes.ok) throw new Error(`Could not load course assignments (${offeringsRes.status})`);
      if (!roomsRes.ok) throw new Error(`Could not load rooms (${roomsRes.status})`);
      if (!coursesRes.ok) throw new Error(`Could not load courses (${coursesRes.status})`);
      const allOfferings: unknown = await offeringsRes.json();
      const roomsBody: unknown = await roomsRes.json();
      const allRooms = Array.isArray(roomsBody) ? roomsBody : (roomsBody as { data?: unknown })?.data;
      const courseBody: unknown = await coursesRes.json();
      const courseRows = Array.isArray(courseBody) ? courseBody : (courseBody as { data?: unknown })?.data;
      setAllCourses(Array.isArray(courseRows) ? courseRows.filter((c: { code: string }) => getTermFromCode(c.code) === term || (/\b4000\b/.test(c.code) && term.startsWith('4-'))).map((c: { id: string; code: string; title: string }) => ({ course_id: c.id, code: c.code, title: c.title })) : []);

      setOfferings(
        Array.isArray(allOfferings)
          ? (allOfferings as CourseOffering[]).filter(
              (o) => o.is_active !== false && (o.term || getTermFromCode(o.courses?.code || '')) === term && o.session === session && !!(o.teacher_user_id || o.external_teacher_name),
            )
          : [],
      );
      setRooms(Array.isArray(allRooms) ? (allRooms as Room[]).filter((r) => r.is_active !== false) : []);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoadingData(false);
    }
  }, [term, session]);

  useEffect(() => {
    if (!show) return;
    fetchData();
    setSelectedCourseId('');
    setSelectedTeacher('');
    setSlotKind('class');
    setClassLabel('');
    setSubmitError(null);
    setFormData({ room_number: '', day_of_week: 0, period_start: 0, period_end: 0 });
  }, [show, fetchData]);

  const uniqueCourses = useMemo<UniqueCourse[]>(() => {
    const map = new Map<string, UniqueCourse>();
    for (const o of offerings) {
      if (o.courses && !map.has(o.course_id)) {
        map.set(o.course_id, { course_id: o.course_id, code: o.courses.code, title: o.courses.title });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [offerings]);

  const teacherOptions = useMemo(
    () =>
      offerings
        .filter((o) => o.course_id === selectedCourseId)
        .filter((o, index, list) => list.findIndex(other =>
          (other.teacher_user_id || other.external_teacher_name) === (o.teacher_user_id || o.external_teacher_name)) === index)
        .map((o) => ({ offering_id: o.id, code: o.teachers?.teacher_uid || o.external_teacher_name || '?', name: o.teachers?.teacher_uid || (o.external_teacher_full_name ? `${o.external_teacher_name} (${o.external_teacher_full_name}, visiting)` : `${o.external_teacher_name || 'Unknown teacher'} (visiting)`) })),
    [selectedCourseId, offerings],
  );

  const showCombined = teacherOptions.length >= 2;

  useEffect(() => {
    // One teacher: preselect it so the officer has one less step.
    setSelectedTeacher(teacherOptions.length === 1 ? teacherOptions[0].offering_id : '');
  }, [selectedCourseId, teacherOptions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const startPeriod = PERIODS[formData.period_start];
    const endPeriod = PERIODS[formData.period_end];
    if (!startPeriod || !endPeriod || !selectedCourseId || (slotKind === 'class' && (!formData.room_number || !selectedTeacher))) return;

    const payload = {
      room_number: slotKind === 'supervisor' ? null : formData.room_number,
      class_label: classLabel.trim(),
      slot_kind: slotKind,
      day_of_week: formData.day_of_week,
      start_time: `${startPeriod.start}:00`,
      end_time: `${endPeriod.end}:00`,
      section,
    };
    const offeringIds = slotKind === 'supervisor' ? [] : selectedTeacher === 'combined' ? teacherOptions.map((t) => t.offering_id) : [selectedTeacher];

    setSubmitting(true);
    setSubmitError(null);
    let saved = 0;
    try {
      if (slotKind === 'supervisor') {
        await onSave({ ...payload, course_id: selectedCourseId, term, session });
        saved = 1;
      }
      if (offeringIds.length > 0) {
        await onSave({ ...payload, offering_ids: offeringIds });
        saved = offeringIds.length;
      }
      onSaved(saved);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'The slot could not be added.';
      setSubmitError(saved > 0 ? `Only ${saved} of ${offeringIds.length} teachers were added. ${message}` : message);
      if (saved > 0) onSaved(saved);
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = Boolean(selectedCourseId && (slotKind === 'supervisor' || (selectedTeacher && formData.room_number)));
  const ready = !loadingData && !fetchError;

  return (
    <Modal
      open={show}
      onClose={onClose}
      dismissible={!submitting}
      icon={CalendarPlus}
      title="Add routine slot"
      description={`Term ${term}, session ${session}, section ${section}`}
      footer={
        ready ? (
          <>
            <Button variant="secondary" onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button type="submit" form="add-slot-form" loading={submitting} disabled={!canSubmit}>Add slot</Button>
          </>
        ) : undefined
      }
    >
      {loadingData ? (
        <Spinner label="Loading courses and rooms…" />
      ) : fetchError ? (
        <Alert tone="danger" title="Could not load the form" action={<Button size="sm" variant="secondary" onClick={fetchData}>Retry</Button>}>
          {fetchError}
        </Alert>
      ) : (
        <form id="add-slot-form" onSubmit={handleSubmit} className="space-y-4">
          {submitError && <Alert tone="danger" title="Slot not added">{submitError}</Alert>}

          <Select label="Slot type" value={slotKind} onChange={(e) => { setSlotKind(e.target.value as 'class' | 'supervisor'); setSelectedCourseId(''); }}>
            <option value="class">Class</option>
            <option value="supervisor">Supervisor meeting</option>
          </Select>

          {(slotKind === 'supervisor' ? allCourses : uniqueCourses).length === 0 ? (
            <Alert tone="warning" title={`No courses assigned for term ${term}, session ${session}`}>
              Add a course for this term first. Classes also need a teacher assignment.
            </Alert>
          ) : (
            <Select label="Course" required value={selectedCourseId} onChange={(e) => setSelectedCourseId(e.target.value)}>
              <option value="">Select a course</option>
              {(slotKind === 'supervisor' ? allCourses : uniqueCourses).map((c) => <option key={c.course_id} value={c.course_id}>{c.code} — {c.title}</option>)}
            </Select>
          )}

          <Input label="Class label / group (optional)" value={classLabel} onChange={(e) => setClassLabel(e.target.value)} placeholder="A1/A2" />

          {slotKind === 'class' && selectedCourseId &&
            (teacherOptions.length === 0 ? (
              <Alert tone="warning">No teacher is assigned to this course yet.</Alert>
            ) : (
              <Select label="Teacher" required value={selectedTeacher} onChange={(e) => setSelectedTeacher(e.target.value)}>
                <option value="">Select a teacher</option>
                {teacherOptions.map((t) => <option key={t.offering_id} value={t.offering_id}>{t.name}</option>)}
                {showCombined && (
                  <option value="combined">Combined ({teacherOptions.map((t) => t.code).join('/')})</option>
                )}
              </Select>
            ))}

          {slotKind === 'supervisor' ? null : rooms.length === 0 ? (
            <Alert tone="warning">No active rooms. Add rooms in Room Info first.</Alert>
          ) : (
            <Select
              label="Room"
              required
              value={formData.room_number}
              onChange={(e) => setFormData({ ...formData, room_number: e.target.value })}
            >
              <option value="">Select a room</option>
              {rooms.map((r) => (
                <option key={r.room_number} value={r.room_number}>
                  {r.room_number}{r.room_type ? ` — ${r.room_type}` : ''}{r.capacity ? `, ${r.capacity} seats` : ''}
                </option>
              ))}
            </Select>
          )}

          <Select
            label="Day"
            value={formData.day_of_week}
            onChange={(e) => setFormData({ ...formData, day_of_week: parseInt(e.target.value, 10) })}
          >
            {DAYS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </Select>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="From"
              value={formData.period_start}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setFormData({ ...formData, period_start: v, period_end: Math.max(v, formData.period_end) });
              }}
            >
              {PERIODS.map((p, i) => <option key={p.id} value={i}>{periodLabel(p)}</option>)}
            </Select>
            <Select
              label="To"
              value={formData.period_end}
              onChange={(e) => setFormData({ ...formData, period_end: parseInt(e.target.value, 10) })}
            >
              {PERIODS.map((p, i) => i >= formData.period_start && <option key={p.id} value={i}>{periodLabel(p)}</option>)}
            </Select>
          </div>
        </form>
      )}
    </Modal>
  );
}
