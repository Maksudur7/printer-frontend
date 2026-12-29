'use client';

import { env } from './env';

/**
 * Privacy-safe funnel analytics + error reporting, env-optional and
 * zero-cost when unset (silent no-op, no network, no SDK).
 *
 *   NEXT_PUBLIC_ANALYTICS_ENDPOINT  POST { event, ts, path, sessionId, props }
 *   NEXT_PUBLIC_ERROR_ENDPOINT      POST { type:'error', message, stack?, path, ts, sessionId }
 *
 * Privacy rules, enforced here regardless of call site:
 *  - never send phone / name / email / file name / token / order id
 *    (prop keys matching those are dropped, values are primitives);
 *  - path is pathname only — query strings carry orderId/token/phone;
 *  - error messages have long digit runs (phone/NID) redacted;
 *  - sessionId is a random per-tab id, not tied to a customer.
 * Delivery is fire-and-forget (sendBeacon, else fetch keepalive) and
 * failures are swallowed: analytics must never break an order.
 */

export type FunnelEvent =
  | 'qr_landing'
  | 'service_select'
  | 'order_created'
  | 'payment_start'
  | 'payment_success'
  | 'payment_fail'
  | 'print_track'
  | 'shop_lead'
  | 'design_download';

const BLOCKED_KEY = /phone|name|email|file|token|order|kiosk|address|nid|password|secret/i;

function sessionId(): string {
  try {
    let id = sessionStorage.getItem('sp_funnel_session');
    if (!id) {
      id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem('sp_funnel_session', id);
    }
    return id;
  } catch {
    return 'unknown';
  }
}

function send(endpoint: string, payload: Record<string, unknown>): void {
  if (!endpoint || typeof window === 'undefined') return;
  try {
    const body = JSON.stringify(payload);
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      // text/plain keeps the beacon CORS-simple (no preflight);
      // the body is still JSON for the receiver to parse.
      const ok = navigator.sendBeacon(
        endpoint,
        new Blob([body], { type: 'text/plain;charset=UTF-8' }),
      );
      if (ok) return;
    }
    void fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* analytics must never break the customer flow */
  }
}

export function trackEvent(
  event: FunnelEvent,
  props: Record<string, string | number | boolean> = {},
): void {
  if (!env.ANALYTICS_ENDPOINT || typeof window === 'undefined') return;
  const safe: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(props)) {
    if (BLOCKED_KEY.test(key)) continue;
    safe[key] = typeof value === 'string' ? value.slice(0, 64) : value;
  }
  send(env.ANALYTICS_ENDPOINT, {
    event,
    ts: new Date().toISOString(),
    path: window.location.pathname,
    sessionId: sessionId(),
    props: safe,
  });
}

function redact(text: string): string {
  // Phone/NID/order numbers must not ride along in an error message.
  return text.replace(/\d[\d\s-]{6,}\d/g, '[redacted]').slice(0, 500);
}

export function reportError(error: unknown, context?: string): void {
  if (!env.ERROR_ENDPOINT || typeof window === 'undefined') return;
  const err = error instanceof Error ? error : new Error(String(error));
  send(env.ERROR_ENDPOINT, {
    type: 'error',
    message: redact(err.message || 'Unknown error'),
    ...(err.stack ? { stack: redact(err.stack).slice(0, 2000) } : {}),
    ...(context ? { context: context.slice(0, 64) } : {}),
    path: window.location.pathname,
    ts: new Date().toISOString(),
    sessionId: sessionId(),
  });
}

let handlersInstalled = false;

/** Global window error / unhandled-rejection reporting (once). */
export function installGlobalErrorHandlers(): void {
  if (handlersInstalled || typeof window === 'undefined') return;
  handlersInstalled = true;
  if (!env.ERROR_ENDPOINT) return;
  window.addEventListener('error', (e) => {
    reportError(e.error ?? new Error(e.message || 'window error'), 'window.onerror');
  });
  window.addEventListener('unhandledrejection', (e) => {
    reportError(e.reason, 'unhandledrejection');
  });
}
