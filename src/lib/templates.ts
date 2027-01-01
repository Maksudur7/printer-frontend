import { apiClient } from '@/lib/apiClient';
import type { PricingTable } from '@/lib/pricing';

/**
 * Template library API (backend contract, /v1/templates).
 *
 * Customer:  GET /v1/templates?category=&subcategory=&language=&q=&page=&limit=
 *            GET /v1/templates/categories
 *            GET /v1/templates/:slug
 * Admin:     GET /v1/templates?includeInactive=true&active=true|false
 *            GET /v1/templates/admin/:id (inactive drafts included)
 *            POST /v1/templates, PUT /v1/templates/:id,
 *            DELETE /v1/templates/:id, POST /v1/templates/:id/duplicate,
 *            GET /v1/templates/export/all, POST /v1/templates/import
 *            (admin calls ride the existing auth token via apiClient)
 *
 * No local/mock fallback data anywhere: when the backend is down or the
 * library is empty, pages show that honestly instead of fake templates.
 */

export type TemplateFieldType =
  | 'text'
  | 'textarea'
  | 'date'
  | 'number'
  | 'tel'
  | 'email'
  | 'select';

export interface TemplateField {
  key: string;
  label: string;
  type: TemplateFieldType | string;
  required?: boolean;
  placeholder?: string;
  /** Optional extras the backend may carry; rendered when present. */
  options?: string[];
  defaultValue?: string;
}

export type TemplateMargins =
  | number
  | string
  | { top?: number | string; right?: number | string; bottom?: number | string; left?: number | string }
  | null
  | undefined;

export interface Template {
  id: string;
  slug: string;
  category: string;
  subcategory?: string | null;
  language: string;
  title: string;
  description?: string | null;
  fields: TemplateField[];
  /** HTML with {{key}} placeholders, filled by renderTemplate(). */
  body: string;
  /** CSS for the document (applied inside the preview/print frame only). */
  style?: string | null;
  paper: string;
  orientation: 'portrait' | 'landscape' | string;
  margins?: TemplateMargins;
  font?: string | null;
  active: boolean;
  /** Pinned/featured in the customer gallery (admin toggle). */
  featured?: boolean;
  version?: number;
  source?: string | null;
  /** Which GET /v1/pricing row an order is charged at (slug endpoint). */
  priceKey?: { table: 'design' | 'document'; key: string } | null;
}

/** Payload for admin create/update (server owns id/version/source). */
export interface TemplateInput {
  slug: string;
  category: string;
  /** Required by the backend, lowercase kebab-case. */
  subcategory: string;
  language: string;
  title: string;
  description?: string;
  fields: TemplateField[];
  body: string;
  style?: string;
  paper: string;
  orientation: string;
  /** Wire format is always a per-side object in mm. */
  margins: { top: number; right: number; bottom: number; left: number };
  font?: string;
  active: boolean;
}

export interface TemplateListParams {
  /** What the customer needs, e.g. 'leave' (templateKinds.ts). */
  kind?: string;
  category?: string;
  subcategory?: string;
  language?: string;
  q?: string;
  page?: number;
  limit?: number;
  /** Admin only (backend refuses without admin JWT): include inactive. */
  includeInactive?: boolean;
  /** Admin only: narrow to চালু (true) or বন্ধ (false). */
  active?: boolean;
}

export interface TemplateListResult {
  data: Template[];
  total: number;
  page: number;
  limit: number;
  /** Facet counts per category (respect q/subcategory/language). */
  countsByCategory: Record<string, number>;
}

export interface TemplateCategory {
  category: string;
  subcategories: { subcategory: string; count?: number }[];
  count?: number;
}

/* ── Normalisation (tolerate shape drift, never invent content) ─────── */

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of ['data', 'templates', 'items', 'results']) {
      if (Array.isArray(obj[key])) return obj[key] as T[];
    }
  }
  return [];
}

