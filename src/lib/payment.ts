import { apiClient } from './apiClient';
import type { PaymentInitiateResponse, PaymentMethod } from './types';

// Only redirect customers to known payment-gateway origins.
const TRUSTED_PAYMENT_ORIGINS = new Set([
  'https://sandbox.sslcommerz.com',
  'https://securepay.sslcommerz.com',
  'https://checkout.stripe.com',
  'https://sandbox.pay.bka.sh',
  'https://pay.bka.sh',
  'https://sandbox.mynagad.com',
  'https://payment.mynagad.com',
]);

export function trustedPaymentUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && TRUSTED_PAYMENT_ORIGINS.has(url.origin) ? raw : null;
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
export async function startPayment(orderId: string, method: PaymentMethod): Promise<PaymentStart> {
  if (method === 'CASH') {
    await apiClient.post('/v1/payments/cash-intent', { orderId });
    return { kind: 'cash_pending' };
  }
  const res = await apiClient.post<PaymentInitiateResponse>('/v1/payments/initiate', { orderId, method });
  const url = trustedPaymentUrl(res.data.paymentUrl ?? res.data.url);
  if (url) return { kind: 'redirect', url };
  return {
    kind: 'unavailable',
    message: res.data.message || 'এই পেমেন্ট মাধ্যম এখন চালু নেই। দোকানে নগদে দিন, বা অন্য মাধ্যম বেছে নিন।',
  };
}
