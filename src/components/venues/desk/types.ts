import type { Booking, DayDoc, Venue } from '@/lib/venues/types';

export type DeskBooking = Omit<Booking, 'createdBy' | 'customerUid'>;
export interface DeskData {
  role: 'owner' | 'manager' | 'staff';
  day: DayDoc;
  bookings: DeskBooking[];
  requests: DeskBooking[];
}
export type DeskVenue = Venue;
