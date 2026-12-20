"use client";

import { Button } from '@/components/ui/Button';
import { Avatar, Card, PageHeader } from '@/components/ui/Display';
import { Alert, EmptyState, Skeleton, useConfirm, useToast } from '@/components/ui/Feedback';
import { Input, SearchInput, Select } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { Checkbox, SelectionBar, useBulkDelete, useSelection } from '@/components/ui/Selection';
import { FileUploadModal, teacherUploadConfig } from '@/components/upload';
import { TeacherDesignation, TeacherWithAuth } from '@/lib/supabase';
import {
  addTeacher,
  deleteTeacher,
  getAllTeachersResult,
  setTeacherHead,
  updateTeacherProfile,
  uploadTeacherPhoto,
} from '@/services/teacherService';
import { ImageUp, Plus, Trash2, Upload, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FacultyCard, { DESIGNATION_OPTIONS } from './FacultyCard';

const EMPTY_FORM = { full_name: '', short_code: '', phone: '', designation: 'LECTURER' as TeacherDesignation, photo_url: '' };

const DESIGNATION_RANK: Record<string, number> = {
  PROFESSOR: 0,
  ASSOCIATE_PROFESSOR: 1,
  ASSISTANT_PROFESSOR: 2,
  LECTURER: 3,
};

export default function FacultyInfoPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [teachers, setTeachers] = useState<TeacherWithAuth[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDesignation, setFilterDesignation] = useState<string>('all');

  const [addOpen, setAddOpen] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [editingTeacher, setEditingTeacher] = useState<TeacherWithAuth | null>(null);
  const [editFormData, setEditFormData] = useState(EMPTY_FORM);
  const [showUpload, setShowUpload] = useState(false);

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const result = await getAllTeachersResult();
    if (result.success && result.data) {
      setTeachers(result.data.filter((teacher) => teacher.department !== 'External' && teacher.profile?.is_active !== false));
    } else {
      setTeachers([]);
      setLoadError(result.error || 'Failed to load teacher records');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  const filteredTeachers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return teachers
      .filter((t) => {
        const matchesSearch =
          !term ||
          t.full_name.toLowerCase().includes(term) ||
          (t.teacher_uid ?? '').toLowerCase().includes(term);
        const matchesDesignation = filterDesignation === 'all' || t.designation === filterDesignation;
        return matchesSearch && matchesDesignation;
      })
      .sort((a, b) => {
        if (a.is_on_leave !== b.is_on_leave) return a.is_on_leave ? 1 : -1;
        return (DESIGNATION_RANK[a.designation] ?? 9) - (DESIGNATION_RANK[b.designation] ?? 9);
      });
  }, [teachers, searchTerm, filterDesignation]);

  const activeTeachers = filteredTeachers.filter((t) => !t.is_on_leave);
  const onLeaveTeachers = filteredTeachers.filter((t) => t.is_on_leave);
  const hasFilters = filterDesignation !== 'all' || searchTerm.trim() !== '';
  const visibleIds = useMemo(() => filteredTeachers.map((t) => t.user_id), [filteredTeachers]);
  const selection = useSelection(visibleIds);
  const bulkDelete = useBulkDelete();

  const handleDeleteMarked = () => bulkDelete.run(
    filteredTeachers.filter((t) => selection.isMarked(t.user_id)),
    {
      noun: ['teacher', 'teachers'],
      message: 'They will be removed from Teacher Info. Existing routine records are kept. Adding the same short code later restores a teacher.',
      remove: async (t) => { const result = await deleteTeacher(t.user_id); return result.success ? null : result.error || 'Delete failed'; },
      describe: (t) => t.teacher_uid,
      onDone: async () => { selection.clear(); await loadTeachers(); },
    },
  );

  // ── Actions ─────────────────────────────────────────

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const result = await addTeacher(formData);
    setSaving(false);
    if (result.success) {
      toast('success', 'Teacher added', formData.full_name);
      setFormData(EMPTY_FORM);
      setAddOpen(false);
      await loadTeachers();
    } else {
      setFormError(result.error || 'Failed to add teacher');
    }
  };

  const handleDelete = async (teacher: TeacherWithAuth) => {
    const ok = await confirm({
      title: 'Delete this teacher?',
      message: `${teacher.full_name} will be removed from Teacher Info. Existing routine records are kept.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    const result = await deleteTeacher(teacher.user_id);
    if (result.success) {
      toast('success', 'Teacher deleted', teacher.full_name);
      await loadTeachers();
    } else {
      toast('danger', 'Could not delete teacher', result.error);
    }
  };

  const handleEditProfile = (teacher: TeacherWithAuth) => {
    setEditingTeacher(teacher);
    setFormError(null);
    setEditFormData({
      full_name: teacher.full_name,
      short_code: teacher.teacher_uid,
      phone: teacher.phone ?? '',
      designation: teacher.designation,
      photo_url: teacher.photo_url ?? '',
    });
  };

  const handlePhoto = async (teacher: TeacherWithAuth, file: File | null) => {
    if (!file) {
      const ok = await confirm({
        title: 'Remove this photo?',
        message: `${teacher.full_name} will show initials in Teacher Info and on the TV.`,
        confirmLabel: 'Remove photo',
        tone: 'danger',
      });
      if (!ok) return;
    }
    try {
      const photo_url = file ? await uploadTeacherPhoto(file) : '';
      const result = await updateTeacherProfile(teacher.user_id, { photo_url });
      if (!result.success) throw new Error(result.error || 'Could not save the photo');
      toast('success', file ? 'Photo saved' : 'Photo removed', teacher.full_name);
      await loadTeachers();
    } catch (error) {
      toast('danger', 'Photo was not saved', error instanceof Error ? error.message : String(error));
    }
  };

  const handleToggleHead = async (teacher: TeacherWithAuth) => {
    const makeHead = !(teacher.is_head || teacher.profile?.role === 'HEAD');
    const ok = await confirm({
      title: makeHead ? 'Make department head?' : 'Remove as department head?',
      message: makeHead
        ? `${teacher.full_name} will be shown as Head of the Department on the TV. Any current head is replaced.`
        : `${teacher.full_name} will no longer be shown as Head of the Department.`,
      confirmLabel: makeHead ? 'Make head' : 'Remove',
    });
    if (!ok) return;
    const result = await setTeacherHead(teacher.user_id, makeHead);
    if (result.success) {
      toast('success', makeHead ? 'Department head updated' : 'Head removed', teacher.full_name);
      await loadTeachers();
    } else {
      toast('danger', 'Could not update department head', result.error);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeacher) return;
    setSaving(true);
    setFormError(null);
    const result = await updateTeacherProfile(editingTeacher.user_id, editFormData);
    setSaving(false);
    if (result.success) {
      toast('success', 'Profile updated', editFormData.full_name);
      setEditingTeacher(null);
      await loadTeachers();
    } else {
      setFormError(result.error || 'Failed to update profile');
    }
  };

  const cardHandlers = {
    onUpdate: handleEditProfile,
    onDelete: handleDelete,
    onToggleHead: handleToggleHead,
    onPhoto: handlePhoto,
    onMark: (teacher: TeacherWithAuth, on: boolean) => selection.toggle(teacher.user_id, on),
  };

  // ── Render ──────────────────────────────────────────

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Users}
        title="Teacher Info"
        description="Permanent department teachers. Visiting teachers are added with their course in Teacher & Course."
        actions={
          <>
            <Button variant="secondary" icon={Upload} onClick={() => setShowUpload(true)}>Upload CSV</Button>
            <Button icon={Plus} onClick={() => { setFormError(null); setAddOpen(true); }}>Add teacher</Button>
          </>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          placeholder="Search by name or short code"
          wrapperClassName="sm:max-w-sm"
        />
        <Select
          value={filterDesignation}
          onChange={(e) => setFilterDesignation(e.target.value)}
          aria-label="Filter by designation"
          wrapperClassName="sm:w-56"
        >
          <option value="all">All designations</option>
          {DESIGNATION_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
        </Select>
        {!loading && !loadError && filteredTeachers.length > 0 && (
          <Checkbox
            checked={selection.allMarked}
            indeterminate={selection.someMarked}
            onChange={selection.toggleAll}
            label="Mark all shown teachers"
            text="Mark all"
          />
        )}
        {!loading && !loadError && (
          <p className="text-sm text-ink-muted sm:ml-auto">
            {filteredTeachers.length} of {teachers.length} teachers
          </p>
        )}
      </div>

      <SelectionBar
        count={selection.count}
        noun={['teacher', 'teachers']}
        onClear={selection.clear}
        onDelete={handleDeleteMarked}
        busy={bulkDelete.busy}
      />

      {loadError ? (
        <Alert
          tone="danger"
          title="Teacher records could not be loaded"
          action={<Button size="sm" variant="secondary" onClick={loadTeachers}>Retry</Button>}
        >
          {loadError}
        </Alert>
      ) : loading && teachers.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading teachers">
          {Array.from({ length: 6 }, (_, i) => (
            <Card key={i} aria-hidden>
              <div className="flex items-center gap-3.5">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
              <div className="mt-5 space-y-2 border-t border-line pt-4">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </Card>
          ))}
        </div>
      ) : filteredTeachers.length === 0 ? (
        <Card padded={false}>
          <EmptyState
            icon={Users}
            title={hasFilters ? 'No teachers match these filters' : 'No teachers yet'}
            description={hasFilters ? 'Try a different name or designation.' : 'Add the first teacher, or import a CSV file.'}
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={() => { setSearchTerm(''); setFilterDesignation('all'); }}>Clear filters</Button>
              ) : (
                <Button icon={Plus} onClick={() => setAddOpen(true)}>Add teacher</Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {activeTeachers.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {activeTeachers.map((teacher) => (
                <FacultyCard key={teacher.user_id} teacher={teacher} marked={selection.isMarked(teacher.user_id)} {...cardHandlers} />
              ))}
            </div>
          )}

          {onLeaveTeachers.length > 0 && (
            <section aria-labelledby="on-leave-heading">
              <div className="mb-3">
                <h2 id="on-leave-heading" className="text-[15px] font-semibold text-ink">
                  On leave <span className="font-normal text-ink-muted">({onLeaveTeachers.length})</span>
                </h2>
                <p className="text-sm text-ink-muted">These teachers cannot be assigned to courses until marked present.</p>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {onLeaveTeachers.map((teacher) => (
                  <FacultyCard key={teacher.user_id} teacher={teacher} marked={selection.isMarked(teacher.user_id)} {...cardHandlers} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Add teacher */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        dismissible={!saving}
        icon={UserPlus}
        title="Add teacher"
        description="Add a permanent department teacher."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddOpen(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" form="add-teacher-form" loading={saving}>Add teacher</Button>
          </>
        }
      >
        <form id="add-teacher-form" onSubmit={handleAdd} className="space-y-4">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <PhotoField
            name={formData.full_name}
            value={formData.photo_url}
            onChange={(photo_url) => setFormData((prev) => ({ ...prev, photo_url }))}
            onError={setFormError}
          />
          <Input
            label="Full name"
            required
            value={formData.full_name}
            onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
            disabled={saving}
          />
          <Input
            label="Short code"
            required
            placeholder="MAH"
            value={formData.short_code}
            onChange={(e) => setFormData({ ...formData, short_code: e.target.value.toUpperCase() })}
            disabled={saving}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Contact no."
              required
              type="tel"
              placeholder="01712345678"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              disabled={saving}
            />
            <Select
              label="Designation"
              value={formData.designation}
              onChange={(e) => setFormData({ ...formData, designation: e.target.value as TeacherDesignation })}
              disabled={saving}
            >
              {DESIGNATION_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </Select>
          </div>
        </form>
      </Modal>

      {/* Edit profile */}
      <Modal
        open={editingTeacher !== null}
        onClose={() => setEditingTeacher(null)}
        dismissible={!saving}
        title="Edit profile"
        description={editingTeacher?.teacher_uid}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditingTeacher(null)} disabled={saving}>Cancel</Button>
            <Button type="submit" form="edit-teacher-form" loading={saving}>Save changes</Button>
          </>
        }
      >
        <form id="edit-teacher-form" onSubmit={handleUpdateProfile} className="space-y-4">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <PhotoField
            name={editFormData.full_name}
            value={editFormData.photo_url}
            onChange={(photo_url) => setEditFormData((prev) => ({ ...prev, photo_url }))}
            onError={setFormError}
          />
          <Input
            label="Full name"
            required
            value={editFormData.full_name}
            onChange={(e) => setEditFormData({ ...editFormData, full_name: e.target.value })}
          />
          <Input
            label="Short code"
            required
            value={editFormData.short_code}
            onChange={(e) => setEditFormData({ ...editFormData, short_code: e.target.value.toUpperCase() })}
          />
          <Input
            label="Contact no."
            required
            type="tel"
            value={editFormData.phone}
            onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
          />
          <Select
            label="Designation"
            value={editFormData.designation}
            onChange={(e) => setEditFormData({ ...editFormData, designation: e.target.value as TeacherDesignation })}
          >
            {DESIGNATION_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </Select>
        </form>
      </Modal>

      <FileUploadModal
        show={showUpload}
        onClose={() => setShowUpload(false)}
        onImportComplete={loadTeachers}
        config={teacherUploadConfig}
      />
    </div>
  );
}

/** Teacher photo shown on the faculty card and on the TV Faculty Info panel. Saved with the form. */
function PhotoField({ name, value, onChange, onError }: {
  name: string;
  value: string;
  onChange: (url: string) => void;
  onError: (message: string | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    onError(null);
    try {
      onChange(await uploadTeacherPhoto(file));
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Photo upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} src={value || null} size="lg" className="!h-20 !w-20 text-xl" />
      <div className="min-w-0 space-y-2">
        <p className="text-[13px] font-medium text-ink">Photo</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={ImageUp} loading={uploading} onClick={() => inputRef.current?.click()}>
            {value ? 'Change photo' : 'Add photo'}
          </Button>
          {value && (
            <Button variant="ghost" size="sm" icon={Trash2} onClick={() => onChange('')} disabled={uploading}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-ink-subtle">JPG, PNG or WebP up to 5 MB. Shown on the TV Faculty Info panel.</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => void upload(event.target.files?.[0])}
        />
      </div>
    </div>
  );
}
