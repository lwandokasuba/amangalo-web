import type { Metadata } from 'next';
import { ProfileClient } from '@/components/auth/ProfileClient';

export const metadata: Metadata = { title: 'Profile', robots: { index: false } };

export default function ProfilePage() {
  return <ProfileClient />;
}
