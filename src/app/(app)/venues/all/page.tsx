import type { Metadata } from 'next';
import { AllVenues } from '@/components/venues/AllVenues';

export const metadata: Metadata = { title: 'All venues', robots: { index: false } };

export default function AllVenuesPage() {
  return <AllVenues />;
}
