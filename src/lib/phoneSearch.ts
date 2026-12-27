import { apiClient } from './apiClient';

/**
 * Phone-number history search is OTP-gated on the backend
 * (POST /v1/search/otp/request -> /otp/verify -> x-search-token header
 * on GET /v1/search). The frontend previously never sent a token, so
 * every phone search failed with 401. Token search needs no OTP.
 */
const KEY = 'sp_search_token';

/** Bengali digits (০-৯) -> Latin. Customers type both. */
export function toLatinDigits(q: string): string {
  return q.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
}

/**
 * Canonical BD mobile: 01XXXXXXXXX. Accepts what customers actually
 * type — +880 / 880 / 00880 prefix, spaces, dashes, parentheses,
 * dots, Bengali digits, or the bare 1XXXXXXXXX — and always returns
 * the 11-digit local form the backend stores. EVERY phone form
 * (order/checkout/upload/photo/design/document/template/search)
 * validates with isBdPhone and sends normalizePhone(phone); never
 * hand-roll /^01.../ again, it rejects valid numbers.
 */
export function normalizePhone(q: string): string {
  const digits = toLatinDigits(q).replace(/[\s\-().]/g, '');
  if (digits.startsWith('+880')) return `0${digits.slice(4)}`;
  if (digits.startsWith('00880')) return `0${digits.slice(5)}`;
  if (digits.startsWith('880')) return `0${digits.slice(3)}`;
  if (/^1[3-9]\d{8}$/.test(digits)) return `0${digits}`;
  return digits;
}

export function isBdPhone(q: string): boolean {
  return /^01[3-9]\d{8}$/.test(normalizePhone(q));
}

/**
 * Order-token input, any length: tokens are getting longer for
 * entropy (old PH-YYYYMMDD-XXXX, new longer suffix), so NOTHING may
 * cap token length or assume a fixed shape. Normalise only what a
 * customer typing from paper gets wrong: surrounding/internal
 * spaces, Bengali digits, and case (printed tokens are uppercase
 * alphanumeric + dashes). Anything else passes through untouched.
 */
export function normalizeTokenInput(q: string): string {
  const cleaned = toLatinDigits(q).trim().replace(/\s+/g, '');
  return /^[A-Za-z0-9-]+$/.test(cleaned) ? cleaned.toUpperCase() : cleaned;
}

interface StoredToken { phone: string; token: string; exp: number }

export function storedSearchToken(phone: string): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    if (parsed.phone === normalizePhone(phone) && parsed.exp > Date.now()) return parsed.token;
  } catch { /* ignore */ }
  return null;
}

export async function requestSearchOtp(phone: string): Promise<void> {
  await apiClient.post('/v1/search/otp/request', { phone: normalizePhone(phone) });
}

export async function verifySearchOtp(phone: string, code: string): Promise<string> {
  const res = await apiClient.post<{ searchToken: string; expiresInSeconds?: number }>(
    '/v1/search/otp/verify',
    { phone: normalizePhone(phone), code: toLatinDigits(code).replace(/\s/g, '') },
  );
  const token = res.data.searchToken;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({
      phone: normalizePhone(phone),
      token,
      exp: Date.now() + (res.data.expiresInSeconds ?? 900) * 1000,
    } satisfies StoredToken));
  } catch { /* ignore */ }
  return token;
}

export interface SearchJob {
  id: string;
  token?: string;
  serviceType?: string;
  status?: string;
  createdAt: string;
  totalAmount?: number;
  reprintCount?: number;
  docType?: string;
  copyCount?: number;
  kioskId?: string;
  [key: string]: unknown;
}

export interface SearchResult {
  type: 'photo' | 'design' | 'document' | 'template' | 'customer' | 'not_found';
  token?: string;
  job?: SearchJob;
  customer?: { id?: string; phone?: string; name?: string; [key: string]: unknown };
}

/** GET /v1/search with the OTP token header when we have one. */
export async function searchJobs(q: string, token?: string | null) {
  const t = token ?? (isBdPhone(q) ? storedSearchToken(q) : null);
  // Backend always sees the canonical form: 01XXXXXXXXX for a phone,
  // space/case/Bengali-digit-normalised token otherwise.
  const query = isBdPhone(q) ? normalizePhone(q) : normalizeTokenInput(q);
  return apiClient.get<SearchResult>(`/v1/search?q=${encodeURIComponent(query)}`, {
    headers: t ? { 'x-search-token': t } : undefined,
  });
}
