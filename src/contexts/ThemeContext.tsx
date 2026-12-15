// ==========================================
// Theme Context
// Single Responsibility: Manages dark/light theme toggle
// Dependency Inversion: Storage abstracted for testability
// ==========================================

"use client";

import { MotionConfig } from 'framer-motion';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';

// ── Types ──────────────────────────────────────────────

type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

// ── Constants ──────────────────────────────────────────

const STORAGE_KEY = 'theme';
const DEFAULT_THEME: Theme = 'light';

/** Runs inline in <head> before first paint so a saved dark theme never flashes white. */
export const THEME_INIT_SCRIPT =
  `try{if(localStorage.getItem('${STORAGE_KEY}')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

// ── Storage Helpers ────────────────────────────────────

function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved as Theme;
    }
  } catch {
    // ignore
  }
  return DEFAULT_THEME;
}

function applyTheme(theme: Theme): void {
  document.documentElement.classList.remove('light', 'dark');
  document.documentElement.classList.add(theme);
  localStorage.setItem(STORAGE_KEY, theme);
}

// ── Provider ───────────────────────────────────────────

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);

  // The <html> class is already set before paint by THEME_INIT_SCRIPT (layout.tsx);
  // this only syncs React state so the toggle shows the right icon.
  useEffect(() => {
    setTheme(loadTheme());
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(prev => {
      const next: Theme = prev === 'light' ? 'dark' : 'light';
      applyTheme(next);
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextType>(() => ({ theme, toggleTheme }), [theme, toggleTheme]);

  return (
    <ThemeContext.Provider value={value}>
      <MotionConfig reducedMotion="user">
        {children}
      </MotionConfig>
    </ThemeContext.Provider>
  );
}

// ── Hook ───────────────────────────────────────────────

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
