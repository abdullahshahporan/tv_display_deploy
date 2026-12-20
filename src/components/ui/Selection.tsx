"use client";

import { deleteEach } from '@/lib/bulkDelete';
import { cn } from '@/lib/cn';
import { Trash2, X } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from './Button';
import { useConfirm, useToast } from './Feedback';

// ── Checkbox ────────────────────────────────────────────

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name; also shown as a tooltip. */
  label: string;
  /** Shown visibly next to the box when set. */
  text?: React.ReactNode;
  indeterminate?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Checkbox({ checked, onChange, label, text, indeterminate = false, disabled, className }: CheckboxProps) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  const box = (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={text ? undefined : label}
      title={label}
      onChange={(event) => onChange(event.target.checked)}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        'h-4 w-4 shrink-0 cursor-pointer rounded border-line-strong accent-brand',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
        'disabled:cursor-not-allowed disabled:opacity-50',
        !text && className,
      )}
    />
  );
  if (!text) return box;
  return (
    <label className={cn('inline-flex cursor-pointer select-none items-center gap-2 text-sm text-ink-muted', className)}>
      {box}
      {text}
    </label>
  );
}

// ── Selection state ─────────────────────────────────────

/**
 * Marks for the rows currently on screen. Marks on rows that are filtered out
 * or gone are ignored, so a delete never reaches a row the user cannot see.
 */
export function useSelection(visibleIds: string[]) {
  const [marked, setMarked] = useState<Set<string>>(() => new Set());
  const ids = useMemo(() => visibleIds.filter((id) => marked.has(id)), [visibleIds, marked]);
  const isMarked = useCallback((id: string) => marked.has(id), [marked]);
  const toggle = useCallback((id: string, on: boolean) => {
    setMarked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const toggleAll = useCallback((on: boolean) => setMarked(on ? new Set(visibleIds) : new Set()), [visibleIds]);
  const clear = useCallback(() => setMarked(new Set()), []);
  return {
    ids,
    count: ids.length,
    isMarked,
    toggle,
    toggleAll,
    clear,
    allMarked: visibleIds.length > 0 && ids.length === visibleIds.length,
    someMarked: ids.length > 0 && ids.length < visibleIds.length,
  };
}

// ── Bar shown while rows are marked ─────────────────────

interface SelectionBarProps {
  count: number;
  /** Singular and plural, e.g. ['teacher', 'teachers']. */
  noun: [string, string];
  onClear: () => void;
  onDelete: () => void;
  busy?: boolean;
}

export function SelectionBar({ count, noun, onClear, onDelete, busy }: SelectionBarProps) {
  if (count === 0) return null;
  return (
    <div
      role="region"
      aria-label="Marked items"
      className="sticky top-2 z-20 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2.5 shadow-pop"
    >
      <p className="text-sm font-medium text-ink">
        {count} {count === 1 ? noun[0] : noun[1]} marked
      </p>
      <Button variant="ghost" size="sm" icon={X} onClick={onClear} disabled={busy}>Clear marks</Button>
      <Button variant="danger" size="sm" icon={Trash2} loading={busy} onClick={onDelete} className="ml-auto">
        Delete marked
      </Button>
    </div>
  );
}

// ── Confirm, delete one by one, report ──────────────────

interface BulkDeleteOptions<T> {
  noun: [string, string];
  message: React.ReactNode;
  remove: (item: T) => Promise<string | null>;
  describe: (item: T) => string;
  onDone: () => void | Promise<void>;
}

export function useBulkDelete() {
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const run = useCallback(async <T,>(items: T[], options: BulkDeleteOptions<T>) => {
    if (items.length === 0) return;
    const name = items.length === 1 ? options.noun[0] : options.noun[1];
    const ok = await confirm({
      title: `Delete ${items.length} ${name}?`,
      message: options.message,
      confirmLabel: `Delete ${items.length} ${name}`,
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const { deleted, failures } = await deleteEach(items, options.remove, options.describe);
      if (failures.length === 0) {
        toast('success', `${deleted} ${deleted === 1 ? options.noun[0] : options.noun[1]} deleted`);
      } else {
        const more = failures.length > 3 ? ` (and ${failures.length - 3} more)` : '';
        toast('danger', `${deleted} deleted, ${failures.length} not deleted`, failures.slice(0, 3).join('; ') + more);
      }
      await options.onDone();
    } finally {
      setBusy(false);
    }
  }, [confirm, toast]);

  return { busy, run };
}
