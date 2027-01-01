'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Camera, Loader2, Printer, X } from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import PricingNotice from '@/components/PricingNotice';
import TemplatePreview, {
  type TemplatePreviewHandle,
} from '@/components/TemplatePreview';
import TokenSuccessScreen from '@/components/TokenSuccessScreen';
import { BackLink, DisabledHint, EmptyState, ErrorNotice } from '@/components/ui';
import { formatBdt, usePricing } from '@/lib/pricing';
import {
  categoryLabel,
  createTemplateOrder,
  getTemplate,
  languageLabel,
  templateUnitPrice,
  type Template,
  type TemplateField,
  uploadTemplatePhoto,
  friendlyTemplateError,
} from '@/lib/templates';
import { useJobStore } from '@/store/job.store';
import { isBdPhone, normalizePhone } from '@/lib/phoneSearch';
import { useOrderAttempt } from '@/lib/idempotency';
import { trackEvent } from '@/lib/analytics';
import { ensureBrowserImage, HEIC_ACCEPT, isHeicFile, isPhotoFile } from '@/lib/heic';

/**
 * Use one template: dynamic form from `fields`, live preview at the
 * exact paper ratio, then either
 *  - shop order: a template-studio job (slug + field values only; the
 *    backend snapshots the template, server-prices it from the same
 *    pricing table shown here, and renders on the kiosk agent after
 *    payment) → existing checkout, or
 *  - direct print of the sheet from this browser (@page size set).
 * Empty fields print as a dotted blank line, so a half-filled form
 * can still be completed by hand after printing.
 */
const BLANK = '……………………';

