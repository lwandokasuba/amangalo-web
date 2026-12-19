'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { Notice, Skeleton } from '@/components/ui/notice';
import { api, errorMessage } from '@/lib/client/api';
import { useApi } from '@/lib/client/useApi';
import type { Venue } from '@/lib/venues/types';

interface Accounts { current: string | null; accounts: { id: string; label: string; provider: string; venues: string[] }[] }

const providerName = (p: string | null) => (p === 'fake' ? 'Test payments' : 'pawaPay');

/**
 * MoMo setup (owners): connect the organisation's pawaPay account once, then
 * point each venue at it. Money goes straight to the venue; Amangalo holds none.
 */
export function MomoSetup({ venue }: { venue: Pick<Venue, 'id' | 'paymentsConnected' | 'paymentProvider'> }) {
  const router = useRouter();
  const { data, error, reload } = useApi<Accounts>(`/api/venues/${venue.id}/payments/accounts`);
  const [providers, setProviders] = useState<string[]>(['pawapay']);
  const [provider, setProvider] = useState<'pawapay' | 'fake'>('pawapay');
  const [apiKey, setApiKey] = useState('');
  const [secret, setSecret] = useState('');
  const [label, setLabel] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  useEffect(() => { api<{ providers: string[] }>(`/api/venues/${venue.id}/payments/connect`).then((r) => setProviders(r.providers)).catch(() => undefined); }, [venue.id]);

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      setMsg({ tone: 'success', text: ok });
      setAdding(false);
      await reload();
      router.refresh();
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  if (error) return <Notice tone="neutral">{error}</Notice>;
  if (!data) return <Skeleton className="h-24" />;
  const current = data.accounts.find((a) => a.id === data.current);

  return (
    <div className="space-y-4">
      <Notice tone="accent" title="Payments go straight to you">
        Deposits and memberships are paid by MTN, Airtel or Zamtel MoMo into <strong>your own</strong> pawaPay account. Amangalo never holds your money and takes no cut.
      </Notice>

      {venue.paymentsConnected ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-success/50 p-3">
          <span>Collecting into <strong>{current?.label ?? providerName(venue.paymentProvider)}</strong></span>
          <Button variant="danger" size="sm" loading={busy === 'off'} onClick={() => run('off', () => api(`/api/venues/${venue.id}/payments/connect`, { method: 'DELETE' }), 'This venue no longer takes MoMo. Cash still works.')}>Stop MoMo here</Button>
        </div>
      ) : <p className="text-sm text-fg-2">This venue takes cash only for now.</p>}

      {data.accounts.length ? (
        <section className="space-y-2">
          <h3 className="section-title">Your organisation’s MoMo accounts</h3>
          <ul className="divide-y divide-border rounded-md border border-border">
            {data.accounts.map((a) => (
              <li key={a.id} className="flex min-h-12 flex-wrap items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{a.label}</span>
                  <span className="block truncate text-xs text-fg-3">{providerName(a.provider)}{a.venues.length ? ` · used by ${a.venues.join(', ')}` : ''}</span>
                </span>
                {a.id === data.current ? <span className="text-xs font-semibold text-success">This venue</span> : (
                  <Button size="sm" variant="secondary" loading={busy === a.id} onClick={() => run(a.id, () => api(`/api/venues/${venue.id}/payments/accounts`, { body: { accountId: a.id } }), `Now collecting into ${a.label}.`)}>Use here</Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {adding || !data.accounts.length ? (
        <form className="space-y-3 rounded-md border border-border p-3" onSubmit={(e) => {
          e.preventDefault();
          void run('connect', () => api(`/api/venues/${venue.id}/payments/connect`, { body: { provider, apiKey: apiKey.trim(), webhookSecret: secret.trim() || apiKey.trim(), accountId: '', label: label.trim() } }), 'Connected. Players can now pay by MoMo.');
        }}>
          <h3 className="section-title">Connect a pawaPay account</h3>
          {providers.length > 1 ? (
            <Field label="Provider" htmlFor="prov"><Select id="prov" value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>{providers.map((p) => <option key={p} value={p}>{p === 'fake' ? 'Test payments (no real money)' : 'pawaPay'}</option>)}</Select></Field>
          ) : null}
          <Field label="Name it" htmlFor="acc-label" hint="So you can pick it for your other venues."><Input id="acc-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} placeholder="e.g. Main MoMo account" /></Field>
          <Field label="API token" htmlFor="key" hint={provider === 'pawapay' ? 'From your pawaPay dashboard. Prefix with “sandbox:” to use the sandbox.' : 'Any value starting with test_'}><Input id="key" value={apiKey} onChange={(e) => setApiKey(e.target.value)} autoComplete="off" /></Field>
          {provider === 'fake' ? <Field label="Webhook secret" htmlFor="sec"><Input id="sec" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" /></Field> : null}
          {provider === 'pawapay' ? (
            <p className="text-xs text-fg-3">
              In pawaPay, set the deposit callback URL to <span className="break-all font-mono text-fg-2">{typeof window !== 'undefined' ? window.location.origin : ''}/api/payments/webhook/pawapay</span>.
            </p>
          ) : null}
          <Button type="submit" loading={busy === 'connect'} disabled={apiKey.trim().length < 8}>Test and connect</Button>
        </form>
      ) : (
        <Button variant="secondary" onClick={() => setAdding(true)}>Connect another account</Button>
      )}
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </div>
  );
}
