"use client";

// Viewer-only renderer mirrors the installed TV Player, without controlling TV windows.
import { resolveTvLayout } from '../../../shared/tv-display/layout';
import { useEffect, useState, useCallback, useRef, useMemo, useLayoutEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Calendar, CalendarClock, CalendarDays, Clock, MapPin, Monitor, Newspaper, User, WifiOff, Zap } from 'lucide-react';
import { fetchTvSnapshotForTarget } from '@/services/tvDisplayService';
import { loadTvSnapshotFromWebCache, saveTvSnapshotToWebCache } from '@/lib/tvSnapshotCache';
import { routineDisplaySlotToDb } from '@/lib/tvRoutineAdapter';
import type { CmsTvAnnouncement, CmsTvEvent, CmsTvTicker } from '@/types/cms';
import type { DBRoutineSlotWithDetails } from '@/types/database';
import { TV_DISPLAY_TIME_ZONE, clampSetting, getZonedDateKey, getZonedMinutes, mergeTvSnapshots, type TvFacultyMember, type TvSnapshotSection, type TvSnapshotV2 } from '../../../shared/tv-display/domain';
import { MediaEvent } from '../../../shared/tv-display/MediaEvent';
import { FacultyPanel } from '../../../shared/tv-display/FacultyPanel';
import crest from '../../../tv-player-app/src/assets/kuet-crest.png';
import styles from './TVViewerScreen.module.css';
const kuetCrest = crest.src;

export default function TVViewerScreen(props: { target: string; showRoomSchedule: boolean }) {
  return <div className={styles.screen}><ViewerContent key={props.target} {...props} /></div>;
}

// ── Routine helpers ──

function timeToMins(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

interface TimePeriod {
  start_time: string;
  end_time: string;
  slots: DBRoutineSlotWithDetails[];
}

function buildPeriods(slots: DBRoutineSlotWithDetails[]): TimePeriod[] {
  const sorted = [...slots].sort((a, b) => a.start_time.localeCompare(b.start_time));
  const map = new Map<string, TimePeriod>();
  for (const s of sorted) {
    if (!map.has(s.start_time)) map.set(s.start_time, { start_time: s.start_time, end_time: s.end_time, slots: [] });
    map.get(s.start_time)!.slots.push(s);
  }
  return Array.from(map.values()).sort((a, b) => a.start_time.localeCompare(b.start_time));
}

function isVideoMediaUrl(url: string | null | undefined): boolean {
  return Boolean(url && /\.(mp4|webm)(?:[?#]|$)/i.test(url));
}

/** Cut long text at a word boundary instead of mid-word. */
function shortenAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6))}…`;
}

function formatTime12(time: string | null | undefined): string {
  if (!time) return '-';
  const [h, m] = time.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${period}`;
}