function normalizeField(raw: unknown): TemplateField | null {
  if (!raw || typeof raw !== 'object') return null;
  const f = raw as Record<string, unknown>;
  const key = String(f.key ?? '').trim();
  if (!key) return null;
  return {
    key,
    label: String(f.label ?? key),
    type: String(f.type ?? 'text'),
    required: Boolean(f.required),
    placeholder: f.placeholder != null ? String(f.placeholder) : undefined,
    options: Array.isArray(f.options) ? f.options.map(String) : undefined,
    defaultValue:
      f.defaultValue != null ? String(f.defaultValue)
      : f.default != null ? String(f.default)
      : undefined,
  };
}

export function normalizeTemplate(raw: unknown): Template {
  const t = (raw ?? {}) as Record<string, unknown>;
  let fieldsRaw: unknown = t.fields;
  if (typeof fieldsRaw === 'string') {
    try { fieldsRaw = JSON.parse(fieldsRaw); } catch { fieldsRaw = []; }
  }
  return {
    id: String(t.id ?? ''),
    slug: String(t.slug ?? ''),
    category: String(t.category ?? ''),
    subcategory: t.subcategory != null ? String(t.subcategory) : null,
    language: String(t.language ?? 'bn'),
    title: String(t.title ?? ''),
    description: t.description != null ? String(t.description) : null,
    fields: asArray<unknown>(fieldsRaw)
      .map(normalizeField)
      .filter((f): f is TemplateField => f !== null),
    body: String(t.body ?? ''),
    style: t.style != null ? String(t.style) : null,
    paper: String(t.paper ?? 'A4'),
    orientation: String(t.orientation ?? 'portrait'),
    margins: (t.margins as TemplateMargins) ?? null,
    font: t.font != null ? String(t.font) : null,
    active: t.active === undefined ? true : Boolean(t.active),
    featured: Boolean(t.featured ?? t.pinned ?? t.isFeatured),
    version: typeof t.version === 'number' ? t.version : undefined,
    source: t.source != null ? String(t.source) : null,
    priceKey: (t.priceKey as Template['priceKey']) ?? null,
  };
}

/** Per-copy price of a template order, from the server's price table. */
export function templateUnitPrice(
  pricing: PricingTable | null | undefined,
  template: Template | null | undefined,
  isColor: boolean,
): number | null {
  const at = template?.priceKey;
  if (!pricing || !at) return null;
  if (at.table === 'design') return pricing.design[at.key]?.unitPrice ?? null;
  const row = pricing.document[at.key];
  return row ? (isColor ? row.colorUnitPricePerPage : row.unitPricePerPage) : null;
}

