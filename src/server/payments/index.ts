import 'server-only';
import { fakeProvider } from './fake';
import { pawapayProvider } from './pawapay';
import type { PaymentProvider, ProviderId } from './types';

export * from './types';

export function providerFor(id: ProviderId | null | undefined): PaymentProvider | null {
  if (id === 'pawapay') return pawapayProvider;
  if (id === 'fake' && (process.env.PAYMENTS_FAKE === '1' || process.env.NODE_ENV !== 'production')) return fakeProvider;
  return null;
}

/** Providers a venue may connect in this environment. */
export function availableProviders(): ProviderId[] {
  return process.env.PAYMENTS_FAKE === '1' || process.env.NODE_ENV !== 'production' ? ['pawapay', 'fake'] : ['pawapay'];
}
