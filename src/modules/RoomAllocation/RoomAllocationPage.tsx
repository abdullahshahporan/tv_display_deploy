"use client";

import { Button, IconButton } from '@/components/ui/Button';
import { Badge, type BadgeTone, Card, PageHeader, StatCard } from '@/components/ui/Display';
import { Alert, EmptyState, Skeleton, useConfirm, useToast } from '@/components/ui/Feedback';
import { Input, SearchInput, Select } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { Checkbox, SelectionBar, useBulkDelete, useSelection } from '@/components/ui/Selection';
import { FileUploadModal, roomUploadConfig } from '@/components/upload';
import { cn } from '@/lib/cn';
import { DBRoom, DBRoomType } from '@/lib/supabase';
import { addRoom, deleteRoom, getAllRooms, updateRoom } from '@/services/roomService';
import { Building2, FlaskConical, Pencil, Plus, School, Trash2, Upload, Users } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

const ROOM_TYPES: Array<{ value: DBRoomType; label: string; plural: string; icon: React.ElementType; tone: BadgeTone }> = [
  { value: 'classroom', label: 'Classroom', plural: 'Classrooms', icon: School, tone: 'info' },
  { value: 'lab', label: 'Lab', plural: 'Labs', icon: FlaskConical, tone: 'brand' },
  { value: 'seminar', label: 'Seminar hall', plural: 'Seminar halls', icon: Users, tone: 'accent' },
  { value: 'research', label: 'Research lab', plural: 'Research labs', icon: FlaskConical, tone: 'neutral' },
];

const typeMeta = (type: DBRoomType | null) => ROOM_TYPES.find((t) => t.value === type);

const EMPTY_FORM = {
  room_number: '',
  building_name: '',
  floor_number: '',
};

