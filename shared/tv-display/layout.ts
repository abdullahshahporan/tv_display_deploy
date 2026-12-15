import { clampSetting } from './domain';

export const TV_DEFAULT_LAYOUT = {
  events_flex: 56, schedule_flex: 44, current_flex: 52, upcoming_flex: 48,
  ticker_height: 66, headlines_height: 66, breaking_height: 88,
};

export function resolveTvLayout(settings: Record<string, string>, target: string) {
  const read = (key: keyof typeof TV_DEFAULT_LAYOUT, min: number, max: number) =>
    clampSetting(settings[`${key}_${target}`] ?? settings[`${key}_all`], TV_DEFAULT_LAYOUT[key], min, max);
  return {
    events_flex: read('events_flex', 20, 90), schedule_flex: read('schedule_flex', 10, 80),
    current_flex: read('current_flex', 20, 80), upcoming_flex: read('upcoming_flex', 20, 80),
    ticker_height: read('ticker_height', 20, 80), headlines_height: read('headlines_height', 20, 80),
    breaking_height: read('breaking_height', 30, 120),
  };
}
