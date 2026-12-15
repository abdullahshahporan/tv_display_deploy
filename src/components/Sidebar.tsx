"use client";

import { useAuth } from '@/contexts/AuthContext';
import { canAccessMenu } from '@/lib/adminPermissions';
import { cn } from '@/lib/cn';
import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { ADMIN_NAV, TEACHER_NAV, type NavItem } from './navigation';
import { initialsOf } from './ui/Display';

interface SidebarProps {
  activeItem: string;
  onMenuChange: (id: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const SIDEBAR_WIDTH = { expanded: 256, collapsed: 72 } as const;

const ROLE_LABEL: Record<string, string> = { admin: 'Administrator', head: 'Head of Department', teacher: 'Teacher' };

export default function Sidebar({ activeItem, onMenuChange, isCollapsed, onToggleCollapse }: SidebarProps) {
  const router = useRouter();
  const { user, logout } = useAuth();

  const items: NavItem[] =
    user?.role === 'teacher' ? TEACHER_NAV : ADMIN_NAV.filter((item) => canAccessMenu(user ?? null, item.id));

  // Keep the order of ADMIN_NAV while grouping consecutive items.
  const groups = items.reduce<Array<{ name: string; items: NavItem[] }>>((acc, item) => {
    const last = acc[acc.length - 1];
    if (last && last.name === item.group) last.items.push(item);
    else acc.push({ name: item.group, items: [item] });
    return acc;
  }, []);

  const handleLogout = () => {
    logout();
    router.push('/auth/signin');
  };

  return (
    <aside
      style={{ width: isCollapsed ? SIDEBAR_WIDTH.collapsed : SIDEBAR_WIDTH.expanded }}
      className="fixed inset-y-0 left-0 z-40 flex flex-col border-r border-sidebar-line bg-sidebar text-sidebar-ink"
      aria-label="Main navigation"
    >
      {/* Brand */}
      <div className={cn('flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-line', isCollapsed ? 'justify-center px-2' : 'px-4')}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white p-1 shadow-sm">
          <img src="/kuet-logo.png" alt="KUET" className="h-full w-full object-contain" />
        </span>
        {!isCollapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-semibold">KUET CSE</p>
            <p className="truncate text-xs text-sidebar-muted">Department Interface</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.name} className="mb-5 last:mb-0">
            {!isCollapsed ? (
              <p className="mb-1.5 px-3 text-xs font-medium text-sidebar-muted">{group.name}</p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-sidebar-line" aria-hidden />
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeItem === item.id;
                return (
                  <li key={item.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => onMenuChange(item.id)}
                      aria-current={active ? 'page' : undefined}
                      aria-label={isCollapsed ? item.label : undefined}
                      className={cn(
                        'relative flex h-10 w-full items-center gap-3 rounded-lg text-left text-sm font-medium',
                        'transition-colors duration-quick ease-std',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-indicator/70',
                        isCollapsed ? 'justify-center px-0' : 'px-3',
                        active
                          ? 'bg-sidebar-active text-white'
                          : 'text-sidebar-muted hover:bg-sidebar-active/60 hover:text-sidebar-ink',
                      )}
                    >
                      {active && (
                        <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-sidebar-indicator" aria-hidden />
                      )}
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                      {!isCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                    {isCollapsed && (
                      <span
                        role="tooltip"
                        className="pointer-events-none invisible absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2.5 py-1.5 text-xs font-medium text-surface opacity-0 shadow-pop transition-opacity duration-quick group-hover:visible group-hover:opacity-100"
                      >
                        {item.label}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Account + collapse */}
      <div className="shrink-0 border-t border-sidebar-line p-3">
        <div className={cn('flex items-center gap-3 rounded-lg', isCollapsed ? 'justify-center' : 'px-1 py-1')}>
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sidebar-active text-xs font-semibold text-white"
            title={isCollapsed ? user?.name : undefined}
            aria-hidden
          >
            {initialsOf(user?.name)}
          </span>
          {!isCollapsed && (
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-sm font-medium">{user?.name || 'User'}</p>
              <p className="truncate text-xs text-sidebar-muted">{ROLE_LABEL[user?.role ?? ''] ?? 'Guest'}</p>
            </div>
          )}
          {!isCollapsed && !user?.autoLogin && (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="flex h-8 w-8 items-center justify-center rounded-md text-sidebar-muted transition-colors duration-quick hover:bg-sidebar-active hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-indicator/70"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(
            'mt-2 flex h-9 w-full items-center gap-3 rounded-lg text-sm text-sidebar-muted transition-colors duration-quick',
            'hover:bg-sidebar-active/60 hover:text-sidebar-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-indicator/70',
            isCollapsed ? 'justify-center' : 'px-3',
          )}
        >
          {isCollapsed ? <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden /> : <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden />}
          {!isCollapsed && <span>Collapse</span>}
        </button>

        {isCollapsed && !user?.autoLogin && (
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
            className="mt-1 flex h-9 w-full items-center justify-center rounded-lg text-sidebar-muted transition-colors duration-quick hover:bg-sidebar-active/60 hover:text-white"
          >
            <LogOut className="h-[18px] w-[18px]" aria-hidden />
          </button>
        )}
      </div>
    </aside>
  );
}
