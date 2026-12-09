import { CreateRouteForm } from '@/components/create/CreateFlow';
import { createFlowProps, type CreateSearchParams } from '@/components/create/params';

/** In-app navigation to /competitions/new: a sheet on phones, a page on desktop. A direct visit gets the page itself. */
export default function NewCompetitionModal({ searchParams }: { searchParams: CreateSearchParams }) {
  return <CreateRouteForm {...createFlowProps(searchParams)} />;
}
