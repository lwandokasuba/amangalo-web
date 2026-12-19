import type { Metadata } from 'next';
import { PlayingHome } from '@/components/home/PlayingHome';

export const metadata: Metadata = { title: 'Home', robots: { index: false } };

export default function DashboardPage() {
  return <PlayingHome />;
}
