// ==========================================
// Dashboard Shell
// Single Responsibility: Orchestrates sidebar + page content
// Open/Closed: New pages are added to the registry — no switch changes
// ==========================================

"use client";

import AccessRestricted from '@/components/AccessRestricted';
import Sidebar from '@/components/Sidebar';
import { useAuth, UserRole } from '@/contexts/AuthContext';
import { canAccessMenu } from '@/lib/adminPermissions';
import { ClassRoutinePage } from '@/modules/ClassRoutine';
import { CourseAllocationPage } from '@/modules/CourseAllocation';
import { CourseInfoPage } from '@/modules/CourseInfo';
import { FacultyInfoPage } from '@/modules/FacultyInfo';
import { RoomAllocationPage } from '@/modules/RoomAllocation';
import { TVDisplayPage, TVViewerPage } from '@/modules/TVDisplay';
import { AnimatePresence, motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

// ── Page Registry ──────────────────────────────────────
// Open/Closed: Add a new page by adding a single entry here.

interface PageEntry {
  /** React element factory. Receives `onMenuChange` for dashboard. */
  render: (onMenuChange: (id: string) => void) => React.ReactNode;
  /** If set, only users with this role can access the page. */
  requiredRole?: UserRole;
}

const PAGE_REGISTRY: Record<string, PageEntry> = {
  'tv-display':         { render: (onMenuChange) => <TVDisplayPage onMenuChange={onMenuChange} /> },
  'tv-viewer':           { render: (onMenuChange) => <TVViewerPage onMenuChange={onMenuChange} /> },
  'faculty-info':       { render: () => <FacultyInfoPage /> },
  'course-info':        { render: () => <CourseInfoPage /> },
  'course-allocation':  { render: () => <CourseAllocationPage /> },
  'room-info':          { render: () => <RoomAllocationPage /> },
  'class-routine':      { render: () => <ClassRoutinePage /> },
};

// ── Constants ──────────────────────────────────────────

const STORAGE_KEY = 'dashboard_activeMenu';
const DEFAULT_PAGE = 'faculty-info';
const TEACHER_DEFAULT_PAGE = 'tv-viewer';

const PAGE_VARIANTS = {
  initial: { opacity: 0, x: 20 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -20 },
} as const;

// ── Component ──────────────────────────────────────────

export default function Dashboard() {
  const [activeMenu, setActiveMenu] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(STORAGE_KEY) || DEFAULT_PAGE;
    }
    return DEFAULT_PAGE;
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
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

  const toggleSidebar = useCallback(() => setSidebarCollapsed(prev => !prev), []);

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
      <div className="min-h-screen bg-white flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center gap-4"
        >
          <motion.img
            src="/kuet-logo.png"
            alt="KUET"
            className="w-16 h-16 object-contain"
            animate={{ y: [0, -14, 0] }}
            transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
          />
          <p className="text-gray-600 font-semibold">Loading dashboard...</p>
        </motion.div>
      </div>
    );
  }

  if (!isAuthenticated) return null;

  return (
    <div className="min-h-screen bg-white">
      <Sidebar
        activeItem={activeMenu}
        onMenuChange={setActiveMenu}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebar}
      />

      {/* Main Content Area */}
      <motion.main
        animate={{ marginLeft: sidebarCollapsed ? 80 : 280 }}
        transition={{ duration: 0.3, ease: 'easeInOut' }}
        className="min-h-screen"
      >
        <div className="p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeMenu}
              variants={PAGE_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.3 }}
            >
              {pageContent}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.main>

    </div>
  );
}
