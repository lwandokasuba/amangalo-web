import type { Metadata } from 'next';
import { CreateFlow } from '@/components/create/CreateFlow';
import { createFlowProps, type CreateSearchParams } from '@/components/create/params';

export const metadata: Metadata = { title: 'Create a competition', robots: { index: false } };

export default function NewCompetitionPage({ searchParams }: { searchParams: CreateSearchParams }) {
  return (
    <div data-route-form="competition">
      <CreateFlow {...createFlowProps(searchParams)} />
    </div>
  );
}
