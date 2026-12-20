"use client";

import { Avatar, Badge, type BadgeTone } from '@/components/ui/Display';
import { Checkbox } from '@/components/ui/Selection';
import { TeacherDesignation, TeacherWithAuth } from '@/lib/supabase';
import { cn } from '@/lib/cn';
import { AnimatePresence, motion } from 'framer-motion';
import { Camera, Crown, EllipsisVertical, IdCard, ImageMinus, Loader2, Pencil, Phone, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface FacultyCardProps {
  teacher: TeacherWithAuth;
  onUpdate: (teacher: TeacherWithAuth) => void;
  onDelete: (teacher: TeacherWithAuth) => void;
  onToggleHead: (teacher: TeacherWithAuth) => void;
  /** A file adds or replaces the photo; null removes it. */
  onPhoto: (teacher: TeacherWithAuth, file: File | null) => Promise<void>;
  marked: boolean;
  onMark: (teacher: TeacherWithAuth, marked: boolean) => void;
}

export const DESIGNATION_OPTIONS: Array<{ value: TeacherDesignation; label: string }> = [
  { value: 'PROFESSOR', label: 'Professor' },
  { value: 'ASSOCIATE_PROFESSOR', label: 'Associate Professor' },
  { value: 'ASSISTANT_PROFESSOR', label: 'Assistant Professor' },
  { value: 'LECTURER', label: 'Lecturer' },
];

const DESIGNATION_TONE: Record<string, BadgeTone> = {
  PROFESSOR: 'brand',
  ASSOCIATE_PROFESSOR: 'info',
  ASSISTANT_PROFESSOR: 'accent',
  LECTURER: 'neutral',
};

export const designationLabel = (designation: TeacherDesignation) =>
  DESIGNATION_OPTIONS.find((d) => d.value === designation)?.label ?? designation;

const MENU_WIDTH = 208;

export default function FacultyCard({ teacher, onUpdate, onDelete, onToggleHead, onPhoto, marked, onMark }: FacultyCardProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const changePhoto = async (file: File | null) => {
    setPhotoBusy(true);
    try { await onPhoto(teacher, file); } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const isHead = teacher.is_head || teacher.profile?.role === 'HEAD';

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Close on outside click, scroll or Escape; focus the first item when opened.
  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !buttonRef.current?.contains(e.target as Node)) closeMenu();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMenu();
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', closeMenu, true);
    menuRef.current?.querySelector('button')?.focus();
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, [menuOpen, closeMenu]);

  const toggleMenu = () => {
    if (!menuOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setMenuPos({ top: rect.bottom + 6, left: Math.max(8, rect.right - MENU_WIDTH) });
    }
    setMenuOpen((prev) => !prev);
  };

  const run = (action: (t: TeacherWithAuth) => void) => () => {
    closeMenu();
    action(teacher);
  };

  const items = [
    { label: 'Edit profile', icon: Pencil, onClick: run(onUpdate) },
    { label: teacher.photo_url ? 'Change photo' : 'Add photo', icon: Camera, onClick: () => { closeMenu(); fileRef.current?.click(); } },
    ...(teacher.photo_url ? [{ label: 'Remove photo', icon: ImageMinus, onClick: () => { closeMenu(); void changePhoto(null); } }] : []),
    { label: isHead ? 'Remove as head' : 'Make department head', icon: Crown, onClick: run(onToggleHead) },
    { label: 'Delete', icon: Trash2, onClick: run(onDelete), danger: true },
  ];

  return (
    <article
      className={cn(
        'flex h-full flex-col rounded-xl border bg-surface p-5 shadow-card transition-colors duration-quick',
        teacher.is_on_leave ? 'border-dashed border-line-strong' : 'border-line hover:border-line-strong',
        marked && 'border-brand ring-1 ring-brand',
      )}
    >
      <div className="flex items-start gap-3.5">
        <Checkbox
          checked={marked}
          onChange={(on) => onMark(teacher, on)}
          label={`Mark ${teacher.full_name}`}
          className="mt-1"
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={photoBusy}
          aria-label={`${teacher.photo_url ? 'Change' : 'Add'} photo of ${teacher.full_name}`}
          title={teacher.photo_url ? 'Change photo' : 'Add photo'}
          className="group relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          <Avatar name={teacher.full_name} src={teacher.photo_url} size="lg" className={teacher.is_on_leave ? 'bg-surface-sunken text-ink-subtle' : undefined} />
          <span
            aria-hidden
            className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-surface bg-brand text-brand-fg transition-transform duration-quick group-hover:scale-110"
          >
            {photoBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => { const file = event.target.files?.[0]; if (file) void changePhoto(file); }}
        />
        <div className="min-w-0 flex-1">
          <h3 className={cn('truncate text-[15px] font-semibold', teacher.is_on_leave ? 'text-ink-muted' : 'text-ink')}>
            {teacher.full_name}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone={DESIGNATION_TONE[teacher.designation] ?? 'neutral'}>{designationLabel(teacher.designation)}</Badge>
            {isHead && <Badge tone="accent" icon={Crown}>Head</Badge>}
            {teacher.is_on_leave && <Badge tone="warning">On leave</Badge>}
            {!teacher.profile?.is_active && <Badge tone="danger">Inactive</Badge>}
          </div>
        </div>
        <button
          ref={buttonRef}
          type="button"
          onClick={toggleMenu}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`Actions for ${teacher.full_name}`}
          className="-mr-1.5 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-subtle transition-colors duration-quick hover:bg-surface-sunken hover:text-ink"
        >
          <EllipsisVertical className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <dl className="mt-4 space-y-2 border-t border-line pt-4 text-[13px] text-ink-muted">
        {teacher.phone && (
          <div className="flex items-center gap-2.5">
            <Phone className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden />
            <dt className="sr-only">Phone</dt>
            <dd className="tabular-nums">{teacher.phone}</dd>
          </div>
        )}
        <div className="flex items-center gap-2.5">
          <IdCard className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden />
          <dt className="sr-only">Teacher ID</dt>
          <dd className="font-mono text-xs">{teacher.teacher_uid}</dd>
        </div>
      </dl>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label={`Actions for ${teacher.full_name}`}
                initial={{ opacity: 0, scale: 0.97, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
                transition={{ duration: 0.15, ease: [0.2, 0, 0, 1] }}
                style={{ position: 'fixed', top: menuPos.top, left: menuPos.left, width: MENU_WIDTH }}
                className="z-50 origin-top-right overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-pop"
              >
                {items.map((item, i) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label}>
                      {item.danger && i > 0 && <div className="my-1 h-px bg-line" aria-hidden />}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={item.onClick}
                        className={cn(
                          'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors duration-quick',
                          'focus-visible:outline-none focus-visible:bg-surface-sunken',
                          item.danger ? 'text-danger hover:bg-danger-soft' : 'text-ink hover:bg-surface-sunken',
                        )}
                      >
                        <Icon className={cn('h-4 w-4', item.danger ? 'text-danger' : 'text-ink-subtle')} aria-hidden />
                        {item.label}
                      </button>
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </article>
  );
}
