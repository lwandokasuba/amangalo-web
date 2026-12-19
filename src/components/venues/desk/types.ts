import type { DeskSummary, Role } from '@/lib/access';
import type { Booking, DayDoc, Venue } from '@/lib/venues/types';

export type DeskBooking = Omit<Booking, 'createdBy' | 'customerUid'>;
export interface DeskData {
  role: Role;
  day: DayDoc;
  bookings: DeskBooking[];
  requests: DeskBooking[];
  /** Totals for managers and owners; front desk staff get only the cash they took. */
  summary: DeskSummary;
}
export type DeskVenue = Venue;
