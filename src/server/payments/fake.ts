import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PaymentProvider, PayStatus } from './types';

/**
 * Development and e2e provider (PAYMENTS_FAKE=1). A collection "succeeds"
 * a second after it starts, unless the phone number ends in 0000 (declined).
 * Webhooks are signed HMAC-SHA256(body, webhookSecret) in `x-fake-signature`.
 */
export const fakeProvider: PaymentProvider = {
  id: 'fake',
  label: 'Test payments',
  async requestCollection(_creds, req) {
    return { providerRef: `fake_${Date.now()}_${req.phone.endsWith('0000') ? 'fail' : 'ok'}`, status: 'pending' };
  },
  async checkStatus(_creds, _reference, providerRef) {
    if (!providerRef) return 'pending';
    const [, started, outcome] = providerRef.split('_');
    if (Date.now() - Number(started) < 1000) return 'pending';
    return (outcome === 'ok' ? 'successful' : 'failed') as PayStatus;
  },
  verifyWebhook(creds, rawBody, headers) {
    const sig = headers.get('x-fake-signature') ?? '';
    const expected = createHmac('sha256', creds.webhookSecret).update(rawBody).digest('hex');
    return sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  },
  parseWebhook(rawBody) {
    try {
      const body = JSON.parse(rawBody) as { reference?: string; status?: string; id?: string };
      if (!body.reference || !['pending', 'successful', 'failed'].includes(body.status ?? '')) return null;
      return { reference: body.reference, providerRef: body.id ?? null, status: body.status as PayStatus };
    } catch {
      return null;
    }
  },
  async testCredentials(creds) {
    if (!creds.apiKey.startsWith('test_')) throw new Error('Test keys start with test_');
  },
};
