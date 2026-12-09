import type { Metadata } from 'next';
import { BookingPage } from '@/components/venues/BookingPage';

export const metadata: Metadata = { title: 'Your booking', robots: { index: false } };

export default function Booking({ params }: { params: { token: string } }) {
  return <BookingPage token={params.token} />;
}
