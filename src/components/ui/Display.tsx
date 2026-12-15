"use client";

import { cn } from '@/lib/cn';
import React, { useRef } from 'react';

// ── Card ────────────────────────────────────────────────

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
}

export function Card({ padded = true, className, ...props }: CardProps) {
  return (
    <div
      className={cn('rounded-xl border border-line bg-surface shadow-card', padded && 'p-5', className)}
      {...props}
    />
  );
}

// ── PageHeader ──────────────────────────────────────────

interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ElementType;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, description, icon: Icon, actions, className }: PageHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-4', className)}>
      <div className="flex min-w-0 items-start gap-3.5">
        {Icon && (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-strong">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em] text-ink [overflow-wrap:break-word]">
            {title}
          </h1>
          {description && <p className="mt-1 max-w-2xl text-sm text-ink-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ── StatCard ────────────────────────────────────────────

type StatTone = 'brand' | 'info' | 'accent' | 'danger' | 'neutral';

const STAT_TONES: Record<StatTone, string> = {
  brand: 'bg-brand-soft text-brand-strong',
  info: 'bg-info-soft text-info',
  accent: 'bg-accent-soft text-accent',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-surface-sunken text-ink-muted',
};

interface StatCardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  icon?: React.ElementType;
  tone?: StatTone;
  hint?: React.ReactNode;
  className?: string;
}

export function StatCard({ label, value, icon: Icon, tone = 'brand', hint, className }: StatCardProps) {
  return (
    <Card className={cn('flex items-center gap-4', className)}>
      {Icon && (
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', STAT_TONES[tone])}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-[13px] text-ink-muted">{label}</p>
        <p className="mt-0.5 text-2xl font-semibold tabular-nums leading-none text-ink">{value}</p>
        {hint && <p className="mt-1 truncate text-xs text-ink-subtle">{hint}</p>}
      </div>
    </Card>
  );
}

// ── Badge ───────────────────────────────────────────────

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-surface-sunken text-ink-muted',
  brand: 'bg-brand-soft text-brand-strong',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  accent: 'bg-accent-soft text-accent',
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  icon?: React.ElementType;
}

export function Badge({ tone = 'neutral', icon: Icon, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium',
        BADGE_TONES[tone],
        className,
      )}
      {...props}
    >
      {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden />}
      <span className="truncate">{children}</span>
    </span>
  );
}

// ── Avatar ──────────────────────────────────────────────

export function initialsOf(name?: string | null): string {
  const parts = (name ?? '')
    .replace(/^(dr|prof|mr|mrs|ms|engr)\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

interface AvatarProps {
  name?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  /** Photo URL; initials show when it is missing. */
  src?: string | null;
}

const AVATAR_SIZES = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-12 w-12 text-base' };

export function Avatar({ name, size = 'md', className, src }: AvatarProps) {
  if (src) {
    return <img src={src} alt="" aria-hidden className={cn('shrink-0 rounded-full object-cover', AVATAR_SIZES[size], className)} />;
  }
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-brand-soft font-semibold text-brand-strong',
        AVATAR_SIZES[size],
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

// ── Tabs ────────────────────────────────────────────────

export interface TabItem<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ElementType;
  count?: number;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** underline = page sections, segmented = compact filter switch */
  variant?: 'underline' | 'segmented';
  ariaLabel?: string;
  className?: string;
}

export function Tabs<T extends string>({ items, value, onChange, variant = 'underline', ariaLabel, className }: TabsProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
    onChange(items[next].value);
    refs.current[next]?.focus();
  };

  const segmented = variant === 'segmented';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        segmented
          ? 'inline-flex flex-wrap gap-1 rounded-lg border border-line bg-surface-muted p-1'
          : 'flex gap-1 overflow-x-auto border-b border-line',
        className,
      )}
    >
      {items.map((item, index) => {
        const active = item.value === value;
        const Icon = item.icon;
        return (
          <button
            key={item.value}
            ref={(el) => { refs.current[index] = el; }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={cn(
              'inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium transition-colors duration-quick ease-std',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50',
              segmented
                ? cn('h-8 rounded-md px-3', active ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink')
                : cn(
                    '-mb-px h-10 border-b-2 px-3',
                    active ? 'border-brand text-ink' : 'border-transparent text-ink-muted hover:border-line-strong hover:text-ink',
                  ),
            )}
          >
            {Icon && <Icon className={cn('h-4 w-4', active ? 'text-brand' : 'text-ink-subtle')} aria-hidden />}
            {item.label}
            {typeof item.count === 'number' && (
              <span
                className={cn(
                  'min-w-[1.25rem] rounded-full px-1.5 text-center text-[11px] font-semibold tabular-nums leading-5',
                  active ? 'bg-brand-soft text-brand-strong' : 'bg-surface-sunken text-ink-subtle',
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── TableCard: bordered scroll container for .ui-table ──

interface TableCardProps {
  children: React.ReactNode;
  /** Footer row such as "Showing 12 of 40". */
  footer?: React.ReactNode;
  className?: string;
  /** Busy state for screen readers while rows load. */
  busy?: boolean;
}

export function TableCard({ children, footer, className, busy }: TableCardProps) {
  return (
    <div className={cn('overflow-hidden rounded-xl border border-line bg-surface shadow-card', className)} aria-busy={busy || undefined}>
      <div className="overflow-x-auto">{children}</div>
      {footer && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-muted px-4 py-2.5 text-xs text-ink-muted">
          {footer}
        </div>
      )}
    </div>
  );
}

/** Placeholder rows that match the table's column count while data loads. */
export function TableSkeletonRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden>
          {Array.from({ length: columns }, (_, c) => (
            <td key={c}>
              <div className={cn('skeleton h-4', c === 0 ? 'w-24' : c === columns - 1 ? 'ml-auto w-14' : 'w-full max-w-[12rem]')} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
