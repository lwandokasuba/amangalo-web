import type { Metadata } from 'next';
import { MyBookingsPage } from '@/components/venues/MyBookingsPage';

export const metadata: Metadata = { title: 'Your bookings', robots: { index: false } };

export default function BookingsPage() {
  return <MyBookingsPage />;
}
