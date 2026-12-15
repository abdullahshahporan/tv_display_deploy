import { BookOpen, BookUser, Building2, CalendarClock, MonitorPlay, Users } from 'lucide-react';
import type React from 'react';

// Single source for sidebar labels, icons and topbar breadcrumbs.
// IDs are also used by server permissions (src/lib/serverAdminPermissions.ts): never rename them.

export interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  group: string;
}

export const ADMIN_NAV: NavItem[] = [
  { id: 'faculty-info', label: 'Teacher Info', icon: Users, group: 'Academic records' },
  { id: 'course-info', label: 'Course List', icon: BookOpen, group: 'Academic records' },
  { id: 'course-allocation', label: 'Teacher & Course', icon: BookUser, group: 'Academic records' },
  { id: 'room-info', label: 'Room Info', icon: Building2, group: 'Academic records' },
  { id: 'class-routine', label: 'Class Routine', icon: CalendarClock, group: 'Scheduling' },
  { id: 'tv-display', label: 'TV Display', icon: MonitorPlay, group: 'Display' },
];

export const TEACHER_NAV: NavItem[] = [
  { id: 'tv-viewer', label: 'TV Display', icon: MonitorPlay, group: 'Display' },
];

export function findNavItem(id: string): NavItem | undefined {
  return ADMIN_NAV.find((item) => item.id === id) ?? TEACHER_NAV.find((item) => item.id === id);
}
