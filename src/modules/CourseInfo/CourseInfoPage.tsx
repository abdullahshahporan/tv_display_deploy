"use client";

import { Button, IconButton } from '@/components/ui/Button';
import { Badge, type BadgeTone, PageHeader, StatCard, TableCard, TableSkeletonRows } from '@/components/ui/Display';
import { Alert, EmptyState, useConfirm, useToast } from '@/components/ui/Feedback';
import { Input, SearchInput, Select, Textarea } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { Checkbox, SelectionBar, useBulkDelete, useSelection } from '@/components/ui/Selection';
import { courseUploadConfig, FileUploadModal } from '@/components/upload';
import { cn } from '@/lib/cn';
import { DBCourse } from '@/lib/supabase';
import { BookOpen, ChevronDown, FlaskConical, GraduationCap, Layers, Pencil, Plus, RefreshCw, Trash2, Upload } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

export const COURSE_TYPES = ['Theory', 'Lab', 'Thesis', 'Project'] as const;

const TYPE_TONE: Record<string, BadgeTone> = {
  Theory: 'info',
  Lab: 'brand',
  Thesis: 'accent',
  Project: 'neutral',
};

const typeLabel = (type: string) => (type === 'Lab' ? 'Lab / Sessional' : type);

type CourseInput = { code: string; title: string; credit: number; course_type: string; description: string };

async function readJson(res: Response): Promise<unknown> {
  return res.json().catch(() => null);
}

function errorFrom(body: unknown, fallback: string): string {
  if (body && typeof body === 'object') {
    const b = body as { error?: unknown; message?: unknown };
    if (typeof b.error === 'string') return b.error;
    if (typeof b.message === 'string') return b.message;
  }
  return fallback;
}