function normalizeCategories(raw: unknown): TemplateCategory[] {
  // Backend shape: { total, categories: { [category]: { total,
  //   subcategories: { [subcategory]: { total, languages } } } } }
  // Older/array shapes are tolerated so a contract drift degrades to
  // fewer filter chips, never a crash.
  const byCategory = new Map<string, TemplateCategory>();
  const ensure = (category: string) => {
    let entry = byCategory.get(category);
    if (!entry) {
      entry = { category, subcategories: [] };
      byCategory.set(category, entry);
    }
    return entry;
  };
  const addSub = (entry: TemplateCategory, subcategory: string, count?: number) => {
    if (!subcategory) return;
    const existing = entry.subcategories.find((x) => x.subcategory === subcategory);
    if (existing) {
      if (count !== undefined) existing.count = count;
    } else {
      entry.subcategories.push({ subcategory, count });
    }
  };

  const root = (raw ?? {}) as Record<string, unknown>;
  const tree = root.categories;
  if (tree && typeof tree === 'object' && !Array.isArray(tree)) {
    for (const [category, value] of Object.entries(tree as Record<string, unknown>)) {
      const entry = ensure(category);
      const node = (value ?? {}) as Record<string, unknown>;
      if (typeof node.total === 'number') entry.count = node.total;
      const subs = node.subcategories;
      if (subs && typeof subs === 'object' && !Array.isArray(subs)) {
        for (const [subcategory, subValue] of Object.entries(subs as Record<string, unknown>)) {
          const subNode = (subValue ?? {}) as Record<string, unknown>;
          addSub(entry, subcategory, typeof subNode.total === 'number' ? subNode.total : undefined);
        }
      }
    }
    return [...byCategory.values()];
  }

  for (const item of asArray<unknown>(raw)) {
    if (typeof item === 'string') {
      if (item) ensure(item);
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const category = String(o.category ?? o.name ?? o.id ?? '').trim();
    if (!category) continue;
    const entry = ensure(category);
    if (typeof o.count === 'number') entry.count = o.count;
    if (typeof o.total === 'number') entry.count = o.total;
    for (const sub of asArray<unknown>(o.subcategories ?? o.children)) {
      if (typeof sub === 'string') addSub(entry, sub);
      else if (sub && typeof sub === 'object') {
        const so = sub as Record<string, unknown>;
        addSub(entry, String(so.subcategory ?? so.name ?? ''),
          typeof so.total === 'number' ? so.total : undefined);
      }
    }
    if (typeof o.subcategory === 'string') addSub(entry, o.subcategory);
  }
  return [...byCategory.values()];
}

/* ── API calls ───────────────────────────────────────────────────────── */


/**
 * Map raw API errors to honest Bengali. A Nest "Cannot GET /v1/templates"
 * means the running backend is an old build without the template library
 * (stale dist/) — say that plainly instead of leaking the raw route error.
 */
export function friendlyTemplateError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (/Cannot (GET|POST|PUT|DELETE) \/v1\//i.test(msg) || /\b404\b/.test(msg)) {
    return 'টেমপ্লেট সার্ভার এখনো আপডেট হয়নি (backend পুরনো build চলছে)। দোকানদারকে backend rebuild করে restart করতে বলুন: npm run build, তারপর npm run start:prod।';
  }
  if (/failed to fetch|network|ECONNREFUSED|load failed/i.test(msg)) {
    return 'সার্ভারে সংযোগ হচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।';
  }
  return msg || 'টেমপ্লেট লোড করা যাচ্ছে না। আবার চেষ্টা করুন।';
}

/** The six designs to show first for one need; the first is our suggestion. */
export async function listTemplatePicks(kind: string, language: 'bn' | 'en'): Promise<Template[]> {
  const res = await apiClient.get('/v1/templates/picks', { params: { kind, language } });
  return asArray<unknown>(res.data).map(normalizeTemplate);
}

export async function listTemplates(
  params: TemplateListParams = {},
): Promise<TemplateListResult> {
  const query: Record<string, string | number> = {};
  if (params.kind) query.kind = params.kind;
  if (params.category) query.category = params.category;
  if (params.subcategory) query.subcategory = params.subcategory;
  if (params.language) query.language = params.language;
  if (params.q?.trim()) query.q = params.q.trim();
  query.page = params.page ?? 1;
  query.limit = params.limit ?? 12;
  if (params.includeInactive) query.includeInactive = 'true';
  if (params.active !== undefined) query.active = String(params.active);

  const res = await apiClient.get('/v1/templates', { params: query });
  const raw = (res.data ?? {}) as Record<string, unknown>;
  const data = asArray<unknown>(raw).map(normalizeTemplate);
  const counts = (raw.counts ?? {}) as Record<string, unknown>;
  const byCategory = (counts.byCategory ?? {}) as Record<string, unknown>;
  return {
    data,
    total: typeof raw.total === 'number' ? raw.total : data.length,
    page: typeof raw.page === 'number' ? raw.page : query.page,
    limit: typeof raw.limit === 'number' ? raw.limit : query.limit,
    countsByCategory: Object.fromEntries(
      Object.entries(byCategory).filter(
        (entry): entry is [string, number] => typeof entry[1] === 'number',
      ),
    ),
  };
}

export async function getTemplateCategories(
  includeInactive = false,
): Promise<TemplateCategory[]> {
  const res = await apiClient.get('/v1/templates/categories', {
    params: includeInactive ? { includeInactive: 'true' } : undefined,
  });
  return normalizeCategories(res.data);
}

export async function getTemplate(slug: string): Promise<Template> {
  const res = await apiClient.get(`/v1/templates/${encodeURIComponent(slug)}`);
  const raw = (res.data ?? {}) as Record<string, unknown>;
  return normalizeTemplate(raw.data ?? raw.template ?? raw);
}

