import type { Metadata } from 'next';
import { NewVenueForm } from '@/components/venues/NewVenueForm';

export const metadata: Metadata = { title: 'List your venue', robots: { index: false } };

export default function NewVenuePage() {
  return (
    <div data-route-form="venue">
      <NewVenueForm />
    </div>
  );
}
