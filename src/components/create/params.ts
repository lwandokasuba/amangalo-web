import { FORMATS, type Format } from '@/lib/models';
import { templateById } from '@/lib/templates';

export type CreateSearchParams = { format?: string; template?: string; venue?: string };

/** Turns /competitions/new?format=…&template=…&venue=… into CreateFlow props, dropping anything invalid. */
export function createFlowProps(searchParams: CreateSearchParams) {
  return {
    initialFormat: FORMATS.includes(searchParams.format as Format) ? (searchParams.format as Format) : undefined,
    initialTemplate: templateById(searchParams.template)?.id,
    venueId: searchParams.venue && /^[A-Za-z0-9]{10,40}$/.test(searchParams.venue) ? searchParams.venue : undefined,
  };
}
