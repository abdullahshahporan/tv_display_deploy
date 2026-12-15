"use client";

import TVViewerScreen from './TVViewerScreen';
import { useAuth } from '@/contexts/AuthContext';
import { fetchActiveDevices } from '@/services/tvDisplayService';
import type { CmsTvDevice } from '@/types/cms';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCircle2, Expand, Minimize2, Monitor, RefreshCw, ShieldCheck, Tv, WifiOff } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

// ── Main Component ──

export default function TVViewerPage({ onMenuChange }: { onMenuChange?: (id: string) => void }) {
  const { user } = useAuth();
  const canManageDisplay = user?.role === 'admin' || user?.role === 'head';
  const [devices, setDevices] = useState<CmsTvDevice[]>([]);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [previewRevision, setPreviewRevision] = useState(0);

  const loadDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const devs = await fetchActiveDevices();
      setDevices(devs);
      setSelectedTarget((current) =>
        current && devs.some((device) => device.name === current)
          ? current
          : devs[0]?.name ?? null,
      );
      setDeviceError(null);
    } catch (error) {
      console.error('Failed to load TV devices:', error);
      setDeviceError('Active TV devices could not be loaded. Check the CMS connection and try again.');
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  if (loadingDevices) {
    return (
      <div className="flex min-h-[560px] items-center justify-center p-8">
        <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-[#3d4951] dark:bg-[#111418]">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0f2947] text-white">
            <Monitor className="h-7 w-7 animate-pulse" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Preparing screen preview</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-[#b1a7a6]">Loading active TVs and display content.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full pb-8">
      <div className="mx-auto max-w-[1800px] space-y-4">
        <header className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-[#3d4951] dark:bg-[#111418]">
          <div className="h-1 bg-[#d7a928]" />
          <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between lg:px-6">
            <div className="flex min-w-0 items-center gap-3.5">
            {canManageDisplay && <motion.button
              whileHover={{ x: -1 }}
              whileTap={{ x: 0 }}
              onClick={() => onMenuChange?.('tv-display')}
              aria-label="Back to TV Display management"
              className="flex h-11 w-11 flex-none items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-4 focus:ring-[#0b7f72]/10 dark:border-[#3d4951] dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </motion.button>}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">TV Viewer</h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Content preview
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-500 dark:text-[#b1a7a6]">
                Complete 16:9 preview of the content shown on each registered screen.
              </p>
            </div>
          </div>

            <div className="flex items-center gap-2 self-stretch lg:self-auto">
              <label className="min-w-0 flex-1 lg:hidden">
                <span className="sr-only">Select TV screen</span>
                <select
                  value={selectedTarget ?? ''}
                  onChange={(event) => setSelectedTarget(event.target.value)}
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 outline-none focus:border-[#0b7f72] focus:ring-4 focus:ring-[#0b7f72]/10 dark:border-[#3d4951] dark:bg-[#0b0d10] dark:text-white"
                >
                  {devices.map((device) => (
                    <option key={device.id} value={device.name}>
                      {device.name}{device.label ? ` — ${device.label}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <div role="tablist" aria-label="TV screens" className="hidden max-w-[900px] items-center gap-2 overflow-x-auto lg:flex">
                {devices.map((device) => {
                  const selected = selectedTarget === device.name;
                  return (
                    <motion.button
                      key={device.id}
                      role="tab"
                      aria-selected={selected}
                      whileHover={{ y: -1 }}
                      whileTap={{ y: 0 }}
                      onClick={() => setSelectedTarget(device.name)}
                      className={`flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-bold transition-colors focus:outline-none focus:ring-4 focus:ring-[#0b7f72]/10 ${
                        selected
                          ? 'bg-[#0f2947] text-white shadow-sm'
                          : 'border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-[#3d4951] dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white'
                      }`}
                    >
                      <Tv className={`h-4 w-4 ${selected ? 'text-[#85d5cc]' : ''}`} />
                      <span>{device.name}</span>
                      {device.label && (
                        <span className={`max-w-36 truncate text-xs ${selected ? 'text-white/65' : 'text-slate-400'}`}>
                          {device.label}
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  void loadDevices();
                  setPreviewRevision((value) => value + 1);
                }}
                aria-label="Refresh TV preview"
                className="flex h-11 w-11 flex-none items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-4 focus:ring-[#0b7f72]/10 dark:border-[#3d4951] dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {deviceError && (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
            <WifiOff className="mt-0.5 h-5 w-5 flex-none" />
            <p className="flex-1 text-sm font-medium">{deviceError}</p>
            <button type="button" onClick={() => void loadDevices()} className="rounded-lg px-3 py-1.5 text-xs font-bold hover:bg-red-100 dark:hover:bg-white/10">
              Try again
            </button>
          </div>
        )}

        {selectedTarget ? (
          <TVPreviewStage
            target={selectedTarget}
            label={devices.find((device) => device.name === selectedTarget)?.label ?? null}
          >
            <TVViewerScreen
              key={`${selectedTarget}-${previewRevision}`}
              target={selectedTarget}
              showRoomSchedule={devices.find((device) => device.name === selectedTarget)?.show_room_schedule ?? true}
            />
          </TVPreviewStage>
        ) : (
          <div className="flex min-h-[520px] items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-slate-50/60 px-6 dark:border-[#3d4951] dark:bg-white/[0.02]">
            <div className="max-w-md text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-200 text-slate-500 dark:bg-white/10 dark:text-slate-300">
                <Tv className="h-8 w-8" />
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">No active TV screens</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-[#b1a7a6]">
                {canManageDisplay
                  ? 'Add or activate a device from TV Display Management, then return here to preview it.'
                  : 'A display will appear here when the department activates a TV screen.'}
              </p>
              {canManageDisplay && <button
                type="button"
                onClick={() => onMenuChange?.('tv-display')}
                className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#0f2947] px-4 text-sm font-bold text-white"
              >
                <ArrowLeft className="h-4 w-4" />
                Manage TV devices
              </button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


// ══════════════════════════════════════
// Preview Stage — maintains a complete 16:9 canvas at every viewport size
// ══════════════════════════════════════

const PREVIEW_WIDTH = 1920;
const PREVIEW_HEIGHT = 1080;

function TVPreviewStage({
  target,
  label,
  children,
}: {
  target: string;
  label: string | null;
  children: ReactNode;
}) {
  const stageRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;

    const measure = () => {
      const bounds = node.getBoundingClientRect();
      setViewport({
        width: Math.max(0, bounds.width - 32),
        height: Math.max(0, bounds.height - 32),
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const scale = viewport.width && viewport.height
    ? Math.min(viewport.width / PREVIEW_WIDTH, viewport.height / PREVIEW_HEIGHT)
    : 0;
  const fittedWidth = Math.round(PREVIEW_WIDTH * scale);
  const fittedHeight = Math.round(PREVIEW_HEIGHT * scale);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await stageRef.current?.requestFullscreen();
      }
    } catch (error) {
      console.error('Unable to change preview fullscreen state:', error);
    }
  };

  return (
    <section
      ref={stageRef}
      className={`flex w-full flex-col overflow-hidden border bg-[#07111f] shadow-[0_24px_60px_-30px_rgba(9,20,40,0.85)] ${
        isFullscreen
          ? 'h-screen rounded-none border-0'
          : 'rounded-3xl border-slate-300 dark:border-[#3d4951]'
      }`}
      style={isFullscreen ? undefined : { height: 'clamp(520px, calc(100dvh - 220px), 960px)' }}
    >
      <div className="flex min-h-14 flex-none items-center justify-between gap-3 border-b border-white/10 bg-[#0f2947] px-4 text-white sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#0b7f72]">
            <Tv className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-bold">{target}</h2>
              <span className="hidden rounded-md border border-[#d7a928]/40 bg-[#d7a928]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#f4d775] sm:inline">
                HD 16:9 preview
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">{label || 'Department TV screen'}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-300/15 bg-emerald-300/10 px-2.5 py-1 text-[10px] font-bold text-emerald-100 sm:inline-flex">
            <ShieldCheck className="h-3 w-3" />
            Fit to viewport
          </span>
          <span className="hidden font-mono text-[10px] tabular-nums text-slate-400 md:inline">
            {fittedWidth || '—'} × {fittedHeight || '—'}
          </span>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen preview' : 'Open fullscreen preview'}
            className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs font-bold text-white transition-colors hover:bg-white/[0.12] focus:outline-none focus:ring-2 focus:ring-[#85d5cc]"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      <div ref={viewportRef} className="flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#050b13] p-4">
        {scale > 0 && (
          <div
            className="relative flex-none overflow-hidden rounded-lg bg-[#091428] ring-1 ring-white/10"
            style={{ width: `${fittedWidth}px`, height: `${fittedHeight}px` }}
          >
            <div
              style={{
                width: `${PREVIEW_WIDTH}px`,
                height: `${PREVIEW_HEIGHT}px`,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
            >
              {children}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
