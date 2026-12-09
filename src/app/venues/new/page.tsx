import type { Metadata } from 'next';
import { NewVenueForm } from '@/components/venues/NewVenueForm';

export const metadata: Metadata = { title: 'List your venue' };

export default function NewVenuePage() {
  return <NewVenueForm />;
}
