import type { Metadata } from 'next';
import { SegmentedLinks } from '@/components/ui/segmented';
import { MomoSetup } from '@/components/venues/money/MomoSetup';
import { MoneyView } from '@/components/venues/money/MoneyView';
import { MONEY_TAB_LABEL, MONEY_TABS, type MoneyTab } from '@/components/venues/money/tabs';
import { availableProviders } from '@/server/payments';
import { venueForPage } from '@/server/venuePage';

export const metadata: Metadata = { title: 'Money', robots: { index: false } };
export const dynamic = 'force-dynamic';

/** Money (managers and owners): Today, Owed, Received, and MoMo setup. The API checks the role. */
export default async function MoneyPage({ params, searchParams }: { params: { slug: string }; searchParams: { tab?: string } }) {
  const venue = await venueForPage(params.slug);
  const tab: MoneyTab = (MONEY_TABS as readonly string[]).includes(searchParams.tab ?? '') ? (searchParams.tab as MoneyTab) : 'today';
  return (
    <div className="space-y-4">
      <header>
        <p className="text-xs font-medium text-fg-3">{venue.name}</p>
        <h1 className="page-title">Money</h1>
      </header>
      <SegmentedLinks label="Money" items={MONEY_TABS.map((t) => ({ href: `?tab=${t}`, label: MONEY_TAB_LABEL[t], active: t === tab }))} />
      {tab === 'setup' ? (
        <MomoSetup venue={{ id: venue.id, paymentsConnected: venue.paymentsConnected, paymentProvider: venue.paymentProvider }} providers={availableProviders()} />
      ) : (
        <MoneyView venueId={venue.id} venueName={venue.name} tab={tab} />
      )}
    </div>
  );
}
