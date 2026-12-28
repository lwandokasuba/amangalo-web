import type { Metadata } from 'next';
import { OrganiseList } from '@/components/organise/OrganiseList';

export const metadata: Metadata = { title: 'Organising', robots: { index: false } };

export default function OrganisePage() {
  return <OrganiseList />;
}
