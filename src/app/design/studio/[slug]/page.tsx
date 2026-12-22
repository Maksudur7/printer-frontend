'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, Download, FileDown, ImageIcon, ImagePlus, Loader2, Printer, RotateCcw, Trash2, Type, X,
} from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import PricingNotice from '@/components/PricingNotice';
import TokenSuccessScreen from '@/components/TokenSuccessScreen';
import { Alert } from '@/components/feedback/Alert';
import { DisabledHint, EmptyState, ErrorNotice } from '@/components/ui';
import { DesignCanvas } from '@/components/studio/DesignCanvas';
import { DESIGN_FONTS, defaultDesignValues, isCanvasDesign } from '@/lib/designSvg';
import { buildDesignSvg, rasterize, saveBlob, toDataUrl, toPdf } from '@/lib/designExport';
import { formatBdt, usePricing } from '@/lib/pricing';
import {
  createTemplateOrder, extractPageSizeMm, friendlyTemplateError, getTemplate, paperDimensionsMm,
  uploadTemplatePhoto, type TemplateField,
} from '@/lib/templates';
import { useJobStore } from '@/store/job.store';
import { isBdPhone, normalizePhone } from '@/lib/phoneSearch';
import { useOrderAttempt } from '@/lib/idempotency';
import { trackEvent } from '@/lib/analytics';
import { toast } from '@/lib/toast';

const SWATCHES = ['#111827', '#ffffff', '#1f6f43', '#0f4c81', '#b91c1c', '#c2410c', '#a16207', '#6d28d9', '#be185d', '#475569'];

interface Photo { previewUrl: string; key?: string; dataUrl?: string; uploading: boolean; error?: string }

