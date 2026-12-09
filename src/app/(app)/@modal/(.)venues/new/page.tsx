import { NewVenueDialog } from '@/components/venues/NewVenueForm';

/** In-app navigation to /venues/new opens the form as a dialog; a direct visit gets the full page. */
export default function NewVenueModal() {
  return <NewVenueDialog />;
}
