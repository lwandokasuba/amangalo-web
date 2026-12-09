import { PaymentError, type Network, type PaymentProvider, type PayStatus } from './types';

/**
 * pawaPay Merchant API v2 (https://docs.pawapay.io/v2). Each venue uses its own
 * pawaPay account, so deposits settle to the venue, not to Amangalo.
 *
 * Callbacks are only used to learn which deposit changed; the outcome always
 * comes from GET /v2/deposits/{id} with the venue's own token, as pawaPay
 * recommends. A forged callback can't confirm a booking.
 */
const PROVIDER_CODE: Record<Network, string> = {
  mtn: 'MTN_MOMO_ZMB',
  airtel: 'AIRTEL_OAPI_ZMB',
  zamtel: 'ZAMTEL_ZMB',
};

function baseUrl(apiKey: string) {
  // Sandbox and production use different tokens; the venue picks by key prefix "sandbox:".
  return apiKey.startsWith('sandbox:') ? 'https://api.sandbox.pawapay.io' : 'https://api.pawapay.io';
}

function token(apiKey: string) {
  return apiKey.replace(/^sandbox:/, '');
}

async function call(apiKey: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${baseUrl(apiKey)}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token(apiKey)}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    cache: 'no-store',
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) throw new PaymentError('pawaPay rejected the API token.');
  return { res, body: body as Record<string, unknown> };
}

function mapStatus(s: unknown): PayStatus {
  if (s === 'COMPLETED') return 'successful';
  if (s === 'FAILED' || s === 'REJECTED') return 'failed';
  return 'pending';
}

export const pawapayProvider: PaymentProvider = {
  id: 'pawapay',
  label: 'pawaPay (MTN, Airtel, Zamtel)',
  async requestCollection(creds, req) {
    const { res, body } = await call(creds.apiKey, '/v2/deposits', {
      method: 'POST',
      body: JSON.stringify({
        depositId: req.reference,
        amount: req.amount.toFixed(2),
        currency: 'ZMW',
        payer: { type: 'MMO', accountDetails: { phoneNumber: req.phone, provider: PROVIDER_CODE[req.network] } },
        clientReferenceId: req.reference,
        customerMessage: req.description.replace(/[^a-zA-Z0-9 ]/g, '').slice(0, 22).padEnd(4, ' '),
      }),
    });
    if (res.status >= 500) return { providerRef: req.reference, status: 'pending' }; // may still exist; poll
    if (body.status === 'REJECTED') {
      const reason = (body.failureReason as { failureMessage?: string } | undefined)?.failureMessage;
      throw new PaymentError(reason ?? 'The payment was rejected. Check the number and network.');
    }
    return { providerRef: req.reference, status: 'pending' };
  },
  async checkStatus(creds, reference) {
    const { body } = await call(creds.apiKey, `/v2/deposits/${encodeURIComponent(reference)}`);
    if (body.status !== 'FOUND') return 'pending';
    return mapStatus((body.data as { status?: string } | undefined)?.status);
  },
  verifyWebhook() {
    // Authenticity comes from re-querying the deposit (see checkStatus), not the body.
    return true;
  },
  parseWebhook(rawBody) {
    try {
      const body = JSON.parse(rawBody) as { depositId?: string; status?: string };
      if (!body.depositId) return null;
      return { reference: body.depositId, providerRef: body.depositId, status: mapStatus(body.status) };
    } catch {
      return null;
    }
  },
  async testCredentials(creds) {
    const { res } = await call(creds.apiKey, '/v2/deposits/00000000-0000-4000-8000-000000000000');
    if (!res.ok && res.status !== 404) throw new PaymentError(`pawaPay returned ${res.status}.`);
  },
};