function TemplateUseContent() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(params.slug ?? '');
  const searchParams = useSearchParams();
  const router = useRouter();
  const kioskId = searchParams.get('kiosk') || searchParams.get('deviceId') || '';

  const { customerPhone, setCustomerPhone, setCurrentJob } = useJobStore();

  const templateQuery = useQuery({
    queryKey: ['template-detail', slug],
    queryFn: () => getTemplate(slug),
    staleTime: 5 * 60_000,
    retry: (count, err) =>
      (err as Error & { status?: number })?.status === 404 ? false : count < 2,
  });
  const template: Template | null = templateQuery.data ?? null;
  const loading = templateQuery.isLoading;
  const notFound =
    (templateQuery.error as (Error & { status?: number }) | null)?.status === 404;
  const loadError = templateQuery.isError && !notFound
    ? friendlyTemplateError(templateQuery.error)
    : '';

  const [values, setValues] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // The preview shows the customer's own file (url); the order names the
  // server's copy (stored), which is missing until the upload is done.
  const [photos, setPhotos] = useState<Record<string, { url: string; stored?: string }>>({});
  const valueOf = (f: TemplateField) =>
    (f.type === 'image' ? photos[f.key]?.stored ?? '' : values[f.key] ?? '').trim();
  const [copyCount, setCopyCount] = useState(1);
  // Designs are drawn in colour, so they start on colour; documents on B&W.
  const [colorChoice, setIsColor] = useState<boolean | null>(null);
  const isColor = colorChoice ?? template?.category === 'design';
  const [orderPhone, setOrderPhone] = useState(customerPhone || '');
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [completedJob, setCompletedJob] = useState<{
    token: string;
    jobId: string;
    totalAmount?: number;
  } | null>(null);

  const previewRef = useRef<TemplatePreviewHandle>(null);
  // One idempotency key per order attempt: a network retry of the
  // same values reuses it (backend returns the existing job), edited
  // values / a fresh order get a new key.
  const attempt = useOrderAttempt();
  const { pricing, loading: pricingLoading, error: pricingError, retry: retryPricing } =
    usePricing();
  // The admin price for this template's type, as the server charges it.
  const unitPrice = templateUnitPrice(pricing, template, isColor);
  const totalPrice = unitPrice === null ? null : unitPrice * copyCount;

  // Seed form defaults once the template arrives.
  const seededSlug = useRef('');
  useEffect(() => {
    if (!template || seededSlug.current === template.slug) return;
    seededSlug.current = template.slug;
    setValues(
      Object.fromEntries(template.fields.map((f) => [f.key, f.defaultValue ?? ''])),
    );
  }, [template]);

  const previewValues = useMemo(() => {
    if (!template) return {};
    return Object.fromEntries(
      template.fields.map((f) => [
        f.key,
        f.type === 'image' ? photos[f.key]?.url ?? ''
          : values[f.key]?.trim() ? values[f.key] : BLANK,
      ]),
    );
  }, [template, values, photos]);

  const removePhoto = (key: string) => {
    if (photos[key]) URL.revokeObjectURL(photos[key].url);
    setPhotos((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== key)));
  };
  const pickPhoto = async (key: string, picked: File | undefined) => {
    if (!picked) return;
    const problem = (text: string) => setFieldErrors((prev) => ({ ...prev, [key]: text }));
    if (!isPhotoFile(picked)) return problem('ছবির ফাইল দিন (JPG, PNG বা iPhone HEIC)।');
    if (picked.size > 15 * 1024 * 1024) return problem('ছবি ১৫ MB-এর বেশি হতে পারবে না।');
    problem('');
    try {
      const file = isHeicFile(picked) ? await ensureBrowserImage(picked) : picked;
      const url = URL.createObjectURL(file);
      removePhoto(key);
      setPhotos((prev) => ({ ...prev, [key]: { url } }));
      const { key: stored } = await uploadTemplatePhoto(file);
      // Unless it was removed or replaced meanwhile.
      setPhotos((prev) => (prev[key]?.url === url ? { ...prev, [key]: { url, stored } } : prev));
    } catch {
      removePhoto(key);
      problem('ছবি দেওয়া যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।');
    }
  };

  const validate = (): boolean => {
    if (!template) return false;
    const errors: Record<string, string> = {};
    for (const f of template.fields) {
      const v = valueOf(f);
      if (f.required && !v) {
        errors[f.key] = 'এই ঘরটি পূরণ করা আবশ্যক।';
      } else if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
        errors[f.key] = 'সঠিক ইমেইল ঠিকানা দিন।';
      } else if (v && f.type === 'tel' && !isBdPhone(v)) {
        errors[f.key] = 'সঠিক মোবাইল নম্বর দিন (01 দিয়ে শুরু, +880-ও চলবে)।';
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePrint = () => {
    // Direct print is allowed with blanks (they print as dotted lines
    // to fill by hand); only malformed email/phone values block it.
    const errors: Record<string, string> = {};
    for (const f of template?.fields ?? []) {
      const v = (values[f.key] ?? '').trim();
      if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
        errors[f.key] = 'সঠিক ইমেইল ঠিকানা দিন, অথবা ঘরটি খালি রাখুন।';
      }
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    previewRef.current?.print();
  };

  const handleOrder = async () => {
    if (!template) return;
    if (!kioskId) {
      setOrderError('দোকানের QR কোড স্ক্যান করে আসুন — কোন দোকানে প্রিন্ট হবে তা জানা দরকার।');
      return;
    }
    if (!validate()) {
      setOrderError('লাল চিহ্নিত ঘরগুলো ঠিক করে আবার চেষ্টা করুন।');
      return;
    }
    if (!isBdPhone(orderPhone)) {
      setOrderError('টোকেন ও রিপ্রিন্টের জন্য সঠিক মোবাইল নম্বর দিন (01 দিয়ে শুরু, +880-ও চলবে)।');
      return;
    }
    if (Object.values(photos).some((p) => !p.stored)) {
      setOrderError('ছবি এখনো যাচ্ছে। কয়েক সেকেন্ড পর আবার চাপুন।');
      return;
    }
    if (!attempt.lock()) return; // double-tap guard
    const phone = normalizePhone(orderPhone);
    setSubmitting(true);
    setOrderError('');
    try {
      const customerName =
        values.name?.trim() ||
        values.full_name?.trim() ||
        values.applicant_name?.trim() ||
        values.customer_name?.trim() ||
        template.title;
      // Slug + values only: backend snapshots the active template,
      // validates values against its schema and server-prices the job.
      // Tel field values go to the backend/print in canonical form.
      const orderValues = Object.fromEntries(
        template.fields.map((f) => {
          const v = valueOf(f);
          return [f.key, f.type === 'tel' && isBdPhone(v) ? normalizePhone(v) : v];
        }),
      );
      const data = await createTemplateOrder({
        kioskId,
        slug: template.slug,
        values: orderValues,
        phone,
        name: customerName,
        copyCount,
        isColor,
        clientRequestId: attempt.keyFor(
          JSON.stringify({ kioskId, slug: template.slug, orderValues, phone, copyCount, isColor }),
        ),
      });
      if (!data.token) throw new Error('টোকেন তৈরি করা যায়নি।');
      attempt.rotate();
      trackEvent('order_created', { service: 'templates' });
      setCustomerPhone(phone);
      setCurrentJob(data.token, data.jobId);
      if (data.orderId) {
        router.push(
          `/checkout?orderId=${encodeURIComponent(data.orderId)}&token=${encodeURIComponent(data.token)}`,
        );
        return;
      }
      setCompletedJob({
        token: data.token,
        jobId: data.jobId,
        totalAmount: data.totalAmount,
      });
    } catch (err) {
      setOrderError(
        (err instanceof Error ? err.message : '') ||
          'প্রিন্ট অর্ডার পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন — অথবা সরাসরি প্রিন্ট করুন।',
      );
    } finally {
      attempt.unlock();
      setSubmitting(false);
    }
  };

  if (completedJob) {
    return (
      <TokenSuccessScreen
        token={completedJob.token}
        phone={normalizePhone(orderPhone)}
        kioskId={kioskId}
        title="টেমপ্লেট প্রিন্ট অর্ডার সফল হয়েছে!"
        subtitle="আপনার ডকুমেন্ট প্রিন্ট কিউতে পাঠানো হয়েছে"
        totalAmount={completedJob.totalAmount}
        jobType="document"
      />
    );
  }

  const galleryHref = `/templates${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`;

  if (loading) return <LoadingSpinner fullPage message="টেমপ্লেট লোড হচ্ছে…" />;

  if (notFound) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <BackLink href={galleryHref} label="টেমপ্লেটতে ফিরুন" />
        <div className="mt-6">
          <EmptyState
            title="এই টেমপ্লেটটি পাওয়া যায়নি"
            body="টেমপ্লেটটি সরিয়ে ফেলা হয়ে থাকতে পারে। লাইব্রেরি থেকে অন্য টেমপ্লেট বেছে নিন।"
          >
            <Link href={galleryHref} className="btn-primary mt-4">
              সব টেমপ্লেট দেখুন
            </Link>
          </EmptyState>
        </div>
      </div>
    );
  }

  if (loadError || !template) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-10">
        <BackLink href={galleryHref} label="টেমপ্লেটতে ফিরুন" />
        <ErrorNotice>{loadError || 'টেমপ্লেট লোড করা যাচ্ছে না।'}</ErrorNotice>
        <div className="text-center">
          <button
            type="button"
            onClick={() => templateQuery.refetch()}
            className="btn-primary"
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      </div>
    );
  }

  const renderField = (f: TemplateField) => {
    const id = `template-field-${f.key}`;
    const common = {
      id,
      value: values[f.key] ?? '',
      placeholder: f.placeholder || undefined,
      'aria-invalid': Boolean(fieldErrors[f.key]) || undefined,
      'aria-describedby': fieldErrors[f.key] ? `${id}-error` : undefined,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
      ) => {
        setValues((prev) => ({ ...prev, [f.key]: e.target.value }));
        setFieldErrors((prev) => ({ ...prev, [f.key]: '' }));
      },
      className: 'input-field',
    };
    return (
      <div key={f.key}>
        <label htmlFor={id} className="field-label">
          {f.label}
          {f.required && <span className="text-red-700"> *</span>}
        </label>
        {f.type === 'image' ? (
          <div className="flex items-center gap-3">
            {photos[f.key] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photos[f.key].url} alt="আপনার দেওয়া ছবি" className="h-20 w-16 shrink-0 rounded-lg object-cover ring-1 ring-ink-200" />
            )}
            <label className="btn-ghost min-h-12 flex-1 cursor-pointer focus-within:ring-2 focus-within:ring-primary">
              <input id={id} type="file" accept={`image/*,${HEIC_ACCEPT}`} className="sr-only"
                onChange={(e) => { void pickPhoto(f.key, e.target.files?.[0]); e.target.value = ''; }} />
              {photos[f.key] && !photos[f.key].stored ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Camera className="h-5 w-5" aria-hidden />}
              {photos[f.key] && !photos[f.key].stored ? 'ছবি যাচ্ছে…' : photos[f.key] ? 'ছবি বদলান' : 'ছবি দিন'}
            </label>
            {photos[f.key] && (
              <button type="button" onClick={() => removePhoto(f.key)} aria-label="ছবি বাদ দিন" className="btn-ghost min-h-12 shrink-0 px-3">
                <X className="h-5 w-5" aria-hidden />
              </button>
            )}
          </div>
        ) : f.type === 'checkbox' ? (
          <label className="flex min-h-12 items-center gap-2 font-bold">
            <input
              id={id}
              type="checkbox"
              checked={values[f.key] === 'হ্যাঁ'}
              onChange={(e) =>
                setValues((prev) => ({
                  ...prev,
                  [f.key]: e.target.checked ? 'হ্যাঁ' : '',
                }))
              }
              className="h-5 w-5"
            />
            {f.placeholder || 'হ্যাঁ'}
          </label>
        ) : f.type === 'textarea' ? (
          <textarea {...common} rows={3} />
        ) : f.type === 'select' && f.options?.length ? (
          <select {...common}>
            <option value="">বেছে নিন</option>
            {f.options.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        ) : (
          <input
            {...common}
            type={
              f.type === 'date' || f.type === 'number' || f.type === 'tel' || f.type === 'email'
                ? f.type
                : 'text'
            }
            inputMode={f.type === 'tel' ? 'tel' : f.type === 'number' ? 'numeric' : undefined}
          />
        )}
        {fieldErrors[f.key] && (
          <p id={`${id}-error`} className="error-text">{fieldErrors[f.key]}</p>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-40 pt-6 sm:px-6 sm:pt-10">
      <BackLink href={galleryHref} label="টেমপ্লেটতে ফিরুন" />

      <div className="mb-6 mt-4 text-center">
        <div className="mb-2 flex flex-wrap justify-center gap-1.5">
          <span className="badge">{categoryLabel(template.category)}</span>
          <span className="badge">{languageLabel(template.language)}</span>
          <span className="badge">
            {template.paper}
            {String(template.orientation).toLowerCase() === 'landscape' ? ' আড়াআড়ি' : ''}
          </span>
        </div>
        <h1 className="page-title">{template.title}</h1>
        {template.description && (
          <p className="mx-auto mt-2 max-w-xl text-sm font-bold text-text-dark/75">
            {template.description}
          </p>
        )}
        <p className="mt-2 text-sm font-bold text-text-dark/75">
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Form */}
        <section aria-label="তথ্য পূরণ" className="glass-card h-fit space-y-4 p-5 sm:p-6">
          {template.fields.length === 0 ? (
            <p className="font-bold text-text-dark/75">
              এই টেমপ্লেটে পূরণ করার মতো কোনো ঘর নেই — প্রিভিউ দেখে সরাসরি প্রিন্ট করুন।
            </p>
          ) : (
            template.fields.map(renderField)
          )}

          <div className="border-t border-ink-100 pt-4">
            <h2 className="section-title mb-3">প্রিন্ট</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="template-copies" className="field-label">কপি</label>
                <input
                  id="template-copies"
                  type="number"
                  min={1}
                  max={100}
                  value={copyCount}
                  onChange={(e) =>
                    setCopyCount(Math.min(100, Math.max(1, Math.floor(Number(e.target.value)) || 1)))
                  }
                  className="input-field"
                />
              </div>
              <div>
                <span className="field-label" id="template-color-label">রঙ</span>
                <div className="flex gap-2" role="group" aria-labelledby="template-color-label">
                  {[
                    { value: false, label: 'সাদা-কালো' },
                    { value: true, label: 'রঙিন' },
                  ].map((o) => (
                    <button
                      key={o.label}
                      type="button"
                      aria-pressed={isColor === o.value}
                      onClick={() => setIsColor(o.value)}
                      className={`min-h-12 flex-1 rounded-2xl px-2 text-sm font-bold transition ${
                        isColor === o.value
                          ? 'bg-primary text-white'
                          : 'border border-ink-200 bg-white text-text-dark/70 hover:bg-white'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-3">
              <label htmlFor="template-phone" className="field-label">
                মোবাইল নম্বর *
              </label>
              <input
                id="template-phone"
                type="tel"
                inputMode="tel"
                value={orderPhone}
                onChange={(e) => setOrderPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="input-field"
              />
              <p className="hint">দোকানে অর্ডারের জন্য লাগবে; সরাসরি প্রিন্টে লাগবে না।</p>
            </div>
          </div>

          <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />
          {orderError && <ErrorNotice>{orderError}</ErrorNotice>}
        </section>

        {/* Preview */}
        <section aria-label="প্রিভিউ" className="h-fit lg:sticky lg:top-6">
          <h2 className="section-title mb-3 text-center">
            প্রিভিউ ({template.paper} পেপারের আসল অনুপাতে)
          </h2>
          <TemplatePreview ref={previewRef} template={template} values={previewValues} />
          <p className="hint mt-2 text-center">
            খালি ঘর ছাপা হবে বিন্দু-লাইন হিসেবে — পরে হাতে লিখে পূরণ করা যাবে।
          </p>
        </section>
      </div>

      {/* Sticky actions */}
      <div className="sticky-action-bar">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3">
          <div className="min-w-28">
            <p className="text-xs font-bold text-text-dark/75">মোট</p>
            <p className="text-xl font-semibold text-text-dark">
              {totalPrice !== null
                ? formatBdt(totalPrice)
                : pricingError
                  ? 'দাম জানা যাচ্ছে না'
                  : 'দাম লোড হচ্ছে…'}
            </p>
          </div>
          <button type="button" onClick={handlePrint} className="btn-ghost flex-1 sm:flex-none">
            <Printer className="h-5 w-5" aria-hidden />
            সরাসরি প্রিন্ট
          </button>
          <button
            type="button"
            onClick={handleOrder}
            disabled={submitting || !kioskId}
            className="btn-primary min-w-44 flex-1 sm:flex-none"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                অর্ডার যাচ্ছে…
              </>
            ) : (
              'দোকানে প্রিন্ট অর্ডার'
            )}
          </button>
        </div>
        {!kioskId && (
          <DisabledHint>
            দোকানে অর্ডার করতে দোকানের QR কোড স্ক্যান করে আসুন। সরাসরি প্রিন্ট এখনই করা যাবে।
          </DisabledHint>
        )}
      </div>
    </div>
  );
}

export default function TemplateUsePage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="টেমপ্লেট লোড হচ্ছে…" />}>
      <TemplateUseContent />
    </Suspense>
  );
}
