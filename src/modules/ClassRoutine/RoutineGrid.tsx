"use client";

import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Display';
import { Modal } from '@/components/ui/Modal';
import { Checkbox } from '@/components/ui/Selection';
import { cn } from '@/lib/cn';
import { Clock, Layers, MapPin, Trash2, Users } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { BREAK_AFTER_PERIOD, DAYS, PERIODS } from './constants';
import {
  formatClock,
  formatCombinedTeacherInitials,
  formatCombinedTeacherNames,
  getSlotColorLight,
  getRoutineCellSpan,
  isPeriodCovered,
  slotMatchesPeriod,
} from './helpers';
import { DisplaySlot } from './types';

interface RoutineGridProps {
  displaySlots: DisplaySlot[];
  onDeleteSlot: (slotIds: string[]) => void;
  /** In mark mode a click marks a class instead of opening its details. */
  markMode: boolean;
  isMarked: (id: string) => boolean;
  onMark: (ids: string[], marked: boolean) => void;
}

const HEAD_CELL = 'border-b border-r border-line bg-surface-muted';
const BODY_CELL = 'border-b border-r border-line';

export default function RoutineGrid({ displaySlots, onDeleteSlot, markMode, isMarked, onMark }: RoutineGridProps) {
  const [selectedSlots, setSelectedSlots] = useState<DisplaySlot[] | null>(null);
  const today = useMemo(() => new Date().getDay(), []);

  const getSlotsForCell = (dayValue: number, period: (typeof PERIODS)[0]): DisplaySlot[] =>
    displaySlots.filter((s) => s.day_of_week === dayValue && slotMatchesPeriod(s, period));

  const isCellCovered = (dayValue: number, periodIndex: number): boolean =>
    isPeriodCovered(displaySlots, dayValue, periodIndex);

  const breakCell = (key: string, head = false) => (
    <td key={key} aria-hidden className={cn(head ? HEAD_CELL : BODY_CELL, 'w-7 bg-surface-sunken/60 p-0')} />
  );

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-sm">
            <caption className="sr-only">Weekly class routine. Rows are days, columns are periods.</caption>
            <thead>
              <tr>
                <th scope="col" className={cn(HEAD_CELL, 'sticky left-0 z-20 w-28 px-3 py-2.5 text-left text-xs font-medium text-ink-muted')}>
                  Day
                </th>
                {PERIODS.map((p) => (
                  <React.Fragment key={`period-header-${p.id}`}>
                    <th scope="col" className={cn(HEAD_CELL, 'min-w-[104px] px-2 py-2 text-center')}>
                      <span className="block text-[13px] font-semibold text-ink">Period {p.id}</span>
                      <span className="block text-xs font-normal tabular-nums text-ink-muted">
                        {formatClock(p.start)}–{formatClock(p.end)}
                      </span>
                    </th>
                    {BREAK_AFTER_PERIOD.includes(p.id) && (
                      <th scope="col" className={cn(HEAD_CELL, 'w-7 bg-surface-sunken/60 p-0')}>
                        <span className="mx-auto block text-[11px] font-medium text-ink-subtle [writing-mode:vertical-rl] rotate-180">
                          Break
                        </span>
                      </th>
                    )}
                  </React.Fragment>
                ))}
              </tr>
            </thead>

            <tbody>
              {DAYS.map((day) => {
                const isToday = day.value === today;
                return (
                  <tr key={day.value}>
                    <th
                      scope="row"
                      className={cn(
                        BODY_CELL,
                        'sticky left-0 z-10 px-3 py-2 text-left align-middle',
                        isToday ? 'bg-brand-soft' : 'bg-surface-muted',
                      )}
                    >
                      <span className={cn('block text-sm font-semibold', isToday ? 'text-brand-strong' : 'text-ink')}>{day.label}</span>
                      {isToday && <span className="block text-xs font-medium text-brand-strong">Today</span>}
                    </th>

                    {PERIODS.map((period, periodIndex) => {
                      const hasBreak = BREAK_AFTER_PERIOD.includes(period.id);
                      if (isCellCovered(day.value, periodIndex)) {
                        return hasBreak ? breakCell(`covered-break-${day.value}-${period.id}`) : null;
                      }

                      const slots = getSlotsForCell(day.value, period);
                      const maxSpan = getRoutineCellSpan(displaySlots, day.value, periodIndex);
                      const markable = slots.filter((s) => !s.isImported).map((s) => s.id);
                      const cellMarked = markable.length > 0 && markable.every(isMarked);
                      // Mark mode: a click marks every class in the cell; the details window marks one.
                      const open = () => (markMode && markable.length ? onMark(markable, !cellMarked) : setSelectedSlots(slots));
                      const pressed = markMode && markable.length ? cellMarked : undefined;

                      return (
                        <React.Fragment key={`cell-${day.value}-${period.id}`}>
                          <td colSpan={maxSpan} className={cn(BODY_CELL, 'h-[84px] p-1.5 align-middle', isToday && 'bg-brand-soft/30')}>
                            {slots.length === 1 ? (
                              <SlotCard slot={slots[0]} onOpen={open} pressed={pressed} />
                            ) : slots.length > 1 ? (
                              <button
                                type="button"
                                onClick={open}
                                aria-pressed={pressed}
                                className={cn(
                                  'flex h-full w-full flex-col items-center justify-center gap-1 rounded-lg border border-warning/30 bg-warning-soft px-2.5 py-2 text-center transition-colors duration-quick hover:border-warning/60',
                                  pressed && 'border-brand ring-2 ring-brand',
                                )}
                              >
                                <span className="flex items-center gap-1 text-xs font-medium text-ink-muted">
                                  <Layers className="h-3.5 w-3.5" aria-hidden /> {slots.length} classes at once
                                </span>
                                {slots.map((slot) => (
                                  <span key={slot.id} className="block w-full border-t border-warning/20 pt-1 text-xs text-ink">
                                    <span className="font-semibold">{slot.course_code}{slot.class_label ? ` (${slot.class_label})` : ''}</span>
                                    <span className="block text-ink-muted">
                                      {slot.slot_kind === 'supervisor' ? 'Meet your supervisor' : formatCombinedTeacherInitials(slot.teachers)}
                                      {slot.room_number ? ` · ${slot.room_number}` : ''}
                                    </span>
                                  </span>
                                ))}
                              </button>
                            ) : null}
                          </td>
                          {hasBreak && breakCell(`break-${day.value}-${period.id}`)}
                        </React.Fragment>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={selectedSlots !== null}
        onClose={() => setSelectedSlots(null)}
        icon={Clock}
        title={selectedSlots && selectedSlots.length > 1 ? `${selectedSlots.length} classes in this period` : 'Class details'}
        description={
          selectedSlots?.[0]
            ? `${DAYS.find((d) => d.value === selectedSlots[0].day_of_week)?.label ?? ''}, ${formatClock(selectedSlots[0].start_time)}–${formatClock(selectedSlots[0].end_time)}`
            : undefined
        }
      >
        <ul className="space-y-3">
          {selectedSlots?.map((slot) => (
            <li key={slot.id} className={cn('rounded-lg border p-4', getSlotColorLight(slot.course_type))}>
              <div className="flex items-start justify-between gap-3">
                {!slot.isImported && (
                  <Checkbox
                    checked={isMarked(slot.id)}
                    onChange={(on) => onMark([slot.id], on)}
                    label={`Mark ${slot.course_code}${slot.class_label ? ` (${slot.class_label})` : ''}`}
                    className="mt-1"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-ink">{slot.course_code}{slot.class_label ? ` (${slot.class_label})` : ''}</p>
                  <p className="text-sm text-ink-muted">{slot.course_title}</p>
                </div>
                <div className="flex shrink-0 flex-wrap justify-end gap-1">
                  {slot.course_type && <Badge>{slot.course_type}</Badge>}
                  {slot.isCombined && <Badge tone="accent">Combined</Badge>}
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                {slot.slot_kind === 'supervisor' ? (
                  <p className="sm:col-span-2 text-ink">Meet with your personal supervisor.</p>
                ) : <div className="flex items-start gap-2 sm:col-span-2">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-ink-subtle" aria-hidden />
                  <dt className="sr-only">Teachers</dt>
                  <dd className="text-ink">{formatCombinedTeacherNames(slot.teachers)}</dd>
                </div>}
                {slot.room_number && <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden />
                  <dt className="sr-only">Room</dt>
                  <dd className="text-ink">Room {slot.room_number || '—'}</dd>
                </div>}
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden />
                  <dt className="sr-only">Time</dt>
                  <dd className="tabular-nums text-ink">{formatClock(slot.start_time)}–{formatClock(slot.end_time)}, section {slot.section || '—'}</dd>
                </div>
              </dl>
              {!slot.isImported && (
                <div className="mt-3 flex justify-end border-t border-black/5 pt-3 dark:border-white/10">
                  <Button
                    size="sm"
                    variant="danger-ghost"
                    icon={Trash2}
                    onClick={() => {
                      setSelectedSlots(null);
                      onDeleteSlot(slot.slotIds);
                    }}
                  >
                    Remove from routine
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}

function SlotCard({ slot, onOpen, pressed }: { slot: DisplaySlot; onOpen: () => void; pressed?: boolean }) {
  const teacherText = slot.slot_kind === 'supervisor' ? 'Meet your supervisor' : slot.isImported && slot.teachers.length === 1 && slot.teachers[0]?.full_name
    ? slot.teachers[0].full_name : formatCombinedTeacherInitials(slot.teachers);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-pressed={pressed}
      title={`${slot.course_code}${slot.class_label ? ` (${slot.class_label})` : ''} — ${slot.course_title}\n${slot.slot_kind === 'supervisor' ? 'Meet your supervisor' : formatCombinedTeacherNames(slot.teachers)}${slot.room_number ? `\nRoom ${slot.room_number}` : ''}`}
      className={cn(
        'flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-lg border px-2.5 py-2 text-center',
        'transition-[border-color,box-shadow] duration-quick ease-std hover:shadow-card hover:border-line-strong',
        getSlotColorLight(slot.course_type),
        slot.isImported && 'ring-1 ring-warning/50',
        pressed && 'border-brand ring-2 ring-brand',
      )}
    >
      <span className="text-[13px] font-semibold leading-tight text-ink">{slot.course_code}{slot.class_label ? ` (${slot.class_label})` : ''}</span>
      <span className="max-w-full truncate text-xs text-ink-muted">{teacherText}</span>
      {slot.room_number && <span className="flex items-center justify-center gap-1 text-xs text-ink-muted">
        <MapPin className="h-3 w-3" aria-hidden />
        {slot.room_number}
        {slot.isCombined && <span className="ml-1 font-medium text-accent">Combined</span>}
      </span>}
    </button>
  );
}
