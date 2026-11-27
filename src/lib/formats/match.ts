import type { Bracket, Match } from '../models';

export function blankMatch(
  id: string,
  round: number,
  position: number,
  bracket: Bracket,
  label: string,
): Match {
  return {
    id,
    round,
    position,
    bracket,
    label,
    homeId: null,
    awayId: null,
    homeScore: null,
    awayScore: null,
    winnerId: null,
    loserId: null,
    status: 'pending',
    homeDead: false,
    awayDead: false,
    homeFrom: null,
    awayFrom: null,
    nextMatchId: null,
    nextSlot: null,
    loserNextMatchId: null,
    loserNextSlot: null,
    resetOf: null,
    reportedBy: null,
    reportedAt: null,
    reportedWinnerId: null,
    pendingFor: [],
    confirmDeadline: null,
    disputeNote: null,
    scheduledAt: null,
    venue: null,
    history: [],
  };
}

export class ResultError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResultError';
  }
}

export interface ResultInput {
  homeScore: number;
  awayScore: number;
  /** Required in knockout formats when scores are level (e.g. decided on penalties). */
  winnerId?: string | null;
}