/** Admin-only full template by id — inactive drafts included (the
 *  public slug endpoint 404s inactive templates). */
export async function getTemplateById(id: string): Promise<Template> {
  const res = await apiClient.get(
    `/v1/templates/admin/${encodeURIComponent(id)}`,
  );
  const raw = (res.data ?? {}) as Record<string, unknown>;
  return normalizeTemplate(raw.data ?? raw.template ?? raw);
}

export interface TemplateOrderInput {
  kioskId: string;
  slug: string;
  values: Record<string, string>;
  phone: string;
  name?: string;
  copyCount: number;
  isColor: boolean;
  /** Idempotency key: a retried submit returns the existing job. */
  clientRequestId: string;
}

export interface TemplateOrderResult {
  jobId: string;
  token: string;
  orderId?: string;
  totalAmount?: number;
  duplicate?: boolean;
}

/**
 * Shop order for a library template. The client sends only slug +
 * field values; the backend snapshots the template, server-prices it,
 * and dispatches render_template_job to the kiosk agent after payment.
 */
export async function createTemplateOrder(
  input: TemplateOrderInput,
): Promise<TemplateOrderResult> {
  const res = await apiClient.post('/v1/template-studio/jobs', input, {
    // Body already carries clientRequestId; header too, so the
    // backend can dedupe whichever it honours.
    headers: { 'Idempotency-Key': input.clientRequestId },
  });
  const data = (res.data ?? {}) as Record<string, unknown>;
  return {
    jobId: String(data.jobId ?? ''),
    token: String(data.token ?? ''),
    orderId: data.orderId ? String(data.orderId) : undefined,
    totalAmount:
      data.totalAmount !== undefined && Number.isFinite(Number(data.totalAmount))
        ? Number(data.totalAmount)
        : undefined,
    duplicate: Boolean(data.duplicate),
  };
}

export async function createTemplate(input: TemplateInput): Promise<Template> {
  const res = await apiClient.post('/v1/templates', input);
  const raw = (res.data ?? {}) as Record<string, unknown>;
  return normalizeTemplate(raw.data ?? raw.template ?? raw);
}

export async function updateTemplate(
  id: string,
  input: TemplateInput | Partial<TemplateInput>,
): Promise<Template> {
  const res = await apiClient.put(`/v1/templates/${encodeURIComponent(id)}`, input);
  const raw = (res.data ?? {}) as Record<string, unknown>;
  return normalizeTemplate(raw.data ?? raw.template ?? raw);
}

export async function deleteTemplate(id: string): Promise<void> {
  await apiClient.delete(`/v1/templates/${encodeURIComponent(id)}`);
}

export async function duplicateTemplate(id: string): Promise<Template> {
  const res = await apiClient.post(
    `/v1/templates/${encodeURIComponent(id)}/duplicate`,
  );
  const raw = (res.data ?? {}) as Record<string, unknown>;
  return normalizeTemplate(raw.data ?? raw.template ?? raw);
}

/**
 * Pin/unpin a template as featured (featured templates list first
 * in the customer gallery).
 */
export async function setTemplateFeatured(
  id: string,
  featured: boolean,
): Promise<void> {
  // Exact contract: PATCH /v1/templates/:id/featured { featured }
  await apiClient.patch(`/v1/templates/${encodeURIComponent(id)}/featured`, {
    featured,
  });
}

export interface TemplateAssetUpload {
  file: File;
  title: string;
  slug: string;
  category: string;
  subcategory: string;
  language: string;
  description: string;
  paper: string;
  orientation: string;
  fields: TemplateField[];
  active: boolean;
  featured: boolean;
}

/**
 * Upload a design asset (PNG/JPG/PDF/SVG/HTML/JSON exported from
 * Figma/Canva) as a template: POST /v1/templates/upload multipart
 * (file + title + category + paper + fields + ...).
 */
