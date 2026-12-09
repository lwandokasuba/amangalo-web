export type Network = 'mtn' | 'airtel' | 'zamtel';
export type PayStatus = 'pending' | 'successful' | 'failed';
export type ProviderId = 'pawapay' | 'fake';

export interface ProviderCreds {
  apiKey: string;
  webhookSecret: string;
  accountId: string;
}

export interface CollectionRequest {
  /** Our payment id; also the provider reference so webhooks map back. */
  reference: string;
  amount: number;
  /** International digits, e.g. 260977123456. */
  phone: string;
  network: Network;
  description: string;
  callbackUrl: string;
}

export interface WebhookEvent {
  reference: string;
  providerRef: string | null;
  status: PayStatus;
}

export interface PaymentProvider {
  id: ProviderId;
  label: string;
  /** Starts a USSD/push prompt on the customer's phone. */
  requestCollection(creds: ProviderCreds, req: CollectionRequest): Promise<{ providerRef: string | null; status: PayStatus }>;
  checkStatus(creds: ProviderCreds, reference: string, providerRef: string | null): Promise<PayStatus>;
  /** True if the webhook body was signed with the venue's secret. */
  verifyWebhook(creds: ProviderCreds, rawBody: string, headers: Headers): boolean;
  parseWebhook(rawBody: string): WebhookEvent | null;
  /** Throws if the credentials don't work. */
  testCredentials(creds: ProviderCreds): Promise<void>;
}

export class PaymentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentError';
  }
}