function ViewerContent({ target, showRoomSchedule }: { target: string; showRoomSchedule: boolean }) {
  // Data state
  const [announcements, setAnnouncements] = useState<CmsTvAnnouncement[]>([]);
  const [ticker, setTicker] = useState<CmsTvTicker[]>([]);
  const [events, setEvents] = useState<CmsTvEvent[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [routineSlots, setRoutineSlots] = useState<DBRoutineSlotWithDetails[]>([]);
  const [deviceShowsSchedule, setShowRoomSchedule] = useState(showRoomSchedule);
  const [deviceShowsFaculty, setShowFacultyInfo] = useState(false);
  const [faculty, setFaculty] = useState<TvFacultyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wasOffline, setWasOffline] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);

  // UI state
  const [now, setNow] = useState(new Date());
  const [eventPage, setEventPage] = useState(0);
  const [tickerIndex, setTickerIndex] = useState(0);
  const snapshotRef = useRef<TvSnapshotV2 | null>(null);
  const requestGeneration = useRef({ full: 0, content: 0, schedule: 0 });
  const requestAbort = useRef<{ full?: AbortController; content?: AbortController; schedule?: AbortController }>({});

  const headlinePrefix = settings.headline_prefix || 'Headlines';
  const eventRotationSec = clampSetting(settings.event_rotation_sec, 8, 3, 120);

  // ── Layout flex ratios and heights from settings (falling back to global then defaults) ──
  const { events_flex: eventsFlex, schedule_flex: scheduleFlex, current_flex: currentFlex,
    upcoming_flex: upcomingFlex, ticker_height: tickerHeight, headlines_height: headlinesHeight,
    breaking_height: breakingHeight } = resolveTvLayout(settings, target);

  const isTargetSectionEnabled = (section: 'events' | 'ticker' | 'headlines') => {
    const value = settings[`tv_show_${section}_${target}`];
    if (!value) return true;
    return value !== 'false' && value !== '0';
  };

  const showEventsPanel = isTargetSectionEnabled('events');
  const showTickerBar = isTargetSectionEnabled('ticker');
  const showHeadlinesBar = isTargetSectionEnabled('headlines');

  // ── Fetch data ──
  const applySnapshot = useCallback((snapshot: TvSnapshotV2, cached: boolean) => {
    const content = snapshot.content;
    if (content?.announcements) setAnnouncements(content.announcements as CmsTvAnnouncement[]);
    if (content?.ticker) setTicker(content.ticker as CmsTvTicker[]);
    if (content?.events) setEvents(content.events as CmsTvEvent[]);
    if (content?.settings) setSettings(content.settings);
    if (snapshot.device !== undefined) {
      setShowRoomSchedule(snapshot.device?.showRoomSchedule ?? showRoomSchedule);
      setShowFacultyInfo(snapshot.device?.showFacultyInfo ?? false);
    }
    if (content?.faculty) setFaculty(content.faculty);
    if (snapshot.schedule) {
      const dateKey = getZonedDateKey(new Date(), TV_DISPLAY_TIME_ZONE);
      setRoutineSlots((snapshot.schedule.days[dateKey] ?? []).map(routineDisplaySlotToDb));
    }
    setCachedAt(cached ? snapshot.generatedAt : null);
    setLoading(false);
  }, [showRoomSchedule]);

  const fetchData = useCallback(async (sections?: TvSnapshotSection[]) => {
    const scope = !sections ? 'full' : sections.includes('schedule') ? 'schedule' : 'content';
    const generation = ++requestGeneration.current[scope];
    requestAbort.current[scope]?.abort();
    const controller = new AbortController();
    requestAbort.current[scope] = controller;
    try {
      const patch = await fetchTvSnapshotForTarget(target, sections, controller.signal);
      if (controller.signal.aborted || generation !== requestGeneration.current[scope]) return;
      const merged = mergeTvSnapshots(snapshotRef.current, patch);
      snapshotRef.current = merged;
      applySnapshot(merged, false);
      setWasOffline(Boolean(patch.errors && Object.keys(patch.errors).length));
      setError(null);
      void saveTvSnapshotToWebCache(merged).catch(() => {});
    } catch (cause) {
      if (controller.signal.aborted) return;
      const cached = snapshotRef.current ?? (await loadTvSnapshotFromWebCache(target).catch(() => null))?.snapshot;
      if (controller.signal.aborted) return;
      if (cached) {
        snapshotRef.current = cached;
        applySnapshot(cached, true);
        setWasOffline(true);
        setError(null);
      } else {
        setLoading(false);
        setError(cause instanceof Error ? cause.message : 'TV content is unavailable');
      }
    }
  }, [target, applySnapshot]);

  useEffect(() => {
    const controllers = requestAbort.current;
    void fetchData();
    const contentPoll = setInterval(() => void fetchData(['announcements', 'ticker', 'events', 'settings', 'device', 'faculty']), 4000);
    const schedulePoll = setInterval(() => void fetchData(['schedule']), 60000);
    const refresh = () => void fetchData();
    window.addEventListener('online', refresh);
    return () => {
      clearInterval(contentPoll);
      clearInterval(schedulePoll);
      window.removeEventListener('online', refresh);
      Object.values(controllers).forEach(controller => controller?.abort());
    };
  }, [fetchData]);

  useEffect(() => {
    if (eventPage >= events.length) setEventPage(0);
  }, [eventPage, events.length]);

  useEffect(() => {
    if (tickerIndex >= ticker.length) setTickerIndex(0);
  }, [tickerIndex, ticker.length]);

  // Minute-aligned clock tick: the UI only renders minute precision.
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    const delay = 60_000 - (Date.now() % 60_000);
    const timeout = setTimeout(() => {
      setNow(new Date());
      interval = setInterval(() => setNow(new Date()), 60_000);
    }, delay);
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, []);

  // Auto-rotate event carousel
  const eventCount = events.length;
  const currentEventIsVideo = isVideoMediaUrl(events[eventPage]?.image_url);
  useEffect(() => {
    if (eventCount <= 1 || currentEventIsVideo) return;
    const timer = setTimeout(() => setEventPage((prev) => (prev + 1) % eventCount), eventRotationSec * 1000);
    return () => clearTimeout(timer);
  }, [eventCount, currentEventIsVideo, eventPage, eventRotationSec]);

  // Ticker rotation
  useEffect(() => {
    if (ticker.length <= 1) return;
    const interval = setInterval(
      () => setTickerIndex((prev) => (prev + 1) % ticker.length),
      5000
    );
    return () => clearInterval(interval);
  }, [ticker.length]);

  // Schedule data
  const periods = useMemo(() => buildPeriods(routineSlots), [routineSlots]);
  const nowMins = getZonedMinutes(now, TV_DISPLAY_TIME_ZONE);
  // Every class running right now, not just the group that shares one start time
  // (a 08:00-10:30 lab and an 08:50 theory class can both be on).
  const currentPeriod = useMemo<TimePeriod | null>(() => {
    const active = routineSlots.filter((s) => nowMins >= timeToMins(s.start_time) && nowMins < timeToMins(s.end_time));
    if (active.length === 0) return null;
    const starts = active.map((s) => s.start_time).sort();
    const ends = active.map((s) => s.end_time).sort();
    return { start_time: starts[0], end_time: ends[ends.length - 1], slots: active };
  }, [routineSlots, nowMins]);
  const upcomingPeriods = useMemo(
    () => periods.filter(p => timeToMins(p.start_time) > nowMins).slice(0, 3),
    [periods, nowMins],
  );

  // Clock formatting
  const timeStr = now.toLocaleTimeString('en-US', { timeZone: TV_DISPLAY_TIME_ZONE, hour12: true, hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString('en-GB', { timeZone: TV_DISPLAY_TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  // Event pagination
  const maxPage = Math.max(0, events.length - 1);
  const currentEvent = events[eventPage] ?? null;

  // Breaking News (check device-specific first, then 'all', then offline status)
  const breakingNewsActive = (() => {
    const deviceExpires = settings[`breaking_news_expires_at_${target}`];
    if (deviceExpires && new Date(deviceExpires).getTime() > Date.now()) return true;
    const allExpires = settings.breaking_news_expires_at_all;
    if (allExpires && new Date(allExpires).getTime() > Date.now()) return true;
    return false;
  })();

  const breakingNewsText = (() => {
    const deviceExpires = settings[`breaking_news_expires_at_${target}`];
    if (deviceExpires && new Date(deviceExpires).getTime() > Date.now()) {
      return settings[`breaking_news_text_${target}`] || '';
    }
    return settings.breaking_news_text_all || '';
  })();

  // An expiry with no text would show an empty red band.
  const showBreakingBar = breakingNewsActive && breakingNewsText.trim() !== '';

  const departmentName = settings.department_name || 'Department of Computer Science & Engineering';
  const barFont = (height: number, max = 32) => Math.round(Math.min(max, Math.max(20, height * 0.42)));

  const header = (
    <header className="tvp-header">
      <div className="tvp-crest"><img src={kuetCrest} alt="KUET" /></div>
      <span className="tvp-divider" aria-hidden />
      <div className="tvp-brand">
        <h1 className="tvp-brand-department">{departmentName}</h1>
        <p className="tvp-brand-university">Khulna University of Engineering &amp; Technology</p>
      </div>
      <div className="tvp-header-side">
        {wasOffline && (
          <span className="tvp-chip--offline">
            <WifiOff aria-hidden />
            Offline, saved {cachedAt
              ? new Date(cachedAt).toLocaleString('en-GB', { timeZone: TV_DISPLAY_TIME_ZONE, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
              : 'earlier'}
          </span>
        )}
        <span className="tvp-header-item"><CalendarDays aria-hidden />{dateStr}</span>
        <span className="tvp-divider tvp-divider--short" aria-hidden />
        <span className="tvp-header-item tvp-header-time"><Clock aria-hidden />{timeStr}</span>
      </div>
    </header>
  );

  // ── Loading ──
  if (loading) {
    return (
      <>
        <TvStage>
          <div className="tvp-status">
            <div className="tvp-crest"><img src={kuetCrest} alt="KUET" /></div>
            <h1>{departmentName}</h1>
            <p>Preparing screen {target}</p>
            <div className="tvp-loader"><i /></div>
          </div>
        </TvStage>
      </>
    );
  }

  // ── Error (polling keeps retrying in the background) ──
  if (error) {
    return (
      <>
        <TvStage>
          {header}
          <div className="tvp-status">
            <Monitor style={{ width: 96, height: 96, color: 'var(--tvp-ink-subtle)' }} aria-hidden />
            <h1>Display is reconnecting</h1>
            <p>The screen will update automatically as soon as the KUET CSE Interface is reachable.</p>
            <p className="tvp-status-error">{error}</p>
          </div>
        </TvStage>
      </>
    );
  }

  const showSchedule = deviceShowsSchedule;
  const showFaculty = deviceShowsFaculty && faculty.length > 0;
  const upcomingSlots = upcomingPeriods.flatMap((p) => p.slots);
  const nextStart = upcomingPeriods[0]?.start_time;
  const notice = ticker[tickerIndex];
  const noticeLabel = notice ? notice.label || formatType(notice.type || '') : '';

  return (
    <>
      <TvStage>
        {header}

        <main className="tvp-main">
          {showEventsPanel && (
            <section className="tvp-hero" style={{ flex: showSchedule ? eventsFlex : 1 }} aria-label="News and events">
              <AnimatePresence initial={false}>
                <motion.div
                  key={currentEvent?.id ?? 'welcome'}
                  className="tvp-slide"
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -40 }}
                  transition={{ duration: 0.6, ease: [0.2, 0, 0, 1] }}
                >
                  {currentEvent
                    ? <EventCard
                        event={currentEvent}
                        rotationSec={events.length > 1 && !isVideoMediaUrl(currentEvent.image_url) ? eventRotationSec : 0}
                        loopVideo={events.length === 1}
                        onVideoEnded={() => setEventPage((prev) => (prev + 1) % events.length)}
                      />
                    : <WelcomeCard departmentName={departmentName} />}
                </motion.div>
              </AnimatePresence>
            </section>
          )}

          {showSchedule && (
            <section className="tvp-schedule" style={{ flex: showEventsPanel ? scheduleFlex : 1 }}>
              <div className="tvp-card" style={{ flex: currentFlex }}>
                <div className="tvp-card-head">
                  <CalendarDays aria-hidden />
                  <h2 className="tvp-card-title">Ongoing Class Schedule</h2>
                </div>
                {currentPeriod ? (
                  <PagedRows items={currentPeriod.slots} render={(slot) => <ScheduleRow key={slot.id} slot={slot} />} />
                ) : (
                  <div className="tvp-empty">
                    <Clock aria-hidden />
                    <b>{nextStart ? 'Between classes' : 'No more classes today'}</b>
                    <span>{nextStart ? `Next class starts at ${formatTime12(nextStart)}` : 'All rooms are free.'}</span>
                  </div>
                )}
              </div>

              <div className="tvp-card" style={{ flex: upcomingFlex }}>
                <div className="tvp-card-head">
                  <CalendarClock aria-hidden />
                  <h2 className="tvp-card-title">Upcoming Class Schedule</h2>
                </div>
                {upcomingSlots.length > 0 ? (
                  <PagedRows items={upcomingSlots} render={(slot) => <ScheduleRow key={slot.id} slot={slot} />} />
                ) : (
                  <div className="tvp-empty">
                    <span>No more classes scheduled today.</span>
                  </div>
                )}
              </div>
            </section>
          )}

          {showFaculty && (
            <aside className="tvp-faculty" aria-label="Faculty information">
              <FacultyPanel faculty={faculty} />
            </aside>
          )}

          {!showEventsPanel && !showSchedule && !showFaculty && (
            <div className="tvp-status">
              <div className="tvp-crest"><img src={kuetCrest} alt="KUET" /></div>
              <h1>{departmentName}</h1>
              <p>Khulna University of Engineering &amp; Technology</p>
            </div>
          )}
        </main>

        <div className="tvp-bars">
          {showBreakingBar ? (
            <div className="tvp-bar tvp-bar--breaking" style={{ height: breakingHeight, fontSize: barFont(breakingHeight, 40) }}>
              <div className="tvp-bar-label"><Zap aria-hidden />Breaking</div>
              <div className="tvp-bar-body">
                <MeasuredMarquee>
                  <span className="tvp-breaking-text">{breakingNewsText}</span>
                  <span className="tvp-breaking-text">{breakingNewsText}</span>
                </MeasuredMarquee>
              </div>
            </div>
          ) : (
            <>
              {showHeadlinesBar && announcements.length > 0 && (
                <div className="tvp-bar tvp-bar--headlines" style={{ height: headlinesHeight, fontSize: barFont(headlinesHeight) }}>
                  <div className="tvp-bar-label"><Newspaper aria-hidden />{headlinePrefix}</div>
                  <div className="tvp-bar-body">
                    <MeasuredMarquee>
                      {[0, 1].map((copy) => (
                        <span key={copy} style={{ display: 'inline-flex' }}>
                          {announcements.map((a) => (
                            <span key={`${copy}-${a.id}`} className="tvp-headline">
                              <b>{a.title}:</b>
                              <span>{shortenAtWord(a.content, 140)}</span>
                              <i aria-hidden />
                            </span>
                          ))}
                        </span>
                      ))}
                    </MeasuredMarquee>
                  </div>
                </div>
              )}
              {showTickerBar && notice && (
                <div className="tvp-bar tvp-bar--ticker" style={{ height: tickerHeight, fontSize: barFont(tickerHeight) }}>
                  <div className="tvp-bar-label"><Bell aria-hidden />Notice</div>
                  <div className="tvp-bar-body">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={notice.id}
                        className="tvp-ticker-item"
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }}
                      >
                        {noticeLabel && noticeLabel.toLowerCase() !== 'notice' && <b>{noticeLabel}:</b>}
                        <span className="tvp-ticker-text">{notice.text}</span>
                        {notice.course_code && <span className="tvp-ticker-code">{notice.course_code}</span>}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </TvStage>
    </>
  );
}

// ==============================================
// One class row: colour bar, course and teacher, time and room.
// ==============================================

const ROW_HEIGHT = 144;
const ROW_COLOURS = 6;

/** Same course always gets the same bar colour (--tvp-c1 … --tvp-c6). */
function rowColour(key: string): string {
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `var(--tvp-c${(hash % ROW_COLOURS) + 1})`;
}

function ScheduleRow({ slot }: { slot: DBRoutineSlotWithDetails }) {
  const course = slot.course_offerings?.courses;
  const teacher = slot.slot_kind === 'supervisor' ? 'Meet your personal supervisor' : slot.course_offerings?.teachers?.full_name || 'Teacher to be announced';
  return (
    <div className="tvp-row">
      <span className="tvp-row-bar" style={{ background: rowColour(course?.code || slot.room_number || '') }} />
      <div className="tvp-row-body">
        <div className="tvp-row-title">{course?.code || 'Class'}{slot.class_label ? ` (${slot.class_label})` : ''}{course?.title ? ` – ${course.title}` : ''}</div>
        <div className="tvp-row-sub">{teacher}{slot.section ? `, Section ${slot.section}` : ''}</div>
      </div>
      <div className="tvp-row-meta">
        <span><Clock aria-hidden />{formatTime12(slot.start_time)} – {formatTime12(slot.end_time)}</span>
        {slot.room_number && <span><MapPin aria-hidden />Room {slot.room_number}</span>}
      </div>
    </div>
  );
}

// ==============================================
// Stage: lays the screen out at 1920×1080 and scales it to the real display,
// so text keeps the same proportions on HD, 4K and scaled Windows desktops.
// ==============================================


function TvStage({ children }: { children: ReactNode }) {
  return <div className="tvp-viewport"><div className="tvp-stage" style={{ width: 1920, height: 1080 }}>{children}</div></div>;
}

// ==============================================
// PagedRows: shows as many rows as fit, then pages through the rest every 8 s.
// The "1 / 2" badge sits in the card header (positioned against .tvp-card).
// ==============================================

function PagedRows<T>({ items, render }: { items: T[]; render: (item: T) => ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(3);
  const [page, setPage] = useState(0);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const usable = box.clientHeight - 12; // .tvp-rows vertical padding
      setCapacity(Math.max(1, Math.floor(usable / ROW_HEIGHT)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const pages = Math.max(1, Math.ceil(items.length / capacity));
  useEffect(() => {
    setPage(0);
    if (pages <= 1) return;
    const timer = setInterval(() => setPage((p) => (p + 1) % pages), 8_000);
    return () => clearInterval(timer);
  }, [pages]);

  const safePage = page % pages;
  const visible = items.slice(safePage * capacity, safePage * capacity + capacity);

  return (
    <div ref={boxRef} className="tvp-rows">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${safePage}-${capacity}`}
          className="tvp-rows-page"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          {visible.map(render)}
        </motion.div>
      </AnimatePresence>
      {pages > 1 && <span className="tvp-pager">{safePage + 1} / {pages}</span>}
    </div>
  );
}

function formatType(type: string): string {
  const words = type.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function MeasuredMarquee({ children }: { children: ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [durationSeconds, setDurationSeconds] = useState(40);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const updateDuration = () => {
      const repeatedContentWidth = Math.max(1, track.scrollWidth / 2);
      // About 110 stage-pixels per second: readable from across a lobby.
      setDurationSeconds(Math.max(15, repeatedContentWidth / 110));
    };
    updateDuration();
    const observer = new ResizeObserver(updateDuration);
    observer.observe(track);
    return () => observer.disconnect();
  }, [children]);

  return (
    <div
      ref={trackRef}
      className="flex h-full items-center animate-marquee whitespace-nowrap"
      style={{ animationDuration: `${durationSeconds}s` }}
    >
      {children}
    </div>
  );
}

// ==============================================
// EventCard: hero slide. Text sits on a dark shade on the left; a poster is
// shown whole on the right, or fills the card when its shape matches.
// ==============================================

function EventCard({ event, rotationSec, loopVideo, onVideoEnded }: { event: CmsTvEvent; rotationSec: number; loopVideo: boolean; onVideoEnded: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [speakerImageFailed, setSpeakerImageFailed] = useState(false);
  const [coverFit, setCoverFit] = useState(false);
  const imageUrl = event.image_url
    ? event.image_url
    : null;
  const speakerImageUrl = event.speaker_image_url
    ? event.speaker_image_url
    : null;
  const hasImage = Boolean(imageUrl && !imageFailed);
  const isVideo = isVideoMediaUrl(event.image_url);

  useEffect(() => {
    setImageFailed(false);
    setSpeakerImageFailed(false);
    setCoverFit(false);
  }, [event.id, event.image_url, event.speaker_image_url]);

  // Fill the card only when the poster's shape is close to it; otherwise show it whole.
  const onPosterLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const frame = img.parentElement;
    if (!frame || !img.naturalWidth || !frame.clientHeight) return;
    const ratio = (img.naturalWidth / img.naturalHeight) / (frame.clientWidth / frame.clientHeight);
    // 0.25 lets a 16:9 photo fill the card (trims ~10% each side); taller posters stay whole.
    setCoverFit(Math.abs(Math.log(ratio)) < 0.25);
  };

  if (hasImage) return <MediaEvent event={event} mediaUrl={imageUrl || undefined} speakerMediaUrl={speakerImageUrl || undefined} video={isVideo} loopVideo={loopVideo} onVideoEnded={onVideoEnded} />;

  const date = event.event_date ? new Date(`${event.event_date}T00:00:00`) : null;

  return (
    <div className={`tvp-event ${hasImage ? 'tvp-event--media' : 'tvp-event--plain'}`}>
      {hasImage ? (
        <>
          <div className={`tvp-event-media ${coverFit ? 'is-cover' : ''}`}>
            {!isVideo && <img className="tvp-backdrop" src={imageUrl!} alt="" aria-hidden />}
            {isVideo
              ? <video className="tvp-poster" src={imageUrl!} autoPlay muted playsInline loop={loopVideo} onEnded={onVideoEnded} onError={() => { setImageFailed(true); if (!loopVideo) onVideoEnded(); }} />
              : <img className="tvp-poster" src={imageUrl!} alt={event.title} onLoad={onPosterLoad} onError={() => setImageFailed(true)} />}
          </div>
          <div className="tvp-event-shade" aria-hidden />
        </>
      ) : (
        <>
          <img className="tvp-watermark" src={kuetCrest} alt="" aria-hidden />
          {date && (
            <div className="tvp-event-date">
              <b>{date.getDate()}</b>
              <span>{date.toLocaleDateString('en-GB', { month: 'long' })}</span>
              <em>{date.toLocaleDateString('en-GB', { weekday: 'long' })}</em>
            </div>
          )}
        </>
      )}

      <div className={`tvp-event-info ${!hasImage && !date ? 'is-wide' : ''}`}>
        {event.badge_text && <span className="tvp-badge">{event.badge_text}</span>}
        {event.subtitle && <p className="tvp-event-subtitle">{event.subtitle}</p>}
        <h3 className="tvp-event-title">{event.title}</h3>
        <span className="tvp-rule" aria-hidden />
        {event.description && <p className="tvp-event-desc">{event.description}</p>}
        {(event.event_date || event.event_time || event.location) && (
          <div className="tvp-meta">
            {event.event_date && <span><Calendar aria-hidden />{formatEventDate(event.event_date)}</span>}
            {event.event_time && <span><Clock aria-hidden />{event.event_time}</span>}
            {event.location && <span><MapPin aria-hidden />{event.location}</span>}
          </div>
        )}
        {event.speaker_name && (
          <div className="tvp-speaker">
            <span className="tvp-speaker-photo">
              {speakerImageUrl && !speakerImageFailed ? (
                <img src={speakerImageUrl} alt="" onError={() => setSpeakerImageFailed(true)} />
              ) : (
                <User aria-hidden />
              )}
            </span>
            <span>
              <b>{event.speaker_name}</b>
              <small>Speaker</small>
            </span>
          </div>
        )}
      </div>

      {rotationSec > 0 && (
        <div className="tvp-progress" aria-hidden>
          <i key={event.id} style={{ animationDuration: `${rotationSec}s` }} />
        </div>
      )}
    </div>
  );
}

/** Shown in the hero when there are no events. */
function WelcomeCard({ departmentName }: { departmentName: string }) {
  return (
    <div className="tvp-event tvp-event--plain">
      <div className="tvp-welcome-crest"><img src={kuetCrest} alt="" /></div>
      <div className="tvp-event-info">
        <h3 className="tvp-event-title">Welcome to the {departmentName}</h3>
        <span className="tvp-rule" aria-hidden />
        <p className="tvp-event-desc">Khulna University of Engineering &amp; Technology</p>
      </div>
    </div>
  );
}

function formatEventDate(dateStr: string): string {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}