export async function uploadTemplateAsset(
  input: TemplateAssetUpload,
): Promise<Template> {
  const form = new FormData();
  form.append('file', input.file);
  form.append('title', input.title);
  form.append('slug', input.slug);
  form.append('category', input.category);
  form.append('subcategory', input.subcategory);
  form.append('language', input.language);
  form.append('description', input.description);
  form.append('paper', input.paper);
  form.append('orientation', input.orientation);
  form.append('fields', JSON.stringify(input.fields));
  form.append('active', String(input.active));
  form.append('featured', String(input.featured));

  // Exact contract: POST /v1/templates/upload (multipart)
  const res = await apiClient.post('/v1/templates/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  });
  const raw = (res.data ?? {}) as Record<string, unknown>;
  return normalizeTemplate(raw.data ?? raw.template ?? raw);
}

/** Raw export payload exactly as the server sends it (for file download). */
export async function exportTemplates(): Promise<unknown> {
  const res = await apiClient.get('/v1/templates/export/all');
  return res.data;
}

export interface TemplateImportResult {
  imported: number;
  created: number;
  updated: number;
  failed: number;
  errors: { slug: string | null; errors: string[] }[];
}

/**
 * Import an export file (or a bare array). The backend upserts by slug
 * and caps each request, so large libraries are sent in chunks of 50
 * and the per-chunk results are aggregated.
 */
export async function importTemplates(payload: unknown): Promise<TemplateImportResult> {
  const items = asArray<unknown>(payload);
  if (items.length === 0) {
    throw new Error('ফাইলে কোনো টেমপ্লেট পাওয়া যায়নি — এক্সপোর্ট করা JSON ফাইলটিই বেছে নিন।');
  }
  const total: TemplateImportResult = {
    imported: 0, created: 0, updated: 0, failed: 0, errors: [],
  };
  for (let i = 0; i < items.length; i += 50) {
    const res = await apiClient.post('/v1/templates/import', {
      templates: items.slice(i, i + 50),
    });
    const r = (res.data ?? {}) as Partial<TemplateImportResult>;
    total.imported += r.imported ?? 0;
    total.created += r.created ?? 0;
    total.updated += r.updated ?? 0;
    total.failed += r.failed ?? 0;
    if (Array.isArray(r.errors)) total.errors.push(...r.errors);
  }
  return total;
}

/** Template → editable input (drops server-owned fields, wire format). */
export function templateToInput(t: Template): TemplateInput {
  return {
    slug: t.slug,
    category: t.category,
    subcategory: t.subcategory ?? '',
    language: t.language,
    title: t.title,
    description: t.description ?? '',
    fields: t.fields,
    body: t.body,
    style: t.style ?? '',
    paper: t.paper,
    orientation: t.orientation,
    margins: resolveMargins(t.margins),
    ...(t.font?.trim() ? { font: t.font } : {}),
    active: t.active,
  };
}

/* ── Rendering ───────────────────────────────────────────────────────── */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Fill {{key}} placeholders in the (admin-authored) HTML body with
 * customer values. Values are always HTML-escaped — a customer can
 * never inject markup into the printed document. Newlines in a value
 * become <br> so textarea addresses print on separate lines.
 * Unknown/empty keys render as an empty string.
 */
export function renderTemplate(
  body: string,
  values: Record<string, string>,
): string {
  return (body ?? '').replace(
    /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g,
    (_match, key: string) =>
      escapeHtml(String(values[key] ?? '')).replace(/\r?\n/g, '<br>'),
  );
}

/** Placeholder keys used in a body, in first-seen order (admin checks). */
export function extractPlaceholders(body: string): string[] {
  const keys: string[] = [];
  for (const m of (body ?? '').matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)) {
    if (!keys.includes(m[1])) keys.push(m[1]);
  }
  return keys;
}

/* ── Paper / margins / labels ────────────────────────────────────────── */

/** Portrait [widthMm, heightMm]. Unknown paper falls back to A4. */
export const PAPER_SIZES_MM: Record<string, [number, number]> = {
  A4: [210, 297],
  A5: [148, 210],
  LEGAL: [215.9, 355.6],
  LETTER: [215.9, 279.4],
  // Design papers: exact mm usually comes from the template style's
  // @page rule (see extractPageSizeMm); these are the fallbacks.
  CARD: [89, 51],
  BANNER: [914.4, 609.6],
  POSTER: [297, 420],
};