function StudioContent() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(params.slug ?? '');
  const search = useSearchParams();
  const router = useRouter();
  const kioskId = search.get('kiosk') || search.get('deviceId') || '';
  const kq = kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : '';

  const tq = useQuery({
    queryKey: ['template-detail', slug],
    queryFn: () => getTemplate(slug),
    staleTime: 5 * 60_000,
    retry: (n, err) => ((err as { status?: number })?.status === 404 ? false : n < 2),
  });
  const template = tq.data ?? null;
  const canvas = isCanvasDesign(template?.body);

  // Generated HTML designs use the form editor with live preview.
  useEffect(() => {
    if (template && !canvas) router.replace(`/templates/${encodeURIComponent(template.slug)}${kq}`);
  }, [template, canvas, router, kq]);

  const [values, setValues] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Record<string, Photo>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [hindFamily, setHindFamily] = useState('');
  const seeded = useRef('');

  useEffect(() => {
    if (!template || seeded.current === template.slug) return;
    seeded.current = template.slug;
    setValues(defaultDesignValues(template.fields));
  }, [template]);

  // next/font registers Hind Siliguri under a hashed family name; the
  // canvas maps the template's 'Hind Siliguri' onto it for display.
  useEffect(() => {
    setHindFamily(getComputedStyle(document.documentElement).getPropertyValue('--font-hind').trim()
      || getComputedStyle(document.body).getPropertyValue('--font-hind').trim());
  }, []);

  const fields = useMemo(() => template?.fields ?? [], [template]);
  const textFields = fields.filter((f) => f.type !== 'style' && f.type !== 'image');
  const imageFields = fields.filter((f) => f.type === 'image');
  const fieldByKey = (k: string | null) => fields.find((f) => f.key === k) ?? null;
  const sel = fieldByKey(selected);

  const displayValues = useMemo(() => {
    const out: Record<string, string> = { ...values };
    for (const f of fields) {
      if (f.type === 'image') out[f.key] = photos[f.key]?.previewUrl ?? '';
      if (f.key.endsWith('__font') && hindFamily) out[f.key] = (values[f.key] ?? '').replace(/'Hind Siliguri'/g, hindFamily);
    }
    return out;
  }, [values, photos, fields, hindFamily]);

  const set = (k: string, v: string) => setValues((m) => ({ ...m, [k]: v }));
  const reset = (k: string) => {
    const f = fieldByKey(k);
    if (f) set(k, f.placeholder ?? '');
  };
  const resetLayer = (base: string) =>
    setValues((m) => {
      const next = { ...m };
      for (const f of fields) if (f.key === base || f.key.startsWith(`${base}__`)) next[f.key] = f.placeholder ?? '';
      return next;
    });

  // ── Photos ──────────────────────────────────────────────────────────
  const fileInput = useRef<HTMLInputElement>(null);
  const pickPhoto = async (key: string, file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.warning('শুধু ছবি দিন', 'JPG বা PNG ফাইল বেছে নিন।'); return; }
    if (file.size > 15 * 1024 * 1024) { toast.warning('ছবিটি অনেক বড়', '১৫MB-এর ছোট ছবি দিন।'); return; }
    const previewUrl = URL.createObjectURL(file);
    setPhotos((m) => ({ ...m, [key]: { previewUrl, uploading: true } }));
    try {
      const [{ key: storageKey }, dataUrl] = await Promise.all([uploadTemplatePhoto(file), toDataUrl(file)]);
      setPhotos((m) => ({ ...m, [key]: { previewUrl, key: storageKey, dataUrl, uploading: false } }));
    } catch (e) {
      setPhotos((m) => ({ ...m, [key]: { previewUrl, uploading: false, error: 'আপলোড হয়নি' } }));
      toast.error(e, 'ছবি আপলোড হয়নি');
    }
  };
  const removePhoto = (key: string) => setPhotos((m) => {
    const { [key]: gone, ...rest } = m;
    if (gone) URL.revokeObjectURL(gone.previewUrl);
    return rest;
  });

  // ── Size, download ──────────────────────────────────────────────────
  const dims = template
    ? extractPageSizeMm(template.style) ?? paperDimensionsMm(template.paper, template.orientation)
    : { widthMm: 89, heightMm: 51 };
  const [exporting, setExporting] = useState<'' | 'png' | 'pdf'>('');
  const exportAs = async (kind: 'png' | 'pdf') => {
    if (!template) return;
    if (Object.values(photos).some((p) => p.uploading)) { toast.info('ছবি আপলোড শেষ হোক', 'কয়েক সেকেন্ড পর আবার চেষ্টা করুন।'); return; }
    setExporting(kind);
    try {
      const photoData = Object.fromEntries(Object.entries(photos).map(([k, p]) => [k, p.dataUrl ?? p.previewUrl]));
      const svg = await buildDesignSvg(template.body, values, photoData);
      const png = await rasterize(svg, dims.widthMm, dims.heightMm, 300);
      const name = template.slug.replace(/-[a-z0-9]{6,}$/, '');
      if (kind === 'png') saveBlob(png, `${name}.png`);
      else saveBlob(await toPdf(png, dims.widthMm, dims.heightMm), `${name}.pdf`);
      trackEvent('design_download', { format: kind });
    } catch (e) {
      toast.error(e, 'ডাউনলোড করা যায়নি');
    } finally {
      setExporting('');
    }
  };

  // ── Shop order ──────────────────────────────────────────────────────
  const { customerPhone, setCustomerPhone, setCurrentJob } = useJobStore();
  const [phone, setPhone] = useState(customerPhone || '');
  const [copies, setCopies] = useState(1);
  const [isColor, setIsColor] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [done, setDone] = useState<{ token: string; jobId: string; totalAmount?: number } | null>(null);
  const attempt = useOrderAttempt();
  const { pricing, loading: pricingLoading, error: pricingError, retry: retryPricing } = usePricing();
  const doc = pricing?.document.GENERAL_TYPING;
  const unit = doc ? (isColor ? doc.colorUnitPricePerPage : doc.unitPricePerPage) : null;
  const total = unit === null ? null : unit * copies;

  const order = async () => {
    if (!template) return;
    setOrderError('');
    if (!kioskId) { setOrderError('দোকানের QR কোড স্ক্যান করে আসুন — কোন দোকানে প্রিন্ট হবে তা জানা দরকার।'); return; }
    if (!isBdPhone(phone)) { setOrderError('সঠিক মোবাইল নম্বর দিন (01 দিয়ে শুরু)।'); return; }
    if (Object.values(photos).some((p) => p.uploading)) { setOrderError('ছবি আপলোড শেষ হওয়া পর্যন্ত অপেক্ষা করুন।'); return; }
    if (Object.values(photos).some((p) => p.error)) { setOrderError('একটি ছবি আপলোড হয়নি — ছবিটি আবার দিন বা সরিয়ে ফেলুন।'); return; }
    if (!attempt.lock()) return;
    setSubmitting(true);
    try {
      const orderValues = Object.fromEntries(fields.map((f) => [
        f.key, f.type === 'image' ? photos[f.key]?.key ?? '' : (values[f.key] ?? '').trim(),
      ]));
      const p = normalizePhone(phone);
      const data = await createTemplateOrder({
        kioskId, slug: template.slug, values: orderValues, phone: p,
        name: values.name?.trim() || template.title, copyCount: copies, isColor,
        clientRequestId: attempt.keyFor(JSON.stringify({ kioskId, slug: template.slug, orderValues, p, copies, isColor })),
      });
      if (!data.token) throw new Error('টোকেন তৈরি করা যায়নি।');
      attempt.rotate();
      trackEvent('order_created', { service: 'design' });
      setCustomerPhone(p);
      setCurrentJob(data.token, data.jobId);
      if (data.orderId) {
        router.push(`/checkout?orderId=${encodeURIComponent(data.orderId)}&token=${encodeURIComponent(data.token)}`);
        return;
      }
      setDone({ token: data.token, jobId: data.jobId, totalAmount: data.totalAmount });
    } catch (e) {
      setOrderError((e instanceof Error && e.message) || 'অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      attempt.unlock();
      setSubmitting(false);
    }
  };

  // ── States ──────────────────────────────────────────────────────────
  if (done) {
    return (
      <TokenSuccessScreen token={done.token} phone={normalizePhone(phone)} kioskId={kioskId}
        title="ডিজাইন প্রিন্ট অর্ডার সফল হয়েছে!" subtitle="আপনার ডিজাইন প্রিন্ট কিউতে পাঠানো হয়েছে"
        totalAmount={done.totalAmount} jobType="document" />
    );
  }
  if (tq.isPending || (template && !canvas)) return <LoadingSpinner fullPage message="ডিজাইন খোলা হচ্ছে…" />;
  if (tq.isError || !template) {
    const notFound = (tq.error as { status?: number } | null)?.status === 404;
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        {notFound
          ? <EmptyState title="ডিজাইনটি পাওয়া যায়নি" body="এটি হয়তো সরিয়ে নেওয়া হয়েছে।"><Link href={`/design${kq}`} className="btn-primary mt-4 inline-flex">সব ডিজাইন দেখুন</Link></EmptyState>
          : <ErrorNotice onRetry={() => tq.refetch()}>{friendlyTemplateError(tq.error)}</ErrorNotice>}
      </div>
    );
  }

  const base = sel ? sel.key : null;
  const isText = sel && sel.type !== 'image';
  const sizeDefault = base ? parseFloat(fieldByKey(`${base}__size`)?.placeholder ?? '16') || 16 : 16;

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {/* Top bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-ink-100 bg-white px-3 sm:px-5">
        <Link href={`/design${kq}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-600 hover:bg-ink-50" aria-label="সব ডিজাইন">
          <ArrowLeft className="h-5 w-5" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold text-text-dark">{template.title}</h1>
          <p className="truncate text-xs text-ink-500">{dims.widthMm} × {dims.heightMm} মিমি</p>
        </div>
        <button type="button" onClick={() => exportAs('png')} disabled={!!exporting}
          className="hidden h-9 items-center gap-2 rounded-lg border border-ink-200 bg-white px-3 text-sm font-medium text-text-dark hover:bg-ink-50 disabled:opacity-50 sm:inline-flex">
          {exporting === 'png' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />} PNG
        </button>
        <button type="button" onClick={() => exportAs('pdf')} disabled={!!exporting}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-text-dark px-3 text-sm font-medium text-white hover:bg-text-dark/90 disabled:opacity-50">
          {exporting === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileDown className="h-4 w-4" aria-hidden />}
          <span className="whitespace-nowrap">PDF ডাউনলোড</span>
        </button>
      </header>

      <div className="mx-auto grid w-full max-w-7xl flex-1 gap-0 lg:grid-cols-[1fr_360px]">
        {/* Workspace */}
        <section aria-label="ক্যানভাস" className="flex flex-col items-center justify-start gap-3 bg-ink-50 px-4 py-6 sm:px-10 sm:py-10 lg:min-h-[calc(100dvh-3.5rem)]">
          <div className="w-full" style={{ maxWidth: dims.widthMm >= dims.heightMm ? 760 : 460 }}>
            <DesignCanvas
              body={template.body}
              values={displayValues}
              selected={selected}
              onSelect={setSelected}
              onMove={(k, x, y) => setValues((m) => ({ ...m, [`${k}__x`]: String(x), [`${k}__y`]: String(y) }))}
            />
          </div>
          <p className="text-center text-xs text-ink-500">লেখা বা ছবিতে ট্যাপ করে বদলান · লেখা টেনে সরানো যায়</p>

          {/* Layer chips (quick select, all screens) */}
          <div className="flex w-full max-w-3xl gap-2 overflow-x-auto pb-1 scrollbar-none lg:hidden">
            {[...textFields, ...imageFields].map((f) => (
              <button key={f.key} type="button" onClick={() => setSelected(f.key)}
                className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition ${
                  selected === f.key ? 'bg-text-dark text-white' : 'bg-white text-ink-600 ring-1 ring-inset ring-ink-200'}`}>
                {f.type === 'image' ? <ImageIcon className="h-3.5 w-3.5" aria-hidden /> : <Type className="h-3.5 w-3.5" aria-hidden />}
                <span className="max-w-32 truncate">{f.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Inspector */}
        <aside className="border-t border-ink-100 bg-white lg:border-l lg:border-t-0">
          <div className="space-y-6 p-5 lg:sticky lg:top-14 lg:max-h-[calc(100dvh-3.5rem)] lg:overflow-y-auto">
            {!sel ? (
              <LayerList textFields={textFields} imageFields={imageFields} values={values} photos={photos} onPick={setSelected} />
            ) : isText ? (
              <div className="space-y-5">
                <PanelHead icon={Type} title={sel.label} onClose={() => setSelected(null)} />
                <div>
                  <label htmlFor="st-text" className="field-label">লেখা</label>
                  <textarea id="st-text" rows={2} value={values[sel.key] ?? ''} onChange={(e) => set(sel.key, e.target.value.replace(/\n/g, ' '))}
                    className="input-field resize-none" maxLength={300} />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="st-size" className="field-label !mb-0">অক্ষরের মাপ</label>
                    <span className="text-xs tabular-nums text-ink-500">{Math.round(parseFloat(values[`${base}__size`] ?? '0'))}</span>
                  </div>
                  <input id="st-size" type="range" min={Math.max(4, Math.round(sizeDefault * 0.4))} max={Math.round(sizeDefault * 2.5)} step={0.5}
                    value={parseFloat(values[`${base}__size`] ?? String(sizeDefault))}
                    onChange={(e) => set(`${base}__size`, e.target.value)} className="mt-2 w-full accent-[var(--color-primary)]" />
                </div>
                <div>
                  <span className="field-label">রং</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {[fieldByKey(`${base}__color`)?.placeholder ?? '#000000', ...SWATCHES]
                      .filter((c, i, a) => a.indexOf(c) === i)
                      .map((c) => (
                        <button key={c} type="button" aria-label={c} aria-pressed={values[`${base}__color`] === c} onClick={() => set(`${base}__color`, c)}
                          className={`h-8 w-8 rounded-full ring-1 ring-inset ring-black/10 transition ${values[`${base}__color`] === c ? 'outline outline-2 outline-offset-2 outline-primary' : ''}`}
                          style={{ background: c }} />
                      ))}
                    <label className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full ring-1 ring-inset ring-ink-200" title="অন্য রং"
                      style={{ background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)' }}>
                      <span className="sr-only">অন্য রং</span>
                      <input type="color" value={values[`${base}__color`] || '#000000'} onChange={(e) => set(`${base}__color`, e.target.value)}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                    </label>
                  </div>
                </div>
                <div>
                  <label htmlFor="st-font" className="field-label">ফন্ট</label>
                  <select id="st-font" value={values[`${base}__font`] ?? ''} onChange={(e) => set(`${base}__font`, e.target.value)} className="input-field">
                    {DESIGN_FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => { reset(`${base}__x`); reset(`${base}__y`); }} className="btn-ghost !min-h-10 whitespace-nowrap !px-3 !text-sm">
                    <RotateCcw className="h-4 w-4 shrink-0" aria-hidden /> জায়গা রিসেট
                  </button>
                  <button type="button" onClick={() => resetLayer(base!)} className="btn-ghost !min-h-10 whitespace-nowrap !px-3 !text-sm">সব রিসেট</button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <PanelHead icon={ImageIcon} title={sel.label} onClose={() => setSelected(null)} />
                {photos[sel.key] ? (
                  <div className="space-y-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photos[sel.key].previewUrl} alt="" className="aspect-square w-full rounded-lg object-cover ring-1 ring-ink-100" />
                    {photos[sel.key].uploading && <p className="flex items-center gap-2 text-xs text-ink-500"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />আপলোড হচ্ছে…</p>}
                    {photos[sel.key].error && <Alert tone="error">ছবিটি আপলোড হয়নি — আবার দিন।</Alert>}
                    <div className="flex gap-2">
                      <button type="button" onClick={() => fileInput.current?.click()} className="btn-ghost flex-1 !min-h-10 !text-sm"><ImagePlus className="h-4 w-4" aria-hidden /> বদলান</button>
                      <button type="button" onClick={() => removePhoto(sel.key)} className="btn-ghost flex-1 !min-h-10 !text-sm"><Trash2 className="h-4 w-4" aria-hidden /> সরান</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => fileInput.current?.click()}
                    className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-ink-200 px-4 py-10 text-center transition hover:border-primary hover:bg-primary/5">
                    <ImagePlus className="h-7 w-7 text-primary-dark" aria-hidden />
                    <span className="text-sm font-semibold text-text-dark">নিজের ছবি দিন</span>
                    <span className="text-xs text-ink-500">ছবিটি ফ্রেমে স্বয়ংক্রিয়ভাবে বসে যাবে</span>
                  </button>
                )}
                <input ref={fileInput} type="file" accept="image/*" className="sr-only"
                  onChange={(e) => { pickPhoto(sel.key, e.target.files?.[0]); e.target.value = ''; }} />
              </div>
            )}

            {/* Order */}
            <section aria-labelledby="order-h" className="space-y-4 border-t border-ink-100 pt-5">
              <h2 id="order-h" className="text-sm font-semibold text-text-dark">দোকানে প্রিন্ট</h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="st-copies" className="field-label">কপি</label>
                  <input id="st-copies" type="number" min={1} max={100} value={copies} className="input-field"
                    onChange={(e) => setCopies(Math.min(100, Math.max(1, Math.floor(Number(e.target.value)) || 1)))} />
                </div>
                <div>
                  <span className="field-label">রঙ</span>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-ink-50 p-1" role="group" aria-label="রঙ">
                    {[{ v: true, l: 'রঙিন' }, { v: false, l: 'সাদা-কালো' }].map((o) => (
                      <button key={o.l} type="button" aria-pressed={isColor === o.v} onClick={() => setIsColor(o.v)}
                        className={`min-h-10 whitespace-nowrap rounded-lg text-xs font-medium transition ${isColor === o.v ? 'bg-white text-text-dark shadow-sm' : 'text-ink-500'}`}>
                        {o.l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <label htmlFor="st-phone" className="field-label">মোবাইল নম্বর</label>
                <input id="st-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className="input-field" />
              </div>
              <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />
              {orderError && <Alert tone="error" onClose={() => setOrderError('')}>{orderError}</Alert>}
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-ink-500">মোট</p>
                  <p className="truncate text-lg font-semibold tabular-nums text-text-dark">
                    {total !== null ? formatBdt(total) : pricingError ? '—' : '…'}
                  </p>
                </div>
                <button type="button" onClick={order} disabled={submitting || !kioskId} className="btn-primary shrink-0">
                  {submitting ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Printer className="h-5 w-5" aria-hidden />}
                  <span className="whitespace-nowrap">{submitting ? 'পাঠানো হচ্ছে…' : 'প্রিন্ট অর্ডার'}</span>
                </button>
              </div>
              {!kioskId && <DisabledHint>দোকানে অর্ডার করতে দোকানের QR কোড স্ক্যান করুন। ডাউনলোড এখনই করা যাবে।</DisabledHint>}
              <button type="button" onClick={() => exportAs('png')} disabled={!!exporting}
                className="flex w-full items-center justify-center gap-2 text-sm font-medium text-ink-600 hover:text-text-dark sm:hidden">
                <Download className="h-4 w-4" aria-hidden /> PNG ছবি হিসেবে ডাউনলোড
              </button>
            </section>
          </div>
        </aside>
      </div>
    </div>
  );
}

function PanelHead({ icon: Icon, title, onClose }: { icon: typeof Type; title: string; onClose: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-50 text-ink-600"><Icon className="h-4 w-4" aria-hidden /></span>
      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-text-dark">{title}</h2>
      <button type="button" onClick={onClose} aria-label="বন্ধ" className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-50">
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

function LayerList({ textFields, imageFields, values, photos, onPick }: {
  textFields: TemplateField[]; imageFields: TemplateField[]; values: Record<string, string>;
  photos: Record<string, Photo>; onPick: (k: string) => void;
}) {
  const row = 'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-ink-50';
  return (
    <div>
      <h2 className="text-sm font-semibold text-text-dark">যা বদলানো যাবে</h2>
      <p className="mt-0.5 text-xs text-ink-500">একটি বেছে নিন, অথবা ডিজাইনেই ট্যাপ করুন।</p>
      <ul className="mt-3 space-y-0.5">
        {textFields.map((f) => (
          <li key={f.key}>
            <button type="button" className={row} onClick={() => onPick(f.key)}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-ink-50 text-ink-500"><Type className="h-4 w-4" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs text-ink-500">{f.label}</span>
                <span className="block truncate text-sm text-text-dark">{values[f.key] || '—'}</span>
              </span>
            </button>
          </li>
        ))}
        {imageFields.map((f) => (
          <li key={f.key}>
            <button type="button" className={row} onClick={() => onPick(f.key)}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-ink-50 text-ink-500">
                {photos[f.key]
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={photos[f.key].previewUrl} alt="" className="h-full w-full object-cover" />
                  : <ImageIcon className="h-4 w-4" aria-hidden />}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-text-dark">{f.label}</span>
              <span className="shrink-0 text-xs font-medium text-primary-dark">{photos[f.key] ? 'বদলান' : 'ছবি দিন'}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function DesignStudioPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="ডিজাইন খোলা হচ্ছে…" />}>
      <StudioContent />
    </Suspense>
  );
}
