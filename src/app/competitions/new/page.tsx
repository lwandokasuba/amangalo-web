import type { Metadata } from 'next';
import { CreateFlow } from '@/components/create/CreateFlow';
import { FORMATS, type Format } from '@/lib/models';
import { templateById } from '@/lib/templates';

export const metadata: Metadata = { title: 'Create a competition' };

export default function NewCompetitionPage({ searchParams }: { searchParams: { format?: string; template?: string } }) {
  const format = FORMATS.includes(searchParams.format as Format) ? (searchParams.format as Format) : undefined;
  const template = templateById(searchParams.template)?.id;
  return <CreateFlow initialFormat={format} initialTemplate={template} />;
}
