export type MediaFit = 'contain' | 'cover' | 'fill';

export function mediaPresentation(event: { media_fit?: string | null; media_scale?: number | null }) {
  const fit: MediaFit = event.media_fit === 'cover' || event.media_fit === 'fill' ? event.media_fit : 'contain';
  const value = Number(event.media_scale ?? 100);
  return { fit, scale: Number.isFinite(value) ? Math.min(100, Math.max(50, value)) : 100 };
}

export const LAYOUT_KEYS = ['events_flex', 'schedule_flex', 'current_flex', 'upcoming_flex', 'ticker_height', 'headlines_height', 'breaking_height'] as const;

export function layoutOverrideKeys(settings: Record<string, string>): string[] {
  return Object.keys(settings).filter(key => LAYOUT_KEYS.some(prefix => key.startsWith(`${prefix}_`) && key !== `${prefix}_all`));
}
