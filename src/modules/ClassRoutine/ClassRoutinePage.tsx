"use client";

import { Button, IconButton } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Display';
import { Alert, EmptyState, Skeleton, useConfirm, useToast } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { Checkbox, SelectionBar, useBulkDelete, useSelection } from '@/components/ui/Selection';
import { FileUploadModal, createRoutineUploadConfig } from '@/components/upload';
import { DBRoutineSlotWithDetails, isSupabaseConfigured } from '@/lib/supabase';
import { addRoutineSlot, deleteRoutineSlot, getRoutineSlots } from '@/services/routineService';
import { getAllTeachers } from '@/services/teacherService';
import type { TeacherWithAuth } from '@/types/database';
import { CalendarClock, Check, ListChecks, Plus, Printer, Trash2, Upload } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AddRoutineSlot, { AddSlotPayload } from './AddRoutineSlot';
import ClassRoutinePrintView, { RoutineCoordinator, RoutinePrintInfo } from './ClassRoutinePrintView';
import { TERMS } from './constants';
import { groupSlotsForDisplay } from './helpers';
import RoutineFilters from './RoutineFilters';
import RoutineGrid from './RoutineGrid';
import RoutineStats from './RoutineStats';

export default function ClassRoutinePage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [selectedTerm, setSelectedTerm] = useState('3-2');
  const [selectedSession, setSelectedSession] = useState(() => {
    const year = new Date().getFullYear();
    return `${year - 1}-${year}`;
  });
  const [selectedSection, setSelectedSection] = useState('A');
  const [rawSlots, setRawSlots] = useState<DBRoutineSlotWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [teachers, setTeachers] = useState<TeacherWithAuth[]>([]);
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [printInfo, setPrintInfo] = useState<RoutinePrintInfo>({ revision: '', classStartingDate: '', roomNote: '', coordinators: [] });
  const requestId = useRef(0);

  const displaySlots = useMemo(() => groupSlotsForDisplay(rawSlots), [rawSlots]);
  const termLabel = TERMS.find((t) => t.value === selectedTerm)?.label ?? selectedTerm;
  const markableIds = useMemo(() => displaySlots.filter((s) => !s.isImported).map((s) => s.id), [displaySlots]);
  const selection = useSelection(markableIds);
  const bulkDelete = useBulkDelete();
  const [markMode, setMarkMode] = useState(false);
  const markSlots = (ids: string[], on: boolean) => ids.forEach((id) => selection.toggle(id, on));

  const handleDeleteMarked = () => bulkDelete.run(
    displaySlots.filter((s) => selection.isMarked(s.id)),
    {
      noun: ['class', 'classes'],
      message: 'The marked classes are removed from this routine and the TV schedule. Combined classes lose every teacher’s entry.',
      remove: async (slot) => {
        for (const id of slot.slotIds) {
          const result = await deleteRoutineSlot(id);
          if (!result.success) return result.error || 'Failed to remove the slot';
        }
        return null;
      },
      describe: (slot) => `${slot.course_code}${slot.class_label ? ` (${slot.class_label})` : ''}`,
      // Reload even after a partial failure so the grid matches the database.
      onDone: async () => { selection.clear(); await loadRoutine(); },
    },
  );

  const loadRoutine = useCallback(async () => {
    // Ignore responses that arrive after the officer already picked another term/section.
    const id = ++requestId.current;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getRoutineSlots(selectedTerm, selectedSession, selectedSection, undefined, { strict: true });
      if (id === requestId.current) setRawSlots(data);
    } catch (err) {
      if (id === requestId.current) {
        setRawSlots([]);
        setLoadError(err instanceof Error ? err.message : 'Failed to load the routine');
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [selectedTerm, selectedSession, selectedSection]);

  useEffect(() => {
    loadRoutine();
  }, [loadRoutine]);

  useEffect(() => {
    if (!showPrintModal || teachers.length > 0) return;
    setTeachersLoading(true);
    getAllTeachers()
      .then(setTeachers)
      .catch(() => setTeachers([]))
      .finally(() => setTeachersLoading(false));
  }, [showPrintModal, teachers.length]);

  const handleAddSlot = async (data: AddSlotPayload) => {
    const result = await addRoutineSlot(data);
    if (!result.success) throw new Error(result.error || 'The slot could not be added.');
  };

  const handleSlotsSaved = async (count: number) => {
    setShowAddModal(false);
    toast('success', count > 1 ? `${count} routine slots added` : 'Routine slot added');
    await loadRoutine();
  };

  const handleDeleteSlot = async (slotIds: string[]) => {
    const ok = await confirm({
      title: 'Remove this class from the routine?',
      message: slotIds.length > 1
        ? 'This is a combined class. Both teachers’ entries will be removed.'
        : 'The slot is removed from the routine and the TV schedule.',
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    let failed: string | null = null;
    for (const id of slotIds) {
      const result = await deleteRoutineSlot(id);
      if (!result.success) {
        failed = result.error || 'Failed to remove the slot';
        break;
      }
    }
    // Reload even after a partial failure so the grid matches the database.
    await loadRoutine();
    if (failed) toast('danger', 'Could not remove the slot', failed);
    else toast('success', 'Slot removed');
  };

  const handlePrintRoutine = (info: RoutinePrintInfo) => {
    setPrintInfo(info);
    setShowPrintModal(false);
    window.setTimeout(() => {
      const cleanupPrintClass = () => {
        document.body.classList.remove('printing-routine');
        window.removeEventListener('afterprint', cleanupPrintClass);
      };
      document.body.classList.add('printing-routine');
      window.addEventListener('afterprint', cleanupPrintClass);
      window.print();
    }, 250);
  };

  if (!isSupabaseConfigured()) {
    return <Alert tone="warning" title="Database not configured">The routine service is not available on this installation.</Alert>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={CalendarClock}
        title="Class Routine"
        description="Weekly schedule for each term and section. Changes appear on the TV room schedule within a minute."
        actions={
          <>
            <Button
              variant="secondary"
              icon={Printer}
              onClick={() => setShowPrintModal(true)}
              disabled={loading || displaySlots.length === 0}
            >
              Print
            </Button>
            <Button variant="secondary" icon={Upload} onClick={() => setShowUpload(true)}>Upload CSV</Button>
            <Button icon={Plus} onClick={() => setShowAddModal(true)}>Add slot</Button>
          </>
        }
      />

      <Card className="flex flex-wrap items-end justify-between gap-4">
        <RoutineFilters
          selectedTerm={selectedTerm}
          selectedSession={selectedSession}
          selectedSection={selectedSection}
          onTermChange={setSelectedTerm}
          onSessionChange={setSelectedSession}
          onSectionChange={setSelectedSection}
        />
        <div className="text-right">
          <p className="text-[15px] font-semibold text-ink">{termLabel}</p>
          <p className="text-sm text-ink-muted">Session {selectedSession}, section {selectedSection}</p>
        </div>
      </Card>

      {loadError && (
        <Alert tone="danger" title="The routine could not be loaded" action={<Button size="sm" variant="secondary" onClick={loadRoutine}>Retry</Button>}>
          {loadError}
        </Alert>
      )}

      {loading ? (
        <div className="space-y-2 rounded-xl border border-line bg-surface p-4 shadow-card" aria-busy="true" aria-label="Loading routine">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12" />)}
        </div>
      ) : displaySlots.length === 0 && !loadError ? (
        <Card padded={false}>
          <EmptyState
            icon={CalendarClock}
            title="No classes in this routine yet"
            description={`Nothing is scheduled for ${termLabel}, section ${selectedSection}.`}
            action={<Button icon={Plus} onClick={() => setShowAddModal(true)}>Add the first slot</Button>}
          />
        </Card>
      ) : displaySlots.length > 0 ? (
        <>
          <div className="flex flex-wrap items-center gap-4">
            <Button
              variant={markMode ? 'primary' : 'secondary'}
              size="sm"
              icon={markMode ? Check : ListChecks}
              aria-pressed={markMode}
              onClick={() => { if (markMode) selection.clear(); setMarkMode(!markMode); }}
            >
              {markMode ? 'Done marking' : 'Mark classes'}
            </Button>
            {markMode && (
              <>
                <Checkbox
                  checked={selection.allMarked}
                  indeterminate={selection.someMarked}
                  onChange={selection.toggleAll}
                  label={`Mark every class in ${termLabel}, section ${selectedSection}`}
                  text="Mark all classes in this routine"
                />
                <p className="text-sm text-ink-muted">Click a class to mark it.</p>
              </>
            )}
          </div>
          <SelectionBar
            count={selection.count}
            noun={['class', 'classes']}
            onClear={selection.clear}
            onDelete={handleDeleteMarked}
            busy={bulkDelete.busy}
          />
          <RoutineGrid displaySlots={displaySlots} onDeleteSlot={handleDeleteSlot} markMode={markMode} isMarked={selection.isMarked} onMark={markSlots} />
          <RoutineStats displaySlots={displaySlots} />
        </>
      ) : null}

      <AddRoutineSlot
        show={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSave={handleAddSlot}
        onSaved={handleSlotsSaved}
        term={selectedTerm}
        session={selectedSession}
        section={selectedSection}
      />

      <FileUploadModal
        show={showUpload}
        onClose={() => setShowUpload(false)}
        onImportComplete={() => { void loadRoutine(); }}
        config={createRoutineUploadConfig(selectedTerm, selectedSession, selectedSection)}
      />

      <PrintRoutineModal
        show={showPrintModal}
        initialInfo={printInfo}
        teachers={teachers}
        teachersLoading={teachersLoading}
        onClose={() => setShowPrintModal(false)}
        onPrint={handlePrintRoutine}
      />

      <ClassRoutinePrintView
        displaySlots={displaySlots}
        selectedTerm={selectedTerm}
        selectedSession={selectedSession}
        selectedSection={selectedSection}
        printInfo={printInfo}
      />
    </div>
  );
}

function PrintRoutineModal({
  show,
  initialInfo,
  teachers,
  teachersLoading,
  onClose,
  onPrint,
}: {
  show: boolean;
  initialInfo: RoutinePrintInfo;
  teachers: TeacherWithAuth[];
  teachersLoading: boolean;
  onClose: () => void;
  onPrint: (info: RoutinePrintInfo) => void;
}) {
  const [form, setForm] = useState<RoutinePrintInfo>(initialInfo);
  const [selectedTeacherId, setSelectedTeacherId] = useState('');

  useEffect(() => {
    if (show) {
      setForm(initialInfo);
      setSelectedTeacherId('');
    }
  }, [show, initialInfo]);

  const updateField = (field: keyof RoutinePrintInfo) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const formatDesignation = (designation: string) =>
    designation.split('_').map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(' ');

  const addCoordinator = () => {
    const teacher = teachers.find((item) => item.user_id === selectedTeacherId);
    if (!teacher) return;
    const coordinator: RoutineCoordinator = {
      user_id: teacher.user_id,
      full_name: teacher.full_name,
      designation: formatDesignation(teacher.designation),
    };
    setForm((current) => ({
      ...current,
      coordinators: current.coordinators.some((item) => item.user_id === coordinator.user_id)
        ? current.coordinators
        : [...current.coordinators, coordinator],
    }));
    setSelectedTeacherId('');
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onPrint({
      revision: form.revision.trim(),
      classStartingDate: form.classStartingDate.trim(),
      roomNote: form.roomNote.trim(),
      coordinators: form.coordinators,
    });
  };

  return (
    <Modal
      open={show}
      onClose={onClose}
      icon={Printer}
      title="Print class routine"
      description="Header details printed on the A4 landscape sheet."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="print-routine-form" icon={Printer}>Print routine</Button>
        </>
      }
    >
      <form id="print-routine-form" onSubmit={submit} className="space-y-4">
        <Input label="Revision" value={form.revision} onChange={updateField('revision')} placeholder="2nd Revision, 09/12/2025" />
        <Input label="Class starting date" value={form.classStartingDate} onChange={updateField('classStartingDate')} placeholder="09-12-2025" />
        <Input label="Room note" hint="Leave empty to list the rooms used in this routine automatically." value={form.roomNote} onChange={updateField('roomNote')} placeholder="Theory: CSE 501, Lab: CSE 305 (4218)" />

        <div>
          <div className="flex items-end gap-2">
            <Select
              label="Course coordinators"
              value={selectedTeacherId}
              onChange={(event) => setSelectedTeacherId(event.target.value)}
              disabled={teachersLoading}
              wrapperClassName="min-w-0 flex-1"
            >
              <option value="">
                {teachersLoading ? 'Loading teachers…' : teachers.length === 0 ? 'No teachers found' : 'Select a coordinator'}
              </option>
              {teachers.map((teacher) => (
                <option key={teacher.user_id} value={teacher.user_id}>
                  {teacher.full_name} — {formatDesignation(teacher.designation)}
                </option>
              ))}
            </Select>
            <Button variant="secondary" onClick={addCoordinator} disabled={!selectedTeacherId}>Add</Button>
          </div>

          {form.coordinators.length > 0 && (
            <ul className="mt-3 space-y-2">
              {form.coordinators.map((coordinator) => (
                <li key={coordinator.user_id} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-muted px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{coordinator.full_name}</p>
                    <p className="text-xs text-ink-muted">{coordinator.designation}</p>
                  </div>
                  <IconButton
                    label={`Remove ${coordinator.full_name}`}
                    icon={Trash2}
                    variant="danger-ghost"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        coordinators: current.coordinators.filter((c) => c.user_id !== coordinator.user_id),
                      }))
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </form>
    </Modal>
  );
}