// ==========================================
// Add / Edit Course Modal
// ==========================================
function CourseFormModal({
  open,
  course,
  onClose,
  onSave,
  saving,
  serverError,
}: {
  open: boolean;
  course: DBCourse | null; // null = add mode
  onClose: () => void;
  onSave: (data: CourseInput) => void;
  saving: boolean;
  serverError: string | null;
}) {
  const isEdit = !!course;
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [credit, setCredit] = useState('3');
  const [courseType, setCourseType] = useState('Theory');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Reset the form each time the modal opens.
  useEffect(() => {
    if (!open) return;
    setCode(course?.code || '');
    setTitle(course?.title || '');
    setCredit(course?.credit?.toString() || '3');
    setCourseType(course?.course_type || 'Theory');
    setDescription(course?.description || '');
    setErrors({});
  }, [open, course]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!code.trim()) next.code = 'Course code is required';
    if (!title.trim()) next.title = 'Title is required';
    const creditNum = parseFloat(credit);
    if (isNaN(creditNum) || creditNum <= 0) next.credit = 'Credit must be greater than 0';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    onSave({
      code: code.trim().toUpperCase(),
      title: title.trim(),
      credit: creditNum,
      course_type: courseType,
      description: description.trim(),
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saving}
      icon={BookOpen}
      title={isEdit ? 'Edit course' : 'Add course'}
      description={isEdit ? `${course?.code} — ${course?.title}` : 'Add a course to the department curriculum.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="course-form" loading={saving}>{isEdit ? 'Save changes' : 'Add course'}</Button>
        </>
      }
    >
      <form id="course-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {serverError && <Alert tone="danger">{serverError}</Alert>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
          <Input
            wrapperClassName="sm:col-span-2"
            label="Course code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="CSE 3201"
            error={errors.code}
          />
          <Input
            wrapperClassName="sm:col-span-3"
            label="Title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Software Engineering"
            error={errors.title}
          />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Credit"
            required
            type="number"
            step="0.25"
            min="0.25"
            value={credit}
            onChange={(e) => setCredit(e.target.value)}
            error={errors.credit}
          />
          <Select label="Type" value={courseType} onChange={(e) => setCourseType(e.target.value)}>
            {COURSE_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
          </Select>
        </div>
        <Textarea
          label="Description"
          hint="Optional"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Brief course description"
        />
      </form>
    </Modal>
  );
}

// ==========================================
// Main Course Info Page
// ==========================================
export default function CourseInfoPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [courses, setCourses] = useState<DBCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editCourse, setEditCourse] = useState<DBCourse | null>(null);
  const [showUpload, setShowUpload] = useState(false);

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/courses');
      const body = await readJson(res);
      const list = Array.isArray(body) ? body : (body as { data?: unknown } | null)?.data;
      if (!res.ok || !Array.isArray(list)) throw new Error(errorFrom(body, `Server returned ${res.status}`));
      setCourses(list as DBCourse[]);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load courses');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  const filteredCourses = useMemo(() => {
    const term = search.trim().toLowerCase();
    return courses.filter((c) => {
      const matchesType = filterType === 'all' || (c.course_type || 'Theory') === filterType;
      const matchesSearch = !term || c.code.toLowerCase().includes(term) || c.title.toLowerCase().includes(term);
      return matchesType && matchesSearch;
    });
  }, [courses, filterType, search]);

  const stats = useMemo(() => ({
    total: courses.length,
    theory: courses.filter((c) => (c.course_type || 'Theory') === 'Theory').length,
    lab: courses.filter((c) => c.course_type === 'Lab').length,
    credits: courses.reduce((sum, c) => sum + Number(c.credit || 0), 0),
  }), [courses]);

  const openForm = (course: DBCourse | null) => {
    setEditCourse(course);
    setFormError(null);
    setShowForm(true);
  };

  const handleSave = async (data: CourseInput) => {
    setSaving(true);
    setFormError(null);
    try {
      const isEdit = !!editCourse;
      const res = await fetch('/api/courses', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEdit ? { id: editCourse!.id, ...data } : data),
      });
      const body = await readJson(res);
      if (!res.ok || (body as { success?: boolean } | null)?.success === false) {
        setFormError(errorFrom(body, `Failed to save course (${res.status})`));
        return;
      }
      toast('success', isEdit ? 'Course updated' : 'Course added', `${data.code} — ${data.title}`);
      setShowForm(false);
      setEditCourse(null);
      await fetchCourses();
    } catch {
      setFormError('Could not reach the server. Check that KUET CSE Interface is running.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (course: DBCourse) => {
    const ok = await confirm({
      title: 'Delete course?',
      message: (
        <>
          <span className="font-medium text-ink">{course.code} — {course.title}</span> will be removed permanently.
          Courses that are assigned to a teacher cannot be deleted.
        </>
      ),
      confirmLabel: 'Delete course',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/courses?id=${encodeURIComponent(course.id)}`, { method: 'DELETE' });
      if (!res.ok) {
        toast('danger', 'Could not delete course', errorFrom(await readJson(res), `Server returned ${res.status}`));
        return;
      }
      if (expandedId === course.id) setExpandedId(null);
      toast('success', 'Course deleted', course.code);
      await fetchCourses();
    } catch {
      toast('danger', 'Could not delete course', 'The server could not be reached.');
    }
  };

  const hasFilters = filterType !== 'all' || search.trim() !== '';
  const visibleIds = useMemo(() => filteredCourses.map((c) => c.id), [filteredCourses]);
  const selection = useSelection(visibleIds);
  const bulkDelete = useBulkDelete();

  const handleDeleteMarked = () => bulkDelete.run(
    filteredCourses.filter((c) => selection.isMarked(c.id)),
    {
      noun: ['course', 'courses'],
      message: 'They will be removed permanently. Courses that are assigned to a teacher are not deleted.',
      remove: async (c) => {
        const res = await fetch(`/api/courses?id=${encodeURIComponent(c.id)}`, { method: 'DELETE' });
        return res.ok ? null : errorFrom(await readJson(res), `Server returned ${res.status}`);
      },
      describe: (c) => c.code,
      onDone: async () => { selection.clear(); setExpandedId(null); await fetchCourses(); },
    },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={BookOpen}
        title="Course List"
        description="All courses in the CSE curriculum. Select a row to see its description."
        actions={
          <>
            <Button variant="secondary" icon={Upload} onClick={() => setShowUpload(true)}>Upload CSV</Button>
            <Button icon={Plus} onClick={() => openForm(null)}>Add course</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total courses" value={stats.total} icon={BookOpen} tone="brand" />
        <StatCard label="Theory" value={stats.theory} icon={Layers} tone="info" />
        <StatCard label="Lab / Sessional" value={stats.lab} icon={FlaskConical} tone="accent" />
        <StatCard label="Total credits" value={stats.credits % 1 === 0 ? stats.credits : stats.credits.toFixed(2)} icon={GraduationCap} tone="neutral" />
      </div>

      {loadError && (
        <Alert
          tone="danger"
          title="Courses could not be loaded"
          action={<Button size="sm" variant="secondary" onClick={fetchCourses}>Retry</Button>}
        >
          {loadError}
        </Alert>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by code or title" wrapperClassName="sm:max-w-sm" />
        <Select value={filterType} onChange={(e) => setFilterType(e.target.value)} aria-label="Filter by type" wrapperClassName="sm:w-48">
          <option value="all">All types</option>
          {COURSE_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
        </Select>
        <Button variant="secondary" icon={RefreshCw} onClick={fetchCourses} loading={loading} className="sm:ml-auto">
          Refresh
        </Button>
      </div>

      <SelectionBar
        count={selection.count}
        noun={['course', 'courses']}
        onClear={selection.clear}
        onDelete={handleDeleteMarked}
        busy={bulkDelete.busy}
      />

      <TableCard
        busy={loading}
        footer={<span>Showing {filteredCourses.length} of {stats.total} courses</span>}
      >
        <table className="ui-table">
          <thead>
            <tr>
              <th className="w-10 !pr-0">
                <Checkbox
                  checked={selection.allMarked}
                  indeterminate={selection.someMarked}
                  onChange={selection.toggleAll}
                  label="Mark all shown courses"
                  disabled={filteredCourses.length === 0}
                />
              </th>
              <th className="w-10" aria-label="Expand" />
              <th>Code</th>
              <th>Title</th>
              <th>Type</th>
              <th className="text-right">Credit</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && courses.length === 0 ? (
              <TableSkeletonRows columns={7} />
            ) : filteredCourses.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <EmptyState
                    icon={BookOpen}
                    title={hasFilters ? 'No courses match these filters' : 'No courses yet'}
                    description={hasFilters ? 'Try a different code, title or type.' : 'Add the first course or import a CSV file.'}
                    action={
                      hasFilters ? (
                        <Button variant="secondary" onClick={() => { setSearch(''); setFilterType('all'); }}>Clear filters</Button>
                      ) : (
                        <Button icon={Plus} onClick={() => openForm(null)}>Add course</Button>
                      )
                    }
                  />
                </td>
              </tr>
            ) : (
              filteredCourses.map((course) => {
                const expanded = expandedId === course.id;
                const type = course.course_type || 'Theory';
                return (
                  <React.Fragment key={course.id}>
                    <tr className={cn('cursor-pointer', selection.isMarked(course.id) && '!bg-brand-soft')} onClick={() => setExpandedId(expanded ? null : course.id)}>
                      <td className="!pr-0">
                        <Checkbox
                          checked={selection.isMarked(course.id)}
                          onChange={(on) => selection.toggle(course.id, on)}
                          label={`Mark ${course.code}`}
                        />
                      </td>
                      <td className="!pr-0">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-label={expanded ? `Hide details for ${course.code}` : `Show details for ${course.code}`}
                          onClick={(e) => { e.stopPropagation(); setExpandedId(expanded ? null : course.id); }}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-surface-sunken hover:text-ink"
                        >
                          <ChevronDown className={cn('h-4 w-4 transition-transform duration-quick ease-std', expanded && 'rotate-180')} aria-hidden />
                        </button>
                      </td>
                      <td className="whitespace-nowrap font-semibold tabular-nums">{course.code}</td>
                      <td>
                        <p className="font-medium">{course.title}</p>
                        {course.description && !expanded && (
                          <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-ink-subtle">{course.description}</p>
                        )}
                      </td>
                      <td><Badge tone={TYPE_TONE[type] ?? 'neutral'}>{typeLabel(type)}</Badge></td>
                      <td className="text-right tabular-nums">{course.credit}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          <IconButton label={`Edit ${course.code}`} icon={Pencil} onClick={() => openForm(course)} />
                          <IconButton label={`Delete ${course.code}`} icon={Trash2} variant="danger-ghost" onClick={() => handleDelete(course)} />
                        </div>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="!bg-surface-muted hover:!bg-surface-muted">
                        <td colSpan={2} />
                        <td colSpan={5} className="!py-4">
                          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                            <div className="md:col-span-2">
                              <p className="text-xs font-medium text-ink-muted">Description</p>
                              <p className="mt-1 text-sm leading-relaxed text-ink">
                                {course.description || <span className="text-ink-subtle">No description added.</span>}
                              </p>
                            </div>
                            <dl className="grid grid-cols-2 gap-4 text-sm">
                              <div>
                                <dt className="text-xs font-medium text-ink-muted">Credit</dt>
                                <dd className="mt-1 tabular-nums">{course.credit}</dd>
                              </div>
                              {course.created_at && (
                                <div>
                                  <dt className="text-xs font-medium text-ink-muted">Added</dt>
                                  <dd className="mt-1">
                                    {new Date(course.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  </dd>
                                </div>
                              )}
                            </dl>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </TableCard>

      <CourseFormModal
        open={showForm}
        course={editCourse}
        onClose={() => { setShowForm(false); setEditCourse(null); }}
        onSave={handleSave}
        saving={saving}
        serverError={formError}
      />

      <FileUploadModal
        show={showUpload}
        onClose={() => setShowUpload(false)}
        onImportComplete={fetchCourses}
        config={courseUploadConfig}
      />
    </div>
  );
}
