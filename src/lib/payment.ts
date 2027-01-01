import { apiClient } from './apiClient';
import { trackEvent } from './analytics';
import { idempotencyHeaders, newClientRequestId } from './idempotency';
import type { PaymentInitiateResponse, PaymentMethod } from './types';

// Only redirect customers to the payment companies' own sites. They use
// several addresses (sandbox., securepay., payment., pay., …) and change
// them, so the whole company domain is trusted, never a look-alike.
const PAYMENT_DOMAINS = ['sslcommerz.com', 'bkash.com', 'bka.sh', 'mynagad.com', 'stripe.com'];

export function trustedPaymentUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const { protocol, hostname } = new URL(raw);
    const trusted = PAYMENT_DOMAINS.some((d) => hostname === d || hostname.endsWith(`.${d}`));
    return protocol === 'https:' && trusted ? raw : null;
  } catch {
    return null;
  }
}

export type PaymentStart =
  | { kind: 'redirect'; url: string }
  | { kind: 'cash_pending' }
  | { kind: 'unavailable'; message: string };

/** Start payment. Never marks anything paid client-side: gateway webhook /
 *  operator cash-confirm on the backend is the only proof of payment. */
export async function startPayment(
  orderId: string,
  method: PaymentMethod,
  // One key per payment attempt (checkout holds it): a double-tap or
  // retry reuses it so the backend cannot open a second gateway
  // session for the same attempt. Sent as header AND body field.
  clientRequestId: string = newClientRequestId(),
): Promise<PaymentStart> {
  trackEvent('payment_start', { method });
  try {
    if (method === 'CASH') {
      await apiClient.post(
        '/v1/payments/cash-intent',
        { orderId, clientRequestId },
        { headers: idempotencyHeaders(clientRequestId) },
      );
      return { kind: 'cash_pending' };
    }
    const res = await apiClient.post<PaymentInitiateResponse>(
      '/v1/payments/initiate',
      { orderId, method, clientRequestId },
      { headers: idempotencyHeaders(clientRequestId) },
    );
    const url = trustedPaymentUrl(res.data.paymentUrl ?? res.data.url);
    if (url) return { kind: 'redirect', url };
    trackEvent('payment_fail', { method, reason: 'unavailable' });
    return {
      kind: 'unavailable',
      message: res.data.message || 'এই পেমেন্ট মাধ্যম এখন চালু নেই। দোকানে নগদে দিন, বা অন্য মাধ্যম বেছে নিন।',
    };
  } catch (err) {
    trackEvent('payment_fail', { method, reason: 'error' });
    throw err;
  }
}
