import { createClient } from '@supabase/supabase-js';
import {
  TV_DISPLAY_TIME_ZONE,
  getZonedDateKey,
  getDateKeyWeekday,
  isTvSnapshotV2,
  type TvSnapshotSection,
  type TvSnapshotV2,
} from '../../../shared/tv-display/domain';

// CMS Supabase — TV content, announcements, events, devices
const supabaseUrl =
  import.meta.env.NEXT_PUBLIC_CMS_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
  '';
const supabaseAnonKey =
  import.meta.env.NEXT_PUBLIC_CMS_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '⚠️ CMS Supabase not configured. Set NEXT_PUBLIC_CMS_SUPABASE_URL and NEXT_PUBLIC_CMS_SUPABASE_ANON_KEY in tv-player-app/.env.local or the root fallback environment.'
  );
}

export const isCmsSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const isLocalApiMode = (() => {
  try { return ['localhost', '127.0.0.1'].includes(new URL(import.meta.env.VITE_TV_APP_URL || supabaseUrl).hostname); }
  catch { return false; }
})();
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
);

// Main Supabase — routine_slots, rooms, courses, teachers (academic data)
const mainSupabaseUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL || '';
const mainSupabaseAnonKey = import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

if (!mainSupabaseUrl || !mainSupabaseAnonKey) {
  console.warn(
    '⚠️ Main Supabase not configured. Room schedule will not be available.'
  );
}

export const isMainSupabaseConfigured = Boolean(mainSupabaseUrl && mainSupabaseAnonKey);
export const mainSupabase = mainSupabaseUrl === supabaseUrl && mainSupabaseAnonKey === supabaseAnonKey
  ? supabase
  : createClient(
      mainSupabaseUrl || 'https://placeholder.supabase.co',
      mainSupabaseAnonKey || 'placeholder-anon-key',
    );

const tvAppBaseUrl = (
  import.meta.env.VITE_TV_APP_URL ||
  import.meta.env.NEXT_PUBLIC_APP_URL ||
  ''
).replace(/\/+$/, '');

export const isTvSnapshotApiConfigured = Boolean(tvAppBaseUrl);

export async function fetchTvSnapshotForTarget(
  target: string,
  sections?: TvSnapshotSection[],
  signal?: AbortSignal,
): Promise<TvSnapshotV2> {
  if (!tvAppBaseUrl) throw new Error('TV snapshot API URL is not configured.');
  const url = new URL('/api/tv-display/snapshot', `${tvAppBaseUrl}/`);
  url.searchParams.set('target', target);
  if (sections?.length) url.searchParams.set('include', sections.join(','));
  const response = await fetch(url, {
    signal,
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`TV snapshot request failed (${response.status}).`);
  }
  const value: unknown = await response.json();
  if (!isTvSnapshotV2(value) || value.target !== target) {
    throw new Error('TV snapshot response is invalid.');
  }
  return value;
}

// ── CMS TV Display Types (matching the existing tables) ──

export type TvAnnouncementType = 'notice' | 'class-test' | 'assignment' | 'lab-test' | 'quiz' | 'event' | 'other';
export type TvAnnouncementPriority = 'low' | 'medium' | 'high';
export type TvTarget = string; // dynamic: 'all' | 'TV1' | 'TV2' | 'TV3' | ...

export interface CmsTvDevice {
  id: string;
  name: string;
  label: string | null;
  location: string | null;
  is_active: boolean;
  show_room_schedule: boolean;
  created_at: string;
  updated_at: string;
}

const TV_DEVICE_PUBLIC_COLUMNS =
  'id,name,label,location,is_active,show_room_schedule,created_at,updated_at';

