'use client';

import { useCallback, useRef } from 'react';

/**
 * Idempotency for order-create / payment-init attempts.
 *
 * One clientRequestId per attempt: a double-tap or a retry of the
 * SAME payload reuses the key (backend returns the existing
 * order/session instead of creating a duplicate), while an edited
 * payload is a new attempt and gets a fresh key. Callers send the
 * key both as the `Idempotency-Key` header and as the
 * `clientRequestId` body/form field, so whichever the backend
 * honours, it is there.
 */
export function newClientRequestId(): string {
  // crypto.randomUUID needs a secure context; a shop LAN http origin
  // may not have it, so fall back to getRandomValues, then Math.
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
  } catch {
    /* fall through */
  }
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export interface OrderAttempt {
  /**
   * Key for this payload signature. Same signature as the previous
   * attempt (retry / double-tap) -> same key; different signature
   * (customer edited the form) -> fresh key. The signature is local
   * only and never sent.
   */
  keyFor: (signature: string) => string;
  /** Forget the current attempt (after success: next order is new). */
  rotate: () => void;
  /**
   * Synchronous in-flight lock. React state (`submitting`) does not
   * stop two taps in the same tick — both closures still see
   * `false` — so handlers must `if (!attempt.lock()) return;` and
   * `attempt.unlock()` in `finally`.
   */
  lock: () => boolean;
  unlock: () => void;
}

export function useOrderAttempt(): OrderAttempt {
  const state = useRef<{ signature: string; key: string } | null>(null);
  const inFlight = useRef(false);

  const keyFor = useCallback((signature: string): string => {
    if (!state.current || state.current.signature !== signature) {
      state.current = { signature, key: newClientRequestId() };
    }
    return state.current.key;
  }, []);

  const rotate = useCallback(() => {
    state.current = null;
  }, []);

  const lock = useCallback((): boolean => {
    if (inFlight.current) return false;
    inFlight.current = true;
    return true;
  }, []);

  const unlock = useCallback(() => {
    inFlight.current = false;
  }, []);

  return { keyFor, rotate, lock, unlock };
}

/** Header bag for an idempotent request. */
export function idempotencyHeaders(clientRequestId: string): Record<string, string> {
  return { 'Idempotency-Key': clientRequestId };
}
