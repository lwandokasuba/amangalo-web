import { notFound, redirect } from 'next/navigation';
import { resolveVenueCode } from '@/server/venueRepo';

/** Short venue link, used on the QR poster at the venue. */
export default async function VenueShortLink({ params }: { params: { code: string } }) {
  const ref = await resolveVenueCode(params.code);
  if (!ref) notFound();
  redirect(`/venues/${ref.slug}`);
}