export default function RoomAllocationPage() {
  const toast = useToast();
  const confirm = useConfirm();

  const [rooms, setRooms] = useState<DBRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingRoom, setEditingRoom] = useState<DBRoom | null>(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showUpload, setShowUpload] = useState(false);

  const loadRooms = useCallback(async () => {
    setLoading(true);
    try {
      setRooms(await getAllRooms({ strict: true }));
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load rooms');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const openForm = (room: DBRoom | null) => {
    setEditingRoom(room);
    setFormError(null);
    setFormData(
      room
        ? {
            room_number: room.room_number,
            building_name: room.building_name || '',
            floor_number: room.floor_number || '',
          }
        : EMPTY_FORM,
    );
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingRoom(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      // When editing, an emptied field is sent as null so the server clears it.
      const empty = editingRoom ? null : undefined;
      const roomInput = {
        room_number: formData.room_number.trim(),
        building_name: formData.building_name.trim() || empty,
        floor_number: formData.floor_number.trim() || empty,
      };
      const result = editingRoom ? await updateRoom(editingRoom.room_number, roomInput) : await addRoom(roomInput);
      if (result.success) {
        toast('success', editingRoom ? 'Room updated' : 'Room added', roomInput.room_number);
        closeForm();
        await loadRooms();
      } else {
        setFormError(result.error || 'The room could not be saved.');
      }
    } catch {
      setFormError('The server could not be reached.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (room: DBRoom) => {
    const ok = await confirm({
      title: `Delete room ${room.room_number}?`,
      message: 'Rooms used by routine slots or bookings cannot be deleted. This cannot be undone.',
      confirmLabel: 'Delete room',
      tone: 'danger',
    });
    if (!ok) return;
    const result = await deleteRoom(room.room_number);
    if (result.success) {
      toast('success', 'Room deleted', room.room_number);
      await loadRooms();
    } else {
      toast('danger', 'Could not delete room', result.error);
    }
  };

  const filteredRooms = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return rooms.filter((r) => {
      const matchesType = filterType === 'all' || r.room_type === filterType;
      const matchesSearch =
        !term ||
        r.room_number.toLowerCase().includes(term) ||
        (r.building_name ?? '').toLowerCase().includes(term) ||
        (r.floor_number ?? '').toLowerCase().includes(term);
      return matchesType && matchesSearch;
    });
  }, [rooms, filterType, searchQuery]);

  const stats = useMemo(() => ({
    total: rooms.length,
    classrooms: rooms.filter((r) => r.room_type === 'classroom').length,
    labs: rooms.filter((r) => r.room_type === 'lab').length,
  }), [rooms]);

  const hasFilters = filterType !== 'all' || searchQuery.trim() !== '';
  const visibleIds = useMemo(() => filteredRooms.map((r) => r.room_number), [filteredRooms]);
  const selection = useSelection(visibleIds);
  const bulkDelete = useBulkDelete();

  const handleDeleteMarked = () => bulkDelete.run(
    filteredRooms.filter((r) => selection.isMarked(r.room_number)),
    {
      noun: ['room', 'rooms'],
      message: 'Rooms used by routine slots or bookings are not deleted. This cannot be undone.',
      remove: async (r) => { const result = await deleteRoom(r.room_number); return result.success ? null : result.error || 'Delete failed'; },
      describe: (r) => r.room_number,
      onDone: async () => { selection.clear(); await loadRooms(); },
    },
  );
  const set = (key: keyof typeof EMPTY_FORM) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setFormData((prev) => ({ ...prev, [key]: e.target.value }));

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Building2}
        title="Room Info"
        description="Classrooms, labs and halls used by the class routine and the TV room schedule."
        actions={
          <>
            <Button variant="secondary" icon={Upload} onClick={() => setShowUpload(true)}>Upload CSV</Button>
            <Button icon={Plus} onClick={() => openForm(null)}>Add room</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Total rooms" value={stats.total} icon={Building2} tone="brand" />
        <StatCard label="Classrooms" value={stats.classrooms} icon={School} tone="info" />
        <StatCard label="Labs" value={stats.labs} icon={FlaskConical} tone="accent" />
      </div>

      {loadError && (
        <Alert tone="danger" title="Rooms could not be loaded" action={<Button size="sm" variant="secondary" onClick={loadRooms}>Retry</Button>}>
          {loadError}
        </Alert>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search room, block or floor" wrapperClassName="sm:max-w-sm" />
        <Select value={filterType} onChange={(e) => setFilterType(e.target.value)} aria-label="Filter by room type" wrapperClassName="sm:w-52">
          <option value="all">All room types</option>
          {ROOM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.plural}</option>)}
        </Select>
        {!loading && filteredRooms.length > 0 && (
          <Checkbox
            checked={selection.allMarked}
            indeterminate={selection.someMarked}
            onChange={selection.toggleAll}
            label="Mark all shown rooms"
            text="Mark all"
          />
        )}
        {!loading && <p className="text-sm text-ink-muted sm:ml-auto">{filteredRooms.length} of {rooms.length} rooms</p>}
      </div>

      <SelectionBar
        count={selection.count}
        noun={['room', 'rooms']}
        onClear={selection.clear}
        onDelete={handleDeleteMarked}
        busy={bulkDelete.busy}
      />

      {loading && rooms.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading rooms">
          {Array.from({ length: 6 }, (_, i) => (
            <Card key={i} aria-hidden>
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="w-1/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <div className="mt-5 space-y-2">
                <Skeleton className="h-3" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </Card>
          ))}
        </div>
      ) : filteredRooms.length === 0 ? (
        <Card padded={false}>
          <EmptyState
            icon={Building2}
            title={hasFilters ? 'No rooms match these filters' : 'No rooms yet'}
            description={hasFilters ? 'Try a different search or room type.' : 'Add the first room, or import a CSV file.'}
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={() => { setSearchQuery(''); setFilterType('all'); }}>Clear filters</Button>
              ) : (
                <Button icon={Plus} onClick={() => openForm(null)}>Add room</Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredRooms.map((room) => {
            const meta = typeMeta(room.room_type);
            const Icon = meta?.icon ?? Building2;
            const inactive = room.is_active === false;
            return (
              <article
                key={room.room_number}
                className={cn(
                  'flex flex-col rounded-xl border bg-surface shadow-card transition-colors duration-quick',
                  inactive ? 'border-dashed border-line-strong' : 'border-line hover:border-line-strong',
                  selection.isMarked(room.room_number) && 'border-brand ring-1 ring-brand',
                )}
              >
                <div className="flex items-start gap-3 p-5 pb-4">
                  <Checkbox
                    checked={selection.isMarked(room.room_number)}
                    onChange={(on) => selection.toggle(room.room_number, on)}
                    label={`Mark room ${room.room_number}`}
                    className="mt-3"
                  />
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-strong">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[15px] font-semibold text-ink">{room.room_number}</h3>
                    <p className="truncate text-[13px] text-ink-muted">{room.building_name || 'Building not set'}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone={meta?.tone ?? 'neutral'}>{meta?.label ?? 'Unknown type'}</Badge>
                    {inactive && <Badge tone="danger">Inactive</Badge>}
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-5 pb-4 text-sm">
                  <div>
                    <dt className="text-xs text-ink-muted">Floor</dt>
                    <dd className="mt-0.5 font-medium text-ink">{room.floor_number || '—'}</dd>
                  </div>
                </dl>

                <div className="mt-auto flex items-center justify-end gap-1 border-t border-line px-3 py-2">
                  <Button size="sm" variant="ghost" icon={Pencil} onClick={() => openForm(room)}>Edit</Button>
                  <IconButton label={`Delete room ${room.room_number}`} icon={Trash2} variant="danger-ghost" onClick={() => handleDelete(room)} />
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={showForm}
        onClose={closeForm}
        dismissible={!submitting}
        icon={Building2}
        size="lg"
        title={editingRoom ? `Edit room ${editingRoom.room_number}` : 'Add room'}
        description="Room number, block and floor."
        footer={
          <>
            <Button variant="secondary" onClick={closeForm} disabled={submitting}>Cancel</Button>
            <Button type="submit" form="room-form" loading={submitting}>{editingRoom ? 'Save changes' : 'Add room'}</Button>
          </>
        }
      >
        <form id="room-form" onSubmit={handleSubmit} className="space-y-6">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <fieldset className="space-y-4">
            <legend className="mb-3 text-sm font-semibold text-ink">Room details</legend>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Input label="Room number" required value={formData.room_number} onChange={set('room_number')} placeholder="CSE-104" />
              <Input label="Block" required value={formData.building_name} onChange={set('building_name')} placeholder="A" />
              <Input label="Floor" required value={formData.floor_number} onChange={set('floor_number')} placeholder="2nd" />
            </div>
          </fieldset>
        </form>
      </Modal>

      <FileUploadModal
        show={showUpload}
        onClose={() => setShowUpload(false)}
        onImportComplete={loadRooms}
        config={roomUploadConfig}
      />
    </div>
  );
}
