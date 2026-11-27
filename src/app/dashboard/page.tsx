import type { Metadata } from 'next';
import { DashboardClient } from '@/components/auth/DashboardClient';

export const metadata: Metadata = { title: 'Your competitions', robots: { index: false } };

export default function DashboardPage() {
  return <DashboardClient />;
}