/** Paper names exactly as the backend validates them. */
export const PAPER_OPTIONS = ['A4', 'Legal', 'A5', 'Letter', 'Card', 'Banner', 'Poster'];

/** Exact sheet size from a template style's `@page { size: Wmm Hmm }`. */
export function extractPageSizeMm(
  style: string | null | undefined,
): { widthMm: number; heightMm: number } | null {
  if (!style) return null;
  const m = style.match(/@page[^{]*\{[^}]*size\s*:\s*([\d.]+)mm\s+([\d.]+)mm/i);
  if (!m) return null;
  const widthMm = parseFloat(m[1]);
  const heightMm = parseFloat(m[2]);
  return widthMm > 0 && heightMm > 0 ? { widthMm, heightMm } : null;
}

export function paperDimensionsMm(
  paper: string,
  orientation: string,
): { widthMm: number; heightMm: number } {
  const [w, h] = PAPER_SIZES_MM[String(paper || 'A4').toUpperCase()] ??
    PAPER_SIZES_MM.A4;
  return String(orientation).toLowerCase() === 'landscape'
    ? { widthMm: h, heightMm: w }
    : { widthMm: w, heightMm: h };
}

export interface ResolvedMargins {
  top: number; right: number; bottom: number; left: number;
}

/** Margins in mm. Accepts a number, "15" / "15mm", or a per-side object. */
export function resolveMargins(margins: TemplateMargins): ResolvedMargins {
  const fallback = 15;
  const num = (v: unknown): number | null => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string') {
      const parsed = parseFloat(v);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  };
  const clamp = (v: number | null) =>
    v === null ? fallback : Math.min(60, Math.max(0, v));

  if (margins && typeof margins === 'object') {
    return {
      top: clamp(num(margins.top)),
      right: clamp(num(margins.right)),
      bottom: clamp(num(margins.bottom)),
      left: clamp(num(margins.left)),
    };
  }
  const all = clamp(num(margins));
  return { top: all, right: all, bottom: all, left: all };
}

const CATEGORY_LABELS: Record<string, string> = {
  application: 'আবেদনপত্র',
  letter: 'চিঠি',
  cv: 'সিভি / বায়োডাটা',
  resume: 'সিভি / বায়োডাটা',
  biodata: 'বায়োডাটা',
  legal: 'আইনি দলিল',
  deed: 'দলিল',
  affidavit: 'হলফনামা',
  agreement: 'চুক্তিপত্র',
  certificate: 'সার্টিফিকেট',
  notice: 'নোটিশ',
  form: 'সরকারি ফর্ম',
  govt_form: 'সরকারি ফর্ম',
  invoice: 'ইনভয়েস / মেমো',
  memo: 'মেমো',
  design: 'ডিজাইন',
  official: 'সরকারি / অফিসিয়াল',
  other: 'অন্যান্য',
};

export function categoryLabel(category: string): string {
  if (!category) return 'অন্যান্য';
  return CATEGORY_LABELS[category.toLowerCase()] ?? category;
}

const LANGUAGE_LABELS: Record<string, string> = {
  bn: 'বাংলা',
  en: 'English',
  mixed: 'বাংলা + English',
};

export function languageLabel(language: string): string {
  return LANGUAGE_LABELS[String(language).toLowerCase()] ?? language;
}

export const LANGUAGE_OPTIONS = [
  { value: 'bn', label: 'বাংলা' },
  { value: 'en', label: 'English' },
];

/** Categories exactly as the backend validates them. */
export const TEMPLATE_CATEGORIES = [
  'cv',
  'application',
  'letter',
  'legal',
  'official',
  'design',
];

/** URL-safe slug from a title (latin/digits; Bengali titles need manual slug). */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Customer photo for a design `image` field → storage key (the value). */
export async function uploadTemplatePhoto(file: File): Promise<{ key: string }> {
  const form = new FormData();
  form.append('file', file);
  const res = await apiClient.post('/v1/templates/photo', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  });
  const key = String((res.data ?? {}).key ?? '');
  if (!key) throw new Error('ছবি আপলোড হয়নি। আবার চেষ্টা করুন।');
  return { key };
}
