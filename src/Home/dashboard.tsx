// ==========================================
// Dashboard Shell
// Orchestrates sidebar + topbar + page content.
// New pages are added to PAGE_REGISTRY (and src/components/navigation.ts).
// ==========================================

"use client";

import AccessRestricted from '@/components/AccessRestricted';
import Sidebar, { SIDEBAR_WIDTH } from '@/components/Sidebar';
import Topbar from '@/components/Topbar';
import { FeedbackProvider } from '@/components/ui/Feedback';
import { useAuth, UserRole } from '@/contexts/AuthContext';
import { canAccessMenu } from '@/lib/adminPermissions';
import { ClassRoutinePage } from '@/modules/ClassRoutine';
import { CourseAllocationPage } from '@/modules/CourseAllocation';
import { CourseInfoPage } from '@/modules/CourseInfo';
import { FacultyInfoPage } from '@/modules/FacultyInfo';
import { RoomAllocationPage } from '@/modules/RoomAllocation';
import { TVDisplayPage, TVViewerPage } from '@/modules/TVDisplay';
import { motion } from 'framer-motion';
import { LoaderCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

// ── Page Registry ──────────────────────────────────────

interface PageEntry {
  /** React element factory. Receives `onMenuChange` for dashboard. */
  render: (onMenuChange: (id: string) => void) => React.ReactNode;
  /** If set, only users with this role can access the page. */
  requiredRole?: UserRole;
}

const PAGE_REGISTRY: Record<string, PageEntry> = {
  'tv-display':         { render: (onMenuChange) => <TVDisplayPage onMenuChange={onMenuChange} /> },
  'tv-viewer':          { render: (onMenuChange) => <TVViewerPage onMenuChange={onMenuChange} /> },
  'faculty-info':       { render: () => <FacultyInfoPage /> },
  'course-info':        { render: () => <CourseInfoPage /> },
  'course-allocation':  { render: () => <CourseAllocationPage /> },
  'room-info':          { render: () => <RoomAllocationPage /> },
  'class-routine':      { render: () => <ClassRoutinePage /> },
};

// ── Constants ──────────────────────────────────────────

const STORAGE_KEY = 'dashboard_activeMenu';
const COLLAPSE_KEY = 'dashboard_sidebarCollapsed';
const DEFAULT_PAGE = 'faculty-info';
const TEACHER_DEFAULT_PAGE = 'tv-viewer';

function readStorage(key: string): string | null {
  try {
    return typeof window === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

// ── Component ──────────────────────────────────────────

export default function Dashboard() {
  const [activeMenu, setActiveMenu] = useState(() => readStorage(STORAGE_KEY) || DEFAULT_PAGE);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => readStorage(COLLAPSE_KEY) === '1');
  const { isAuthenticated, isLoading, user } = useAuth();
  const router = useRouter();

  // Persist active menu
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, activeMenu);
  }, [activeMenu]);

  // Redirect normal teachers to teacher pages if on admin page.
  // Department heads keep full administrative access.
  useEffect(() => {
    if (!isLoading && user?.role === 'teacher' && activeMenu !== TEACHER_DEFAULT_PAGE) {
      setActiveMenu(TEACHER_DEFAULT_PAGE);
    }
  }, [isLoading, user?.role, activeMenu]);

  useEffect(() => {
    if (!isLoading && user && (!PAGE_REGISTRY[activeMenu] || !canAccessMenu(user, activeMenu))) {
      const firstAllowed = Object.keys(PAGE_REGISTRY).find((id) =>
        id !== 'tv-viewer' && canAccessMenu(user, id),
      );
      setActiveMenu(user.role === 'teacher' ? TEACHER_DEFAULT_PAGE : firstAllowed ?? 'tv-viewer');
    }
  }, [isLoading, user, activeMenu]);

  // Redirect if not authenticated
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      localStorage.removeItem(STORAGE_KEY);
      router.push('/auth/signin');
    }
  }, [isAuthenticated, isLoading, router]);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0'); } catch { /* storage unavailable */ }
      return next;
    });
  }, []);

  // Resolve current page from registry
  const pageContent = useMemo(() => {
    const entry = PAGE_REGISTRY[activeMenu];

    if (!entry || !canAccessMenu(user, activeMenu) || (user?.role === 'teacher' && activeMenu !== TEACHER_DEFAULT_PAGE)) {
      return <AccessRestricted message="You are not allowed to access this module." />;
    }

    // Role guard
    if (entry.requiredRole && user?.role !== 'head' && user?.role !== entry.requiredRole) {
      return <AccessRestricted />;
    }

    return entry.render(setActiveMenu);
  }, [activeMenu, user]);

  // ── Loading state ──
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex flex-col items-center gap-5" role="status">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-line bg-surface p-2 shadow-card">
            <img src="/kuet-logo.png" alt="" className="h-full w-full object-contain" />
          </span>
          <div className="flex items-center gap-2 text-sm text-ink-muted">
            <LoaderCircle className="h-4 w-4 animate-spin text-brand" aria-hidden />
            Loading dashboard…
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  const sidebarWidth = sidebarCollapsed ? SIDEBAR_WIDTH.collapsed : SIDEBAR_WIDTH.expanded;

  return (
    <FeedbackProvider>
      <div className="min-h-screen bg-canvas">
        <Sidebar
          activeItem={activeMenu}
          onMenuChange={setActiveMenu}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebar}
        />

        <div style={{ paddingLeft: sidebarWidth }} className="flex min-h-screen flex-col">
          <Topbar activeMenu={activeMenu} />
          <main className="mx-auto w-full max-w-[1600px] flex-1 px-6 py-6 lg:px-8 lg:py-8">
            <motion.div
              key={activeMenu}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
            >
              {pageContent}
            </motion.div>
          </main>
        </div>
      </div>
    </FeedbackProvider>
  );
}
