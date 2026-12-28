'use client';

import type { PollStatus } from '@/lib/momo';

/** Polls a venue's MoMo payment (the id is an unguessable UUID, so no sign-in is needed). */
export const pollVenuePayment = (venueId: string) => (paymentId: string): Promise<PollStatus> =>
  fetch(`/api/venues/${venueId}/payments/${paymentId}`, { cache: 'no-store' })
    .then((r) => r.json())
    .then((r: { status: PollStatus }) => r.status);
