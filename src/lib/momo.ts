/**
 * Mobile-money (MoMo) payment states, shared by every "Pay by MoMo" screen:
 * which number to charge, waiting for the PIN, paid, failed, expired.
 * Pure: the component feeds it poll results and the clock.
 */
export type Network = 'mtn' | 'airtel' | 'zamtel';
export const NETWORK_LABEL: Record<Network, string> = { mtn: 'MTN', airtel: 'Airtel', zamtel: 'Zamtel' };

/** How long the network gives the payer to enter their PIN before we call it expired. */
export const PIN_WINDOW_MS = 2 * 60_000;
export const POLL_MS = 3_000;

export type MomoState =
  | { kind: 'enter' }
  | { kind: 'waiting'; paymentId: string; startedAt: number }
  | { kind: 'paid' }
  | { kind: 'failed' }
  | { kind: 'expired'; paymentId: string };

export type PollStatus = 'pending' | 'successful' | 'failed';

/** The next state after a poll (or a tick with no answer, `status` null). */
export function afterPoll(state: MomoState, status: PollStatus | null, now: number): MomoState {
  if (state.kind !== 'waiting' && state.kind !== 'expired') return state;
  if (status === 'successful') return { kind: 'paid' };
  if (status === 'failed') return { kind: 'failed' };
  if (state.kind === 'waiting' && now - state.startedAt > PIN_WINDOW_MS) return { kind: 'expired', paymentId: state.paymentId };
  return state;
}

/** Seconds left to enter the PIN, for the countdown. */
export function secondsLeft(state: MomoState, now: number): number {
  return state.kind === 'waiting' ? Math.max(0, Math.ceil((state.startedAt + PIN_WINDOW_MS - now) / 1000)) : 0;
}

/** A payment started on this phone, kept so a payer who leaves and comes back sees "still waiting". */
export interface PendingPayment { paymentId: string; startedAt: number; amount: number; what: string; href: string }

/** localStorage keys of payments in flight start with this. */
export const PENDING_PREFIX = 'ama.pay.';

/** A pending payment is worth resuming for 15 minutes; after that the network has settled it one way or the other. */
export const resumable = (p: PendingPayment | null, now: number): p is PendingPayment => !!p && now - p.startedAt < 15 * 60_000;