export interface CmsTvAnnouncement {
  id: string;
  title: string;
  content: string;
  type: TvAnnouncementType;
  course_code: string | null;
  priority: TvAnnouncementPriority;
  scheduled_date: string | null;
  target: TvTarget;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CmsTvTicker {
  id: string;
  label: string;
  text: string;
  type: TvAnnouncementType;
  course_code: string | null;
  announcement_id: string | null;
  target: TvTarget;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface CmsTvEvent {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  image_url: string | null;
  speaker_name: string | null;
  speaker_image_url: string | null;
  event_date: string | null;
  event_time: string | null;
  location: string | null;
  badge_text: string | null;
  target: TvTarget;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface CmsTvSetting {
  id: string;
  key: string;
  value: string;
  updated_at: string;
}

export interface TvDisplayData {
  announcements: CmsTvAnnouncement[];
  ticker: CmsTvTicker[];
  events: CmsTvEvent[];
  settings: Record<string, string>;
}

/**
 * Fetch TV display data filtered by target.
 * Returns content where target matches the given value OR 'all'.
 */
export async function fetchTvDisplayDataForTarget(target: TvTarget): Promise<TvDisplayData> {
  if (!isCmsSupabaseConfigured) throw new Error('CMS Supabase is not configured.');
  const [announcementsRes, tickerRes, settingsRes, eventsRes] = await Promise.all([
    supabase
      .from('cms_tv_announcements')
      .select('*')
      .eq('is_active', true)
      .in('target', [target, 'all'])
      .order('priority', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('cms_tv_ticker')
      .select('*')
      .eq('is_active', true)
      .in('target', [target, 'all'])
      .order('sort_order', { ascending: true }),
    supabase
      .from('cms_tv_settings')
      .select('*'),
    supabase
      .from('cms_tv_events')
      .select('*')
      .eq('is_active', true)
      .in('target', [target, 'all'])
      .order('display_order', { ascending: true }),
  ]);

  if (announcementsRes.error || tickerRes.error || settingsRes.error || eventsRes.error) {
    throw new Error(
      announcementsRes.error?.message ||
      tickerRes.error?.message ||
      settingsRes.error?.message ||
      eventsRes.error?.message ||
      'Failed to fetch TV display data'
    );
  }

  const settings: Record<string, string> = {};
  (settingsRes.data as CmsTvSetting[] | null)?.forEach((row) => {
    settings[row.key] = row.value;
  });

  return {
    announcements: (announcementsRes.data as CmsTvAnnouncement[]) || [],
    ticker: (tickerRes.data as CmsTvTicker[]) || [],
    events: (eventsRes.data as CmsTvEvent[]) || [],
    settings,
  };
}

/**
 * Fetch all TV display data (for control page overview).
 */
export async function fetchAllTvDisplayData(): Promise<TvDisplayData> {
  if (tvAppBaseUrl) {
    const snapshot = await fetchTvSnapshotForTarget('all', ['announcements', 'ticker', 'events', 'settings']);
    if (snapshot.errors && Object.keys(snapshot.errors).length > 0) {
      throw new Error(`TV content is unavailable: ${Object.keys(snapshot.errors).join(', ')}`);
    }
    return {
      announcements: (snapshot.content?.announcements ?? []) as CmsTvAnnouncement[],
      ticker: (snapshot.content?.ticker ?? []) as CmsTvTicker[],
      events: (snapshot.content?.events ?? []) as CmsTvEvent[],
      settings: snapshot.content?.settings ?? {},
    };
  }
  if (!isCmsSupabaseConfigured) throw new Error('CMS Supabase is not configured.');
  const [announcementsRes, tickerRes, settingsRes, eventsRes] = await Promise.all([
    supabase
      .from('cms_tv_announcements')
      .select('*')
      .eq('is_active', true)
      .order('priority', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('cms_tv_ticker')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('cms_tv_settings')
      .select('*'),
    supabase
      .from('cms_tv_events')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true }),
  ]);

  if (announcementsRes.error || tickerRes.error || settingsRes.error || eventsRes.error) {
    throw new Error(
      announcementsRes.error?.message ||
      tickerRes.error?.message ||
      settingsRes.error?.message ||
      eventsRes.error?.message ||
      'Failed to fetch TV display data'
    );
  }

  const settings: Record<string, string> = {};
  (settingsRes.data as CmsTvSetting[] | null)?.forEach((row) => {
    settings[row.key] = row.value;
  });

  return {
    announcements: (announcementsRes.data as CmsTvAnnouncement[]) || [],
    ticker: (tickerRes.data as CmsTvTicker[]) || [],
    events: (eventsRes.data as CmsTvEvent[]) || [],
    settings,
  };
}

/**
 * Fetch all active TV devices from the database.
 */
export async function fetchActiveDevices(): Promise<CmsTvDevice[]> {
  if (tvAppBaseUrl) {
    const response = await fetch(`${tvAppBaseUrl}/api/tv-display/devices`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`TV device request failed (${response.status}).`);
    return await response.json() as CmsTvDevice[];
  }
  if (!isCmsSupabaseConfigured) throw new Error('CMS Supabase is not configured.');
  const { data, error } = await supabase
    .from('cms_tv_devices')
    .select(TV_DEVICE_PUBLIC_COLUMNS)
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (error) throw new Error(error.message || 'Failed to fetch active TV devices');
  return (data as CmsTvDevice[]) || [];
}

/**
 * Fetch device settings for a specific TV target.
 */
export async function fetchDeviceByName(name: string): Promise<CmsTvDevice | null> {
  if (tvAppBaseUrl) {
    const url = new URL('/api/tv-display/devices', `${tvAppBaseUrl}/`);
    url.searchParams.set('name', name);
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`TV device request failed (${response.status}).`);
    return await response.json() as CmsTvDevice | null;
  }
  if (!isCmsSupabaseConfigured) throw new Error('CMS Supabase is not configured.');
  const { data, error } = await supabase
    .from('cms_tv_devices')
    .select(TV_DEVICE_PUBLIC_COLUMNS)
    .eq('name', name)
    .single();

  if (error) {
    throw new Error(error.message || 'Failed to fetch TV device');
  }

  return (data as CmsTvDevice) || null;
}

// ── Routine Slot Types (from main Supabase database) ──

export interface RoutineSlotWithDetails {
  id: string;
  offering_id: string;
  room_number: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  section: string | null;
  valid_from: string | null;
  valid_until: string | null;
  created_at: string;
  course_offerings: {
    id: string;
    term: string;
    session: string;
    batch: string | null;
    courses: { code: string; title: string; credit: number; course_type: string };
    teachers: { full_name: string; teacher_uid: string };
  };
  rooms: { room_number: string; room_type: string | null };
}

/**
 * Fetch today's routine slots from the main database.
 * Filters by day_of_week and valid_from/valid_until date range.
 */
export async function fetchTodayRoutineSlots(): Promise<RoutineSlotWithDetails[]> {
  if (!isMainSupabaseConfigured) return [];

  const todayStr = getZonedDateKey(new Date(), TV_DISPLAY_TIME_ZONE);
  const dayOfWeek = getDateKeyWeekday(todayStr);

  const { data, error } = await mainSupabase
    .from('routine_slots')
    .select(`
      *,
      course_offerings!inner (
        id, term, session, batch,
        courses ( code, title, credit, course_type ),
        teachers ( full_name, teacher_uid )
      ),
      rooms ( room_number, room_type )
    `)
    .eq('day_of_week', dayOfWeek)
    .or(`valid_from.is.null,valid_from.lte.${todayStr}`)
    .or(`valid_until.is.null,valid_until.gte.${todayStr}`)
    .order('start_time', { ascending: true });

  if (error) {
    throw new Error(error.message || 'Failed to fetch routine slots');
  }

  return (data as RoutineSlotWithDetails[]) || [];
}
