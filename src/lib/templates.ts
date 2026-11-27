import { DEFAULT_SETTINGS, type Format, type Settings } from './models';

export interface Template {
  id: string;
  title: string;
  description: string;
  format: Format;
  icon: 'football' | 'school' | 'trophy' | 'circle' | 'gamepad' | 'crown' | 'hand' | 'dice';
  settings: Partial<Settings>;
  namePlaceholder: string;
}

/** Presets for competitions people actually run in Zambia. */
export const TEMPLATES: Template[] = [
  {
    id: 'five-a-side',
    title: '5-a-side league',
    description: 'Weekend social league, 3 points a win',
    format: 'round_robin',
    icon: 'football',
    settings: { points: { win: 3, draw: 1, loss: 0 }, scoreLabel: 'Goals' },
    namePlaceholder: 'Kabulonga Sunday 5-a-side',
  },
  {
    id: 'sports-day',
    title: 'Inter-house sports day',
    description: 'Houses collect points across events',
    format: 'leaderboard',
    icon: 'school',
    settings: { sort: 'highest', aggregate: 'total', scoreLabel: 'Points' },
    namePlaceholder: 'Munali Secondary Sports Day',
  },
  {
    id: 'church-knockout',
    title: 'Church or company knockout',
    description: 'One-day football cup with a third-place playoff',
    format: 'single_elim',
    icon: 'trophy',
    settings: { thirdPlace: true, scoreLabel: 'Goals' },
    namePlaceholder: 'Easter Cup 2026',
  },
  {
    id: 'pool',
    title: 'Pool knockout',
    description: 'Frames decide it; lounge or bar night',
    format: 'single_elim',
    icon: 'circle',
    settings: { scoreLabel: 'Frames' },
    namePlaceholder: 'Friday Pool Night',
  },
  {
    id: 'efootball',
    title: 'eFootball / EA FC',
    description: 'Double elimination, players report their own scores',
    format: 'double_elim',
    icon: 'gamepad',
    settings: { reporting: 'players', grandFinalReset: true, scoreLabel: 'Goals' },
    namePlaceholder: 'Lusaka FC Masters',
  },
  {
    id: 'chess',
    title: 'Chess round-robin',
    description: '1 for a win, ½ for a draw',
    format: 'round_robin',
    icon: 'crown',
    settings: { points: { win: 1, draw: 0.5, loss: 0 }, tiebreakers: ['points', 'h2h', 'wins'], scoreLabel: 'Points' },
    namePlaceholder: 'Club Championship',
  },
  {
    id: 'netball',
    title: 'Netball league',
    description: 'Home and away, goal difference tiebreak',
    format: 'round_robin',
    icon: 'hand',
    settings: { legs: 2, points: { win: 2, draw: 1, loss: 0 }, scoreLabel: 'Goals' },
    namePlaceholder: 'Copperbelt Netball League',
  },
  {
    id: 'ladder',
    title: 'Ludo / draughts ladder',
    description: 'Running points total, play whenever',
    format: 'leaderboard',
    icon: 'dice',
    settings: { sort: 'highest', aggregate: 'total', reporting: 'players', scoreLabel: 'Points' },
    namePlaceholder: 'Office Ludo Ladder',
  },
];

export function templateById(id: string | null | undefined): Template | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

export function settingsFor(format: Format, templateId?: string | null, overrides?: Partial<Settings>): Settings {
  const t = templateById(templateId);
  const base: Settings = { ...DEFAULT_SETTINGS };
  if (format === 'leaderboard') base.scoreLabel = 'Points';
  return { ...base, ...(t && t.format === format ? t.settings : {}), ...overrides };
}
