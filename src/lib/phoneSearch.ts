import { apiClient } from './apiClient';

/**
 * Phone-number history search is OTP-gated on the backend
 * (POST /v1/search/otp/request -> /otp/verify -> x-search-token header
 * on GET /v1/search). The frontend previously never sent a token, so
 * every phone search failed with 401. Token search needs no OTP.
 */
const KEY = 'sp_search_token';

export function isBdPhone(q: string): boolean {
  const digits = q.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[\s-]/g, '');
  return /^(\+?880|0)1[3-9]\d{8}$/.test(digits);
}

export function normalizePhone(q: string): string {
  const digits = q.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[\s-]/g, '');
  if (digits.startsWith('+880')) return `0${digits.slice(4)}`;
  if (digits.startsWith('880')) return `0${digits.slice(3)}`;
  return digits;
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
    { phone: normalizePhone(phone), code: code.trim() },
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
  type: 'photo' | 'design' | 'document' | 'customer' | 'not_found';
  token?: string;
  job?: SearchJob;
  customer?: { id?: string; phone?: string; name?: string; [key: string]: unknown };
}

/** GET /v1/search with the OTP token header when we have one. */
export async function searchJobs(q: string, token?: string | null) {
  const t = token ?? (isBdPhone(q) ? storedSearchToken(q) : null);
  return apiClient.get<SearchResult>(`/v1/search?q=${encodeURIComponent(q)}`, {
    headers: t ? { 'x-search-token': t } : undefined,
  });
}
