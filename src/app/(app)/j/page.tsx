import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { JoinCodeForm } from '@/components/home/JoinCodeForm';

export const metadata: Metadata = { title: 'Join with a code', robots: { index: false } };

export default function JoinCodePage({ searchParams }: { searchParams: { code?: string } }) {
  const code = searchParams.code?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code) redirect(`/j/${code}`);
  return (
    <div className="mx-auto max-w-sm space-y-4 pt-6">
      <h1 className="font-display text-xl font-bold tracking-tight">Join with a code</h1>
      <p className="text-sm text-fg-2">Ask the organizer for the 6-letter code.</p>
      <JoinCodeForm />
    </div>
  );
}
