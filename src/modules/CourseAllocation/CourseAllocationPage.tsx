"use client";

import { Button, IconButton } from '@/components/ui/Button';
import { Avatar, Badge, type BadgeTone, PageHeader, StatCard, TableCard, TableSkeletonRows } from '@/components/ui/Display';
import { Alert, EmptyState, useConfirm, useToast } from '@/components/ui/Feedback';
import { Input, SearchInput, Select } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { Checkbox, SelectionBar, useBulkDelete, useSelection } from '@/components/ui/Selection';
import { courseAllocationUploadConfig, FileUploadModal } from '@/components/upload';
import { cn } from '@/lib/cn';
import { DBCourse, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { SESSIONS } from '@/modules/ClassRoutine/constants';
import { BookOpen, BookUser, Check, CircleAlert, RefreshCw, Upload, UserPlus, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

// Types for API responses
interface TeacherData {
  user_id: string;
  full_name: string;
  phone: string | null;
  department: string;
  designation: string;
  is_on_leave: boolean;
  leave_reason: string | null;
  /** false once the teacher was deactivated in Teacher Info. */
  is_active: boolean;
  profiles: { email: string };
}

type VisitingTeacher = { code: string; fullName: string; department: string };

type AssignTeacherInput = {
  teacherUserIds?: string[];
  visiting?: VisitingTeacher;
};

interface OfferingData {
  id: string;
  course_id: string;
  teacher_user_id: string;
  external_teacher_name?: string | null;
  external_teacher_full_name?: string | null;
  external_teacher_department?: string | null;
  term: string | null;
  session: string | null;
  section: string | null;
  is_active: boolean;
  courses: DBCourse;
  teachers: TeacherData | null;
}

const MAX_TEACHERS_PER_COURSE = 2;

const COURSE_TYPES = ['Theory', 'Lab', 'Thesis', 'Project'] as const;
const TYPE_TONE: Record<string, BadgeTone> = { Theory: 'info', Lab: 'brand', Thesis: 'accent', Project: 'neutral' };
const typeLabel = (type: string) => (type === 'Lab' ? 'Lab / Sessional' : type);

const DESIGNATION_LABEL: Record<string, string> = {
  PROFESSOR: 'Professor',
  ASSOCIATE_PROFESSOR: 'Associate Professor',
  ASSISTANT_PROFESSOR: 'Assistant Professor',
  LECTURER: 'Lecturer',
};

function errorFrom(body: unknown, fallback: string): string {
  if (body && typeof body === 'object') {
    const b = body as { error?: unknown; message?: unknown };
    if (typeof b.error === 'string') return b.error;
    if (typeof b.message === 'string') return b.message;
  }
  return fallback;
}

function offeringTeacherName(offering: OfferingData): string {
  if (offering.teachers?.full_name) return offering.teachers.full_name;
  const code = offering.external_teacher_name;
  const full = offering.external_teacher_full_name;
  if (full && code) return `${full} (${code})`;
  return full || code || 'Unknown teacher';
}

/** Session the server would pick when none is sent (matches resolveSession in the API). */
function defaultSession(): string {
  const year = new Date().getFullYear();
  return `${year - 1}-${year}`;
}

// ==========================================
// Assign Teacher Modal
// ==========================================
function AssignTeacherModal({
  course,
  session,
  allTeachers,
  existingAssignments,
  onClose,
  onAssign,
  assigning,
  serverError,
}: {
  course: DBCourse | null;
  session: string;
  allTeachers: TeacherData[];
  existingAssignments: string[];
  onClose: () => void;
  onAssign: (input: AssignTeacherInput) => void;
  assigning: boolean;
  serverError: string | null;
}) {
  const [search, setSearch] = useState('');
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
  const [visiting, setVisiting] = useState<VisitingTeacher>({ code: '', fullName: '', department: '' });

  useEffect(() => {
    setSearch('');
    setSelectedTeacherIds([]);
    setVisiting({ code: '', fullName: '', department: '' });
  }, [course?.id]);

  const visitingCode = visiting.code.trim().toUpperCase();
  const visitingCodeValid = /^[A-Z0-9]{1,12}$/.test(visitingCode);
  const visitingStarted = Boolean(visitingCode || visiting.fullName.trim() || visiting.department.trim());
  const updateVisiting = (field: keyof VisitingTeacher) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setVisiting((current) => ({ ...current, [field]: e.target.value }));
    setSelectedTeacherIds([]);
  };
  const remainingSlots = Math.max(0, MAX_TEACHERS_PER_COURSE - existingAssignments.length);
  const canSelectMore = selectedTeacherIds.length < remainingSlots;

  const term = search.trim().toLowerCase();
  const available = allTeachers.filter(
    (t) => t.is_active && !existingAssignments.includes(t.user_id) && !t.is_on_leave && t.department !== 'External',
  );
  const filteredTeachers = available.filter(
    (t) =>
      !term ||
      t.full_name.toLowerCase().includes(term) ||
      (DESIGNATION_LABEL[t.designation] ?? t.designation).toLowerCase().includes(term),
  );
  const onLeaveCount = allTeachers.filter(
    (t) => t.is_active && t.is_on_leave && t.department !== 'External' && !existingAssignments.includes(t.user_id),
  ).length;

  const toggle = (id: string) => {
    if (selectedTeacherIds.includes(id)) {
      setSelectedTeacherIds((current) => current.filter((x) => x !== id));
      return;
    }
    if (!canSelectMore) return;
    setSelectedTeacherIds((current) => [...current, id]);
    setVisiting({ code: '', fullName: '', department: '' });
  };

  const submit = () => {
    if (selectedTeacherIds.length > 0) onAssign({ teacherUserIds: selectedTeacherIds });
    else if (visitingCodeValid) {
      onAssign({
        visiting: {
          code: visitingCode,
          fullName: visiting.fullName.trim().replace(/\s+/g, ' '),
          department: visiting.department.trim().toUpperCase(),
        },
      });
    }
  };

  const count = selectedTeacherIds.length;

  return (
    <Modal
      open={course !== null}
      onClose={onClose}
      dismissible={!assigning}
      icon={UserPlus}
      size="lg"
      title="Assign teacher"
      description={course ? `${course.code} — ${course.title}, session ${session}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={assigning}>Cancel</Button>
          <Button
            icon={UserPlus}
            onClick={submit}
            loading={assigning}
            disabled={count === 0 && !visitingCodeValid}
          >
            {count > 1 ? `Assign ${count} teachers` : visitingStarted && count === 0 ? 'Assign visiting teacher' : 'Assign teacher'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {serverError && <Alert tone="danger">{serverError}</Alert>}

        <section>
          <div className="mb-2 flex items-end justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">Department teachers</h3>
              <p className="text-xs text-ink-muted">
                Choose up to {remainingSlots} teacher{remainingSlots === 1 ? '' : 's'} for this course.
              </p>
            </div>
            <Badge tone={count > 0 ? 'brand' : 'neutral'}>{count} of {remainingSlots} selected</Badge>
          </div>

          <SearchInput value={search} onChange={setSearch} placeholder="Search by name or designation" />

          <ul className="mt-3 max-h-[38vh] space-y-1.5 overflow-y-auto pr-1" role="listbox" aria-multiselectable="true" aria-label="Teachers">
            {filteredTeachers.length === 0 ? (
              <li className="py-6 text-center text-sm text-ink-muted">
                {available.length === 0 ? 'Every available teacher is already assigned or on leave.' : 'No teacher matches this search.'}
              </li>
            ) : (
              filteredTeachers.map((teacher) => {
                const selected = selectedTeacherIds.includes(teacher.user_id);
                const disabled = !selected && !canSelectMore;
                return (
                  <li key={teacher.user_id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      disabled={disabled}
                      onClick={() => toggle(teacher.user_id)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors duration-quick ease-std',
                        selected
                          ? 'border-brand bg-brand-soft'
                          : 'border-line bg-surface hover:border-line-strong hover:bg-surface-muted',
                        disabled && 'cursor-not-allowed opacity-50 hover:border-line hover:bg-surface',
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors duration-quick',
                          selected ? 'border-brand bg-brand text-brand-fg' : 'border-line-strong',
                        )}
                      >
                        {selected && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </span>
                      <Avatar name={teacher.full_name} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{teacher.full_name}</span>
                        <span className="block text-xs text-ink-muted">{DESIGNATION_LABEL[teacher.designation] ?? teacher.designation}</span>
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {onLeaveCount > 0 && (
            <p className="mt-2 text-xs text-ink-muted">
              {onLeaveCount} teacher{onLeaveCount > 1 ? 's are' : ' is'} on leave and hidden from this list.
            </p>
          )}
        </section>

        {remainingSlots > 0 && (
          <section className="rounded-lg border border-dashed border-line-strong bg-surface-muted p-4">
            <h3 className="text-sm font-semibold text-ink">Visiting teacher</h3>
            <p className="mb-3 text-xs text-ink-muted">
              Not in Teacher Info (for example from ECE, IEM or HUM)? Add them here for this course only. They are not added to the department list.
            </p>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_minmax(0,7rem)]">
              <Input
                label="Short code"
                value={visiting.code}
                onChange={updateVisiting('code')}
                placeholder="AWH"
                maxLength={12}
                error={visiting.code.trim() && !visitingCodeValid ? 'Letters and digits only' : undefined}
              />
              <Input label="Full name (optional)" value={visiting.fullName} onChange={updateVisiting('fullName')} placeholder="Dr. A. B. M. Aowlad Hossain" maxLength={120} />
              <Input label="Department" value={visiting.department} onChange={updateVisiting('department')} placeholder="ECE" maxLength={20} />
            </div>
          </section>
        )}
      </div>
    </Modal>
  );
}

// ==========================================
// Main page
// ==========================================
export default function CourseAllocationPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [courses, setCourses] = useState<DBCourse[]>([]);
  const [teachers, setTeachers] = useState<TeacherData[]>([]);
  const [offerings, setOfferings] = useState<OfferingData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'unassigned' | 'assigned'>('all');
  const [search, setSearch] = useState('');
  const [assignCourse, setAssignCourse] = useState<DBCourse | null>(null);
  const [syncMode, setSyncMode] = useState<'polling' | 'live' | 'off'>('off');
  const [showUpload, setShowUpload] = useState(false);
  const [session, setSession] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const responses = await Promise.all([fetch('/api/courses'), fetch('/api/teachers'), fetch('/api/course-offerings')]);
      const [coursesData, teachersData, offeringsData] = await Promise.all(responses.map((r) => r.json().catch(() => null)));
      const failed = responses.findIndex((r) => !r.ok);
      if (failed !== -1) {
        const name = ['courses', 'teachers', 'course assignments'][failed];
        throw new Error(errorFrom([coursesData, teachersData, offeringsData][failed], `Could not load ${name} (${responses[failed].status})`));
      }

      setCourses(Array.isArray(coursesData) ? coursesData : []);
      const rawTeachers: Array<Record<string, unknown>> = Array.isArray(teachersData) ? teachersData : [];
      setTeachers(
        rawTeachers.map((t) => {
          const profile = (t.profiles ?? t.profile) as { email?: string; is_active?: boolean } | undefined;
          return {
            user_id: String(t.user_id),
            full_name: (t.full_name as string) || 'Unknown',
            phone: (t.phone as string) || null,
            department: (t.department as string) || 'CSE',
            designation: (t.designation as string) || '',
            is_on_leave: Boolean(t.is_on_leave),
            leave_reason: (t.leave_reason as string) || null,
            is_active: profile?.is_active !== false,
            profiles: { email: profile?.email || (t.email as string) || '' },
          };
        }),
      );
      const loaded = Array.isArray(offeringsData)
        ? (offeringsData as OfferingData[]).filter((offering) => !!(offering.teacher_user_id || offering.external_teacher_name))
        : [];
      setOfferings(loaded);
      // First load: open on the newest session that already has assignments.
      setSession((current) => current || loaded.map((o) => o.session || '').filter(Boolean).sort().pop() || defaultSession());
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Keep the list fresh: local installs poll, hosted Supabase listens for changes.
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    // The desktop build talks to 127.0.0.1, where no realtime server exists: poll instead.
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
    if (isLocal) {
      setSyncMode('polling');
      const interval = setInterval(() => void fetchData(), 30_000);
      return () => clearInterval(interval);
    }
    const channel = supabase
      .channel('course-allocation-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'course_offerings' }, () => fetchData())
      .subscribe((status) => setSyncMode(status === 'SUBSCRIBED' ? 'live' : 'off'));
    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchData]);

  const offeringsByCourse = useMemo(() => {
    const map = new Map<string, OfferingData[]>();
    for (const o of offerings) {
      if (o.session !== session) continue;
      const list = map.get(o.course_id) ?? [];
      list.push(o);
      map.set(o.course_id, list);
    }
    return map;
  }, [offerings, session]);

  const filteredCourses = useMemo(() => {
    const term = search.trim().toLowerCase();
    return courses.filter((c) => {
      const list = offeringsByCourse.get(c.id) ?? [];
      if (filterType !== 'all' && (c.course_type || 'Theory') !== filterType) return false;
      if (filterStatus === 'unassigned' && list.length > 0) return false;
      if (filterStatus === 'assigned' && list.length === 0) return false;
      if (!term) return true;
      return (
        c.code.toLowerCase().includes(term) ||
        c.title.toLowerCase().includes(term) ||
        list.some((o) => offeringTeacherName(o).toLowerCase().includes(term))
      );
    });
  }, [courses, offeringsByCourse, filterType, filterStatus, search]);

  const unassigned = courses.filter((c) => (offeringsByCourse.get(c.id)?.length ?? 0) === 0).length;
  const sessionAssignments = [...offeringsByCourse.values()].reduce((sum, list) => sum + list.length, 0);
  const sessionOptions = [...new Set([...SESSIONS, ...offerings.map((o) => o.session || '').filter(Boolean), session].filter(Boolean))].sort().reverse();

  const openAssign = (course: DBCourse) => {
    setAssignError(null);
    setAssignCourse(course);
  };

  const handleAssign = async ({ teacherUserIds, visiting }: AssignTeacherInput) => {
    if (!assignCourse) return;
    setAssigning(true);
    setAssignError(null);
    const targets: Array<string | undefined> = teacherUserIds?.length ? teacherUserIds : [undefined];
    let saved = 0;
    try {
      for (const teacherId of targets) {
        const res = await fetch('/api/course-offerings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            course_id: assignCourse.id,
            teacher_user_id: teacherId,
            session,
            external_teacher_name: teacherId ? undefined : visiting?.code,
            external_teacher_full_name: teacherId ? undefined : visiting?.fullName || undefined,
            external_teacher_department: teacherId ? undefined : visiting?.department || undefined,
          }),
        });
        const result = await res.json().catch(() => null);
        if (!res.ok || result?.success === false) {
          throw new Error(errorFrom(result, `Failed to assign teacher (${res.status})`));
        }
        saved += 1;
      }
      toast(
        'success',
        visiting ? 'Visiting teacher assigned' : `${saved} teacher${saved > 1 ? 's' : ''} assigned`,
        `${assignCourse.code} — ${assignCourse.title}`,
      );
      setAssignCourse(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to assign teacher';
      setAssignError(saved > 0 ? `${saved} of ${targets.length} saved. ${message}` : message);
    } finally {
      setAssigning(false);
      // Refresh even after a partial failure so the table shows what was saved.
      if (saved > 0) await fetchData();
    }
  };

  const handleRemove = async (offering: OfferingData, course: DBCourse) => {
    const name = offeringTeacherName(offering);
    const ok = await confirm({
      title: 'Remove teacher from course?',
      message: (
        <>
          <span className="font-medium text-ink">{name}</span> will no longer teach{' '}
          <span className="font-medium text-ink">{course.code} — {course.title}</span>. Routine slots that use this
          assignment may also be affected.
        </>
      ),
      confirmLabel: 'Remove teacher',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/course-offerings?id=${encodeURIComponent(offering.id)}`, { method: 'DELETE' });
      if (!res.ok) {
        const result = await res.json().catch(() => null);
        toast('danger', 'Could not remove teacher', errorFrom(result, `Server returned ${res.status}`));
        return;
      }
      toast('success', 'Teacher removed', `${name} from ${course.code}`);
      await fetchData();
    } catch {
      toast('danger', 'Could not remove teacher', 'The server could not be reached.');
    }
  };

  const hasFilters = filterType !== 'all' || filterStatus !== 'all' || search.trim() !== '';
  const visibleOfferings = useMemo(
    () => filteredCourses.flatMap((c) => (offeringsByCourse.get(c.id) ?? []).map((offering) => ({ offering, course: c }))),
    [filteredCourses, offeringsByCourse],
  );
  const visibleIds = useMemo(() => visibleOfferings.map((v) => v.offering.id), [visibleOfferings]);
  const selection = useSelection(visibleIds);
  const bulkDelete = useBulkDelete();

  const handleRemoveMarked = () => bulkDelete.run(
    visibleOfferings.filter((v) => selection.isMarked(v.offering.id)),
    {
      noun: ['assignment', 'assignments'],
      message: 'The marked teachers will no longer teach these courses. Routine slots that use these assignments may also be affected.',
      remove: async ({ offering }) => {
        const res = await fetch(`/api/course-offerings?id=${encodeURIComponent(offering.id)}`, { method: 'DELETE' });
        return res.ok ? null : errorFrom(await res.json().catch(() => null), `Server returned ${res.status}`);
      },
      describe: ({ offering, course }) => `${offeringTeacherName(offering)} (${course.code})`,
      onDone: async () => { selection.clear(); await fetchData(); },
    },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={BookUser}
        title="Teacher & Course"
        description="Assign up to two department teachers, or one visiting teacher, to each course."
        actions={
          <>
            <Button variant="secondary" icon={Upload} onClick={() => setShowUpload(true)}>Upload CSV</Button>
            <Button variant="secondary" icon={RefreshCw} onClick={fetchData} loading={loading}>Refresh</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Total courses" value={courses.length} icon={BookOpen} tone="brand" />
        <StatCard label="Teacher assignments" value={sessionAssignments} icon={Users} tone="info" hint={`Session ${session}`} />
        <StatCard
          label="Courses without a teacher"
          value={unassigned}
          icon={CircleAlert}
          tone={unassigned > 0 ? 'accent' : 'neutral'}
          hint={syncMode === 'polling' ? 'List refreshes every 30 seconds' : syncMode === 'live' ? 'Live updates on' : undefined}
        />
      </div>

      {loadError && (
        <Alert
          tone="danger"
          title="Assignments could not be loaded"
          action={<Button size="sm" variant="secondary" onClick={fetchData}>Retry</Button>}
        >
          {loadError}
        </Alert>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search course or teacher"
          wrapperClassName="lg:max-w-sm"
        />
        <Select value={session} onChange={(e) => setSession(e.target.value)} aria-label="Session" wrapperClassName="lg:w-44">
          {sessionOptions.map((s) => <option key={s} value={s}>Session {s}</option>)}
        </Select>
        <Select value={filterType} onChange={(e) => setFilterType(e.target.value)} aria-label="Filter by type" wrapperClassName="lg:w-48">
          <option value="all">All types</option>
          {COURSE_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
        </Select>
        <Select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
          aria-label="Filter by assignment"
          wrapperClassName="lg:w-52"
        >
          <option value="all">All courses</option>
          <option value="unassigned">Without a teacher</option>
          <option value="assigned">With a teacher</option>
        </Select>
        {visibleIds.length > 0 && (
          <Checkbox
            checked={selection.allMarked}
            indeterminate={selection.someMarked}
            onChange={selection.toggleAll}
            label="Mark all shown assignments"
            text="Mark all assignments"
            className="lg:ml-auto"
          />
        )}
      </div>

      <SelectionBar
        count={selection.count}
        noun={['assignment', 'assignments']}
        onClear={selection.clear}
        onDelete={handleRemoveMarked}
        busy={bulkDelete.busy}
      />

      <TableCard
        busy={loading}
        footer={<span>Showing {filteredCourses.length} of {courses.length} courses, {sessionAssignments} assignments in session {session}</span>}
      >
        <table className="ui-table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Type</th>
              <th className="text-right">Credit</th>
              <th className="w-[42%]">Assigned teachers</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && courses.length === 0 ? (
              <TableSkeletonRows columns={5} />
            ) : filteredCourses.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <EmptyState
                    icon={BookUser}
                    title={courses.length === 0 ? 'No courses yet' : 'No courses match these filters'}
                    description={courses.length === 0 ? 'Add courses in Course List first.' : 'Try a different search or filter.'}
                    action={
                      hasFilters ? (
                        <Button variant="secondary" onClick={() => { setSearch(''); setFilterType('all'); setFilterStatus('all'); }}>
                          Clear filters
                        </Button>
                      ) : undefined
                    }
                  />
                </td>
              </tr>
            ) : (
              filteredCourses.map((course) => {
                const list = offeringsByCourse.get(course.id) ?? [];
                const full = list.length >= MAX_TEACHERS_PER_COURSE;
                const type = course.course_type || 'Theory';
                return (
                  <tr key={course.id}>
                    <td>
                      <p className="whitespace-nowrap font-semibold tabular-nums">{course.code}</p>
                      <p className="mt-0.5 text-[13px] text-ink-muted">{course.title}</p>
                    </td>
                    <td><Badge tone={TYPE_TONE[type] ?? 'neutral'}>{typeLabel(type)}</Badge></td>
                    <td className="text-right tabular-nums">{course.credit}</td>
                    <td>
                      {list.length === 0 ? (
                        <Badge tone="warning" icon={CircleAlert}>No teacher assigned</Badge>
                      ) : (
                        <ul className="space-y-1.5">
                          {list.map((offering) => {
                            const name = offeringTeacherName(offering);
                            const visiting = !offering.teachers || offering.teachers.department === 'External';
                            return (
                              <li
                                key={offering.id}
                                className={cn(
                                  'flex max-w-lg items-center gap-2.5 rounded-lg border bg-surface px-2.5 py-1.5',
                                  selection.isMarked(offering.id) ? 'border-brand ring-1 ring-brand' : 'border-line',
                                )}
                              >
                                <Checkbox
                                  checked={selection.isMarked(offering.id)}
                                  onChange={(on) => selection.toggle(offering.id, on)}
                                  label={`Mark ${name} on ${course.code}`}
                                />
                                <Avatar name={name} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-medium">{name}</p>
                                  <div className="mt-0.5 flex flex-wrap gap-1">
                                    {visiting && <Badge tone="accent">Visiting{offering.external_teacher_department ? `, ${offering.external_teacher_department}` : ''}</Badge>}
                                    {offering.term && <Badge>Term {offering.term}</Badge>}
                                    {offering.session && <Badge>Session {offering.session}</Badge>}
                                    {offering.section && <Badge>Section {offering.section}</Badge>}
                                  </div>
                                </div>
                                <IconButton
                                  label={`Remove ${name} from ${course.code}`}
                                  icon={X}
                                  variant="danger-ghost"
                                  onClick={() => handleRemove(offering, course)}
                                />
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </td>
                    <td className="text-right">
                      <Button
                        size="sm"
                        variant={list.length === 0 ? 'primary' : 'secondary'}
                        icon={UserPlus}
                        onClick={() => openAssign(course)}
                        disabled={full}
                        title={full ? `A course can have at most ${MAX_TEACHERS_PER_COURSE} teachers` : undefined}
                      >
                        {full ? 'Full' : 'Assign'}
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </TableCard>

      <AssignTeacherModal
        course={assignCourse}
        session={session}
        allTeachers={teachers}
        existingAssignments={assignCourse ? (offeringsByCourse.get(assignCourse.id) ?? []).map((o) => o.teacher_user_id) : []}
        onClose={() => setAssignCourse(null)}
        onAssign={handleAssign}
        assigning={assigning}
        serverError={assignError}
      />

      <FileUploadModal
        show={showUpload}
        onClose={() => setShowUpload(false)}
        onImportComplete={fetchData}
        config={courseAllocationUploadConfig}
      />
    </div>
  );
}
