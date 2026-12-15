"use client";

import { useTheme } from '@/contexts/ThemeContext';
import { ChevronRight, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { findNavItem } from './navigation';
import { IconButton } from './ui/Button';

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export default function Topbar({ activeMenu }: { activeMenu: string }) {
  const { theme, toggleTheme } = useTheme();
  const item = findNavItem(activeMenu);
  // Rendered after mount so server and client agree on the date text.
  const [today, setToday] = useState('');

  useEffect(() => {
    const update = () => setToday(DATE_FORMAT.format(new Date()));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-surface/90 px-6 backdrop-blur lg:px-8">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
        <span className="truncate text-ink-muted">{item?.group ?? 'Dashboard'}</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden />
        <span className="truncate font-medium text-ink" aria-current="page">{item?.label ?? 'Overview'}</span>
      </nav>

      <div className="flex items-center gap-3">
        {today && <span className="hidden text-sm text-ink-muted md:inline">{today}</span>}
        <IconButton
          label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          icon={theme === 'dark' ? Sun : Moon}
          variant="secondary"
          onClick={toggleTheme}
        />
      </div>
    </header>
  );
}
