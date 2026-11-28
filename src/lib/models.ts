/**
 * Shared domain types. Timestamps are epoch milliseconds so the same shapes
 * serialise cleanly through React Server Components and `unstable_cache`.
 */

export const FORMATS = ['round_robin', 'single_elim', 'double_elim', 'leaderboard'] as const;
export type Format = (typeof FORMATS)[number];

export type CompetitionStatus = 'draft' | 'active' | 'completed';
export type Visibility = 'public' | 'unlisted';
export type Registration = 'closed' | 'open' | 'approval';
export type Tiebreaker = 'points' | 'gd' | 'gf' | 'wins' | 'h2h';

export interface Settings {
  points: { win: number; draw: number; loss: number };
  tiebreakers: Tiebreaker[];
  legs: 1 | 2;
  thirdPlace: boolean;
  grandFinalReset: boolean;
  /** Leaderboard: does a higher or lower value rank first? */
  sort: 'highest' | 'lowest';
  /** Leaderboard: rank by each participant's best entry or the sum of entries. */
  aggregate: 'best' | 'total';
  /** Who may enter results: only organizers, or players with opponent confirmation. */
  reporting: 'organizer' | 'players';
  entryFee: { amount: number; currency: 'ZMW'; payTo: string } | null;
  /** What a score counts, e.g. "Goals", "Frames", "Points". */
  scoreLabel: string;
}

export interface StandingRow {
  participantId: string;
  name: string;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  /** Most recent last. */
  form: ('W' | 'D' | 'L')[];
}

export interface LeaderRow {
  participantId: string;
  name: string;
  /** null when the participant has no entries yet. */
  rank: number | null;
  value: number | null;
  attempts: number;
}

export interface Competition {
  id: string;
  slug: string;
  joinCode: string;
  name: string;
  description: string;
  templateId: string | null;
  format: Format;
  status: CompetitionStatus;
  visibility: Visibility;
  registration: Registration;
  ownerId: string;
  ownerName: string;
  ownerIsAnonymous: boolean;
  adminIds: string[];
  settings: Settings;
  standings: StandingRow[];
  leaderboard: LeaderRow[];
  participantCount: number;
  followerCount: number;
  liveCount: number;
  /** Reported + disputed matches waiting on an organizer or opponent. */
  attentionCount: number;
  summary: { championId: string | null; championName: string | null; finishedAt: number | null };
  /** Venue the competition is played at (fixtures can be auto-scheduled into its courts). */
  venueId?: string | null;
  venueName?: string | null;
  venueSlug?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface Participant {
  id: string;
  name: string;
  seed: number;
  userId: string | null;
  claimedAt: number | null;
  paid: boolean;
  /** Joined through an "approval" registration and not yet accepted. */
  pending: boolean;
  /** Poster colour chosen by an organiser (a palette key); otherwise derived from the id. */
  kit?: string | null;
  createdAt: number;
}

export type Bracket = 'winners' | 'losers' | 'grand_final' | 'third_place' | null;

/**
 * - pending: waiting for one or both participants from earlier matches
 * - scheduled: both participants known, not started
 * - live: in progress (live score in RTDB)
 * - reported: a player reported a score, waiting for the opponent
 * - disputed: the opponent disputed a reported score
 * - confirmed: final
 * - bye: one participant advances without playing
 * - void: will never be played (e.g. an unused grand-final reset)
 */
export type MatchStatus =
  | 'pending'
  | 'scheduled'
  | 'live'
  | 'reported'
  | 'disputed'
  | 'confirmed'
  | 'bye'
  | 'void';

export type Slot = 'home' | 'away';

export interface MatchSource {
  kind: 'winner' | 'loser';
  matchId: string;
}

export interface HistoryEntry {
  at: number;
  by: string | null;
  byName: string;
  action: 'entered' | 'reported' | 'confirmed' | 'disputed' | 'auto_confirmed' | 'edited' | 'live';
  homeScore: number | null;
  awayScore: number | null;
  note?: string;
}

export interface Match {
  id: string;
  round: number;
  position: number;
  bracket: Bracket;
  label: string;
  homeId: string | null;
  awayId: string | null;
  homeScore: number | null;
  awayScore: number | null;
  winnerId: string | null;
  loserId: string | null;
  status: MatchStatus;
  /** Structural: this slot will never be filled (a bye propagates through it). */
  homeDead: boolean;
  awayDead: boolean;
  homeFrom: MatchSource | null;
  awayFrom: MatchSource | null;
  nextMatchId: string | null;
  nextSlot: Slot | null;
  loserNextMatchId: string | null;
  loserNextSlot: Slot | null;
  /** Grand-final reset: id of the first grand final this match may replay. */
  resetOf: string | null;
  reportedBy: string | null;
  reportedAt: number | null;
  /** Knockout ties: who the reporter says went through. */
  reportedWinnerId: string | null;
  /** User ids that should confirm a reported result (used for "Needs you"). */
  pendingFor: string[];
  confirmDeadline: number | null;
  disputeNote: string | null;
  scheduledAt: number | null;
  venue: string | null;
  /** Set when the match holds a slot on a venue's court. */
  venueId?: string | null;
  courtId?: string | null;
  slotDate?: string | null;
  endAt?: number | null;
  /** Team bookings the match is played in, instead of a separate fixture slot. */
  hostBookingIds?: string[] | null;
  history: HistoryEntry[];
}

export interface ScoreEntry {
  id: string;
  participantId: string;
  value: number;
  note: string;
  submittedBy: string | null;
  createdAt: number;
}

export const FORMAT_LABEL: Record<Format, string> = {
  round_robin: 'League',
  single_elim: 'Knockout',
  double_elim: 'Double elimination',
  leaderboard: 'Leaderboard',
};

export const FORMAT_DESCRIPTION: Record<Format, string> = {
  round_robin: 'Everyone plays everyone. Points table decides the winner.',
  single_elim: 'Lose once and you are out. Fast and dramatic.',
  double_elim: 'Two lives: a losers bracket gives everyone a second chance.',
  leaderboard: 'Players post scores; best or total ranks highest.',
};

export const DEFAULT_SETTINGS: Settings = {
  points: { win: 3, draw: 1, loss: 0 },
  tiebreakers: ['points', 'gd', 'gf', 'h2h'],
  legs: 1,
  thirdPlace: false,
  grandFinalReset: true,
  sort: 'highest',
  aggregate: 'best',
  reporting: 'organizer',
  entryFee: null,
  scoreLabel: 'Score',
};

/** Limits keep Firestore transactions (500 writes, reads of all matches) safe. */
export const LIMITS = {
  maxParticipants: 256,
  maxRoundRobinParticipants: 30,
  minParticipants: 2,
  nameMax: 60,
  participantNameMax: 40,
  historyMax: 10,
};

export const FINAL_STATUSES: MatchStatus[] = ['confirmed', 'bye', 'void'];

export function isFinal(m: Pick<Match, 'status'>): boolean {
  return FINAL_STATUSES.includes(m.status);
}

export function isPlayable(m: Match): boolean {
  return m.homeId != null && m.awayId != null && !isFinal(m);
}
