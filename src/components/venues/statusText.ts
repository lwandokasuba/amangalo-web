import type { BookingStatus } from '@/lib/venues/types';

/** A booking's status in plain words, with the colour it shows in. */
export const STATUS_TEXT: Record<BookingStatus, { label: string; tone: 'neutral' | 'accent' | 'success' | 'warning' | 'live' }> = {
  pending: { label: 'Waiting for the venue', tone: 'accent' },
  awaiting_payment: { label: 'Pay deposit to confirm', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  completed: { label: 'Played', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'live' },
  no_show: { label: 'No-show', tone: 'live' },
  expired: { label: 'Expired', tone: 'neutral' },
  declined: { label: 'Declined', tone: 'live' },
};
