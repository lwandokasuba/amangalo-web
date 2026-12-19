import type { Metadata } from 'next';
import { MyMatchesPage } from '@/components/home/MyMatchesPage';

export const metadata: Metadata = { title: 'Your matches', robots: { index: false } };

export default function MatchesPage() {
  return <MyMatchesPage />;
}
