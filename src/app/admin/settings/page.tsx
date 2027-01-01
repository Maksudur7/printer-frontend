'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CreditCard, Loader2, Megaphone, Power, RefreshCw, Save, Shield, ShieldAlert,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import {
  DESIGN_PRICE_LABELS as DESIGN_LABELS,
  DOCUMENT_PRICE_LABELS as DOCUMENT_LABELS,
  fetchPricing, formatBdt, type PricingTable,
} from '@/lib/pricing';
import {
  EMPTY_BANNER,
  SERVICE_LABELS,
  invalidateSiteConfig,
  normalizeBanner,
  normalizeServices,
  type HomeBanner,
  type ServiceToggles,
} from '@/lib/siteConfig';
import { env } from '@/lib/env';
import ChangePasswordPanel from '@/components/admin/ChangePasswordPanel';

/**
 * ALL prices on one page (print / photo / design / document) plus
 * service on-off switches and the home banner editor.
 *
 * Exact contract: current values from GET /v1/config (flat prices +
 * designPrices/documentPrices/services/banner) and GET /v1/pricing
 * (basePrices + the charged design/document/photo tables). Save is
 * PATCH /v1/config { bwPrice, colorPrice, photo4RPrice,
 * paperThreshold, designPrices, documentPrices,
 * services:{photo,upload,design,document,templates,suit},
 * banner:{title,text,active} }, then re-read and verify.
 * designPrices/documentPrices are BASE prices; double-side, colour
 * and photo-preset prices are derived by the backend and shown
 * read-only so the admin sees the charged numbers too.
 */

const PHOTO_LABELS: Record<string, string> = {
  passport: 'পাসপোর্ট',
  nid: 'NID / ই-পাসপোর্ট',
  bd_passport_45x55: 'বাংলাদেশি পাসপোর্ট ফর্ম (৪৫×৫৫)',
  stamp: 'স্ট্যাম্প',
  job: 'চাকরি / CV',
  us_visa: 'US ভিসা',
  '4r': 'সাধারণ ছবি 4R',
  family_4r: 'ফ্যামিলি ছবি',
  frame_8x10: 'ফ্রেমের ছবি',
};

type PriceMap = Record<string, string>;

const toPriceMap = (entries: [string, number][]): PriceMap =>
  Object.fromEntries(entries.map(([k, v]) => [k, String(v)]));

function PriceField({
  id, label, value, onChange, hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="field-label">{label} (৳)</label>
      <input
        id={id}
        type="number"
        min="0"
        step="0.5"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-field"
      />
      {hint && <p className="text-xs font-bold opacity-75">{hint}</p>}
    </div>
  );
}

function Toggle({
  checked, label, onToggle,
}: {
  checked: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${label} ${checked ? 'চালু' : 'বন্ধ'}`}
      onClick={onToggle}
      className={`relative h-9 w-16 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-primary' : 'bg-ink-300'
      }`}
    >
      <span
        aria-hidden
        className={`absolute top-1 h-7 w-7 rounded-full bg-white shadow transition-all ${
          checked ? 'left-8' : 'left-1'
        }`}
      />
      <span className="sr-only">{checked ? 'চালু' : 'বন্ধ'}</span>
    </button>
  );
}

export default function SettingsPage() {
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [pricingError, setPricingError] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'warn'; text: string } | null>(null);

  const [bwPrice, setBwPrice] = useState('');
  const [colorPrice, setColorPrice] = useState('');
  const [photo4RPrice, setPhoto4RPrice] = useState('');
  const [paperThreshold, setPaperThreshold] = useState('');
  const [photoPresetPrices, setPhotoPresetPrices] = useState<PriceMap>({});
  const [designPrices, setDesignPrices] = useState<PriceMap>({});
  const [designCharged, setDesignCharged] = useState<Record<string, { unit: number; double: number }>>({});
  const [documentPrices, setDocumentPrices] = useState<PriceMap>({});
  const [documentCharged, setDocumentCharged] = useState<Record<string, { unit: number; color: number }>>({});
  const [services, setServices] = useState<ServiceToggles | null>(null);
  const [banner, setBanner] = useState<HomeBanner>({ ...EMPTY_BANNER });

  const applyPricing = useCallback((t: PricingTable) => {
    setPhotoPresetPrices(toPriceMap(
      Object.values(t.photo.presets).map((p) => [p.preset, p.unitPrice]),
    ));
    // Editable values are the BASE prices; charged tables are derived.
    if (t.basePrices?.design) {
      setDesignPrices(toPriceMap(Object.entries(t.basePrices.design)));
    }
    if (t.basePrices?.document) {
      setDocumentPrices(toPriceMap(Object.entries(t.basePrices.document)));
    }
    setDesignCharged(Object.fromEntries(
      Object.values(t.design).map((d) => [d.serviceType, { unit: d.unitPrice, double: d.doubleSideUnitPrice }]),
    ));
    setDocumentCharged(Object.fromEntries(
      Object.values(t.document).map((d) => [d.docType, { unit: d.unitPricePerPage, color: d.colorUnitPricePerPage }]),
    ));
  }, []);

  const fetchAll = useCallback(async () => {
    setFetching(true);
    setLoadError('');
    setPricingError(false);
    try {
      const res = await apiClient.get('/v1/config');
      const raw = (res.data?.config ?? res.data ?? {}) as Record<string, unknown>;
      setBwPrice(String(raw.bwPrice ?? ''));
      setColorPrice(String(raw.colorPrice ?? ''));
      setPhoto4RPrice(String(raw.photo4RPrice ?? ''));
      setPaperThreshold(String(raw.paperThreshold ?? ''));
      setServices(normalizeServices(raw));
      setBanner(normalizeBanner(raw));
      const cfgDesign = raw.designPrices as Record<string, number> | undefined;
      const cfgDocument = raw.documentPrices as Record<string, number> | undefined;
      if (cfgDesign) setDesignPrices(toPriceMap(Object.entries(cfgDesign)));
      if (cfgDocument) setDocumentPrices(toPriceMap(Object.entries(cfgDocument)));
    } catch (err) {
      // Do not present defaults as live config: saving them would
      // silently overwrite the real fleet pricing.
      setLoadError((err instanceof Error ? err.message : '') || 'সেটিংস লোড করা যায়নি।');
    }
    try {
      applyPricing(await fetchPricing(true, null));
    } catch {
      setPricingError(true);
    } finally {
      setFetching(false);
    }
  }, [applyPricing]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const parseMap = (map: PriceMap): Record<string, number> | null => {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(map)) {
      const n = Number(v);
      if (!Number.isFinite(n) || n <= 0 || n > 100000) return null;
      out[k] = n;
    }
    return out;
  };

  const handleSave = async () => {
    const bw = Number(bwPrice);
    const color = Number(colorPrice);
    const photo = Number(photo4RPrice);
    const threshold = Number(paperThreshold);
    const design = parseMap(designPrices);
    const document = parseMap(documentPrices);
    if (
      ![bw, color, photo].every((n) => Number.isFinite(n) && n > 0 && n <= 100000) ||
      !Number.isFinite(threshold) || threshold < 0 || threshold > 100 ||
      !design || !document ||
      !services
    ) {
      setMessage({ type: 'error', text: 'সব দাম ০-এর বেশি হতে হবে, কাগজের সীমা ০–১০০%।' });
      return;
    }
    if (banner.enabled && !banner.title.trim()) {
      setMessage({ type: 'error', text: 'ব্যানার চালু রাখলে শিরোনাম লিখতে হবে।' });
      return;
    }
    setSaving(true);
    setMessage(null);
    const payload = {
      bwPrice: bw,
      colorPrice: color,
      photo4RPrice: photo,
      paperThreshold: threshold,
      designPrices: design,
      documentPrices: document,
      services: {
        photo: services.photo,
        upload: services.print,
        design: services.design,
        document: services.document,
        templates: services.templates,
        suit: services.suit,
      },
      banner: {
        title: banner.title.trim(),
        text: banner.subtitle.trim(),
        active: banner.enabled,
      },
    };
    try {
      await apiClient.patch('/v1/config', payload);
      invalidateSiteConfig();

      // Verify what actually persisted; never claim a section saved
      // when the backend ignored it.
      const notSaved: string[] = [];
      try {
        const res = await apiClient.get('/v1/config');
        const raw = (res.data?.config ?? res.data ?? {}) as Record<string, unknown>;
        if (Number(raw.bwPrice) !== bw || Number(raw.colorPrice) !== color ||
            Number(raw.photo4RPrice) !== photo) {
          notSaved.push('প্রিন্ট/ছবির মূল দাম');
        }
        const savedServices = normalizeServices(raw);
        if ((['photo', 'print', 'design', 'document', 'templates', 'suit'] as const)
          .some((k) => savedServices[k] !== services[k])) {
          notSaved.push('সার্ভিস চালু/বন্ধ');
        }
        const savedBanner = normalizeBanner(raw);
        if (savedBanner.enabled !== banner.enabled ||
            savedBanner.title !== banner.title.trim() ||
            savedBanner.subtitle !== banner.subtitle.trim()) {
          notSaved.push('হোম ব্যানার');
        }
        const echoed = (key: string, expected: Record<string, number>) => {
          const got = raw[key] as Record<string, unknown> | undefined;
          if (!got || typeof got !== 'object') return false;
          return Object.entries(expected).every(([k, v]) => Number(got[k]) === v);
        };
        if (!echoed('designPrices', design)) notSaved.push('ডিজাইনের দাম');
        if (!echoed('documentPrices', document)) notSaved.push('ডকুমেন্টের দাম');
      } catch {
        notSaved.push('যাচাই (সার্ভার থেকে আবার পড়া যায়নি)');
      }

      if (notSaved.length === 0) {
        setMessage({ type: 'success', text: 'সব সেটিংস সংরক্ষণ হয়েছে এবং সার্ভারে যাচাই হয়েছে।' });
      } else {
        setMessage({
          type: 'warn',
          text: `সংরক্ষণের অনুরোধ গেছে, কিন্তু এই অংশগুলো সার্ভারে এখনো সেভ হচ্ছে না: ${notSaved.join(', ')}। ব্যাকএন্ডে এই ফিল্ডগুলো চালু হলেই এখান থেকে কাজ করবে — ততক্ষণ পুরনো দাম/নিয়মই চলবে।`,
        });
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: (err instanceof Error ? err.message : '') || 'সেটিংস সংরক্ষণ করা যায়নি।',
      });
    } finally {
      setSaving(false);
    }
  };

  if (fetching) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center">
        <Loader2 className="mb-4 animate-spin text-primary-dark" size={40} aria-hidden />
        <p className="text-sm font-semibold text-ink-500">সেটিংস লোড হচ্ছে…</p>
      </div>
    );
  }

  const sectionTitle = 'flex items-center gap-3 text-xl font-bold tracking-tight';

  return (
    <div className="max-w-5xl space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">সিস্টেম <span className="text-primary-dark">সেটিংস</span></h1>
          <p className="text-xs font-semibold text-ink-500">সব দাম, সার্ভিস চালু/বন্ধ ও হোম ব্যানার — এক পেজেই</p>
        </div>
        <button
          type="button"
          aria-label="সেটিংস আবার লোড করুন"
          onClick={fetchAll}
          className="glass-panel p-4 transition-all hover:bg-ink-50"
        >
          <RefreshCw size={20} aria-hidden />
        </button>
      </div>

      <div className="space-y-6">
        {(!env.SUPPORT_PHONE && !env.SUPPORT_EMAIL) || !env.APP_URL ? (
          <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900">
            লঞ্চের আগে হোস্টিং (Vercel) env-এ সেট করে redeploy করুন:
            {!env.SUPPORT_PHONE && !env.SUPPORT_EMAIL
              ? ' NEXT_PUBLIC_SUPPORT_PHONE (আসল সাপোর্ট নম্বর — না থাকলে footer/contact-এ নম্বর দেখাবে না);'
              : ''}
            {!env.APP_URL
              ? ' NEXT_PUBLIC_APP_URL (আসল সাইট URL — না থাকলে sitemap/OG/canonical বাদ যাবে, localhost কখনোই নয়)।'
              : ''}
          </div>
        ) : null}
        {loadError && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-bold text-red-700">
            <span>সেটিংস লোড করা যায়নি। ভুল দাম বসে যাওয়া ঠেকাতে সংরক্ষণ বন্ধ রাখা হয়েছে — আবার চেষ্টা করুন।</span>
            <button type="button" onClick={fetchAll} className="min-h-12 shrink-0 px-3 font-bold underline underline-offset-2">আবার চেষ্টা করুন</button>
          </div>
        )}
        {pricingError && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900">
            <span>ডিজাইন/ডকুমেন্টের বর্তমান দাম লোড হয়নি — ওই অংশের ঘর খালি থাকলে সংরক্ষণ হবে না।</span>
            <button type="button" onClick={fetchAll} className="min-h-12 shrink-0 px-3 font-bold underline underline-offset-2">আবার চেষ্টা করুন</button>
          </div>
        )}
        {message && (
          <div
            role={message.type === 'success' ? 'status' : 'alert'}
            className={`rounded-2xl border p-4 text-sm font-bold ${
              message.type === 'success'
                ? 'border-secondary/60 bg-secondary/30 text-primary-dark'
                : message.type === 'warn'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {message.text}
          </div>
        )}

        <ChangePasswordPanel />

        <section aria-label="প্রিন্টের দাম" className="glass-card space-y-6 p-8">
          <h2 className={sectionTitle}>
            <CreditCard className="text-primary-dark" size={24} aria-hidden />
            প্রিন্টের দাম (প্রতি পৃষ্ঠা)
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <PriceField id="bw-price" label="সাদা-কালো" value={bwPrice} onChange={setBwPrice} />
            <PriceField id="color-price" label="রঙিন" value={colorPrice} onChange={setColorPrice} />
          </div>
        </section>

        <section aria-label="ছবির দাম" className="glass-card space-y-6 p-8">
          <h2 className={sectionTitle}>
            <CreditCard className="text-primary-dark" size={24} aria-hidden />
            ছবির দাম
          </h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <PriceField
              id="photo-price"
              label="ছবি 4R বেস দাম"
              value={photo4RPrice}
              onChange={setPhoto4RPrice}
              hint="পাসপোর্ট/NID/স্ট্যাম্পসহ সব ছবির দাম এই বেস দাম থেকে হিসাব হয়।"
            />
          </div>
          {Object.keys(photoPresetPrices).length > 0 && (
            <>
              <p className="text-sm font-bold opacity-75">
                ধরন অনুযায়ী দাম বেস দাম থেকে হিসাব হয় — কাস্টমার যা দেখে ও দেয়:
              </p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(photoPresetPrices).map(([key, value]) => (
                  <span key={key} className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold">
                    {PHOTO_LABELS[key] ?? key}: {formatBdt(Number(value))}
                  </span>
                ))}
              </div>
            </>
          )}
        </section>

        <section aria-label="ডিজাইনের দাম" className="glass-card space-y-6 p-8">
          <h2 className={sectionTitle}>
            <CreditCard className="text-primary-dark" size={24} aria-hidden />
            ডিজাইনের দাম (প্রতি পিস)
          </h2>
          {Object.keys(designPrices).length === 0 ? (
            <p className="font-bold opacity-75">দামের তালিকা লোড হয়নি — উপরে আবার চেষ্টা করুন।</p>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {Object.entries(designPrices).map(([key, value]) => (
                <PriceField
                  key={key}
                  id={`design-${key}`}
                  label={`${DESIGN_LABELS[key] ?? key} (বেস দাম)`}
                  value={value}
                  onChange={(v) => setDesignPrices({ ...designPrices, [key]: v })}
                  hint={designCharged[key]
                    ? `কাস্টমার দেয়: এক পিঠ ${formatBdt(designCharged[key].unit)} · দুই পিঠ ${formatBdt(designCharged[key].double)}`
                    : undefined}
                />
              ))}
            </div>
          )}
        </section>

        <section aria-label="ডকুমেন্টের দাম" className="glass-card space-y-6 p-8">
          <h2 className={sectionTitle}>
            <CreditCard className="text-primary-dark" size={24} aria-hidden />
            ডকুমেন্টের দাম (প্রতি পৃষ্ঠা)
          </h2>
          {Object.keys(documentPrices).length === 0 ? (
            <p className="font-bold opacity-75">দামের তালিকা লোড হয়নি — উপরে আবার চেষ্টা করুন।</p>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {Object.entries(documentPrices).map(([key, value]) => (
                <PriceField
                  key={key}
                  id={`doc-${key}`}
                  label={`${DOCUMENT_LABELS[key] ?? key} (বেস দাম)`}
                  value={value}
                  onChange={(v) => setDocumentPrices({ ...documentPrices, [key]: v })}
                  hint={documentCharged[key]
                    ? `কাস্টমার দেয়: সাদা-কালো ${formatBdt(documentCharged[key].unit)}/পৃষ্ঠা · রঙিন ${formatBdt(documentCharged[key].color)}/পৃষ্ঠা`
                    : undefined}
                />
              ))}
            </div>
          )}
        </section>

        <section aria-label="সার্ভিস চালু বন্ধ" className="glass-card space-y-6 p-8">
          <h2 className={sectionTitle}>
            <Power className="text-primary-dark" size={24} aria-hidden />
            সার্ভিস চালু / বন্ধ
          </h2>
          <p className="text-sm font-bold opacity-75">
            বন্ধ করা সার্ভিস কাস্টমারের হোম পেজে দেখা যাবে না। স্যুট সার্ভিস শুরুতে বন্ধ থাকে —
            আসল স্যুটের ছবি তৈরি হলেই চালু করুন।
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {services && (['photo', 'print', 'design', 'document', 'templates', 'suit'] as const).map((key) => (
              <div key={key} className="glass-panel flex items-center justify-between gap-3 p-4">
                <span className="text-sm font-semibold">
                  {SERVICE_LABELS[key]}
                  <span className={`ml-2 text-xs font-bold ${services[key] ? 'text-primary-dark' : 'text-red-700'}`}>
                    {services[key] ? 'চালু' : 'বন্ধ'}
                  </span>
                </span>
                <Toggle
                  checked={services[key]}
                  label={SERVICE_LABELS[key]}
                  onToggle={() => setServices({ ...services, [key]: !services[key] })}
                />
              </div>
            ))}
          </div>
        </section>

        <section aria-label="হোম ব্যানার" className="glass-card space-y-6 p-8">
          <h2 className={sectionTitle}>
            <Megaphone className="text-primary-dark" size={24} aria-hidden />
            হোম পেজের ব্যানার / অফার
          </h2>
          <div className="glass-panel flex items-center justify-between gap-3 p-4">
            <span className="text-sm font-semibold">ব্যানার দেখান</span>
            <Toggle
              checked={banner.enabled}
              label="ব্যানার"
              onToggle={() => setBanner({ ...banner, enabled: !banner.enabled })}
            />
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="banner-title" className="field-label">শিরোনাম</label>
              <input
                id="banner-title"
                value={banner.title}
                onChange={(e) => setBanner({ ...banner, title: e.target.value })}
                placeholder="যেমন: আজ পাসপোর্ট ছবিতে ছাড়!"
                className="input-field"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="banner-subtitle" className="field-label">ছোট লেখা</label>
              <input
                id="banner-subtitle"
                value={banner.subtitle}
                onChange={(e) => setBanner({ ...banner, subtitle: e.target.value })}
                placeholder="যেমন: ৪ কপি মাত্র ৳৪০"
                className="input-field"
              />
            </div>
          </div>
          {banner.enabled && banner.title.trim() && (
            <div aria-label="ব্যানারের প্রিভিউ" className="rounded-2xl bg-primary p-5 text-white">
              <p className="text-xl font-semibold">{banner.title}</p>
              {banner.subtitle && <p className="mt-1 font-medium">{banner.subtitle}</p>}
            </div>
          )}
        </section>

        <section aria-label="কাগজের সতর্কতা" className="glass-card space-y-6 p-8">
          <h2 className={sectionTitle}>
            <Shield className="text-primary-dark" size={24} aria-hidden />
            কাগজ কমের সতর্কতা
          </h2>
          <div className="glass-panel flex items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-semibold">কাগজ এই শতাংশের নিচে গেলে সতর্কতা</p>
              <p className="text-xs font-bold text-ink-500">মেশিন নিজে থেকে বন্ধ হয়ে যাবে</p>
            </div>
            <input
              type="number"
              min="0"
              max="100"
              aria-label="কাগজের সীমা শতাংশ"
              value={paperThreshold}
              onChange={(e) => setPaperThreshold(e.target.value)}
              className="w-20 rounded-xl border-none bg-white p-3 text-center font-semibold"
            />
          </div>
        </section>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !!loadError || !services}
          className="btn-primary flex w-full items-center justify-center gap-3 py-5 shadow-lg disabled:opacity-50"
        >
          {saving ? <RefreshCw className="animate-spin" aria-hidden /> : <Save size={20} aria-hidden />}
          {saving ? 'সংরক্ষণ হচ্ছে…' : 'সব সেটিংস সংরক্ষণ করুন'}
        </button>

        <div className="glass-card flex items-start gap-4 border-accent/50 p-6">
          <ShieldAlert className="shrink-0 text-accent-dark" size={24} aria-hidden />
          <div>
            <p className="text-sm font-semibold text-accent-dark">সতর্কতা: সবার জন্য প্রযোজ্য বদল</p>
            <p className="mt-1 text-xs font-bold leading-relaxed text-ink-500">
              এই বদল সব দোকানের মেশিনে সঙ্গে সঙ্গে প্রযোজ্য হবে। দাম বদলানোর আগে দোকানগুলোকে জানিয়ে দিন।
              {bwPrice && <> বর্তমান সাদা-কালো দাম {formatBdt(Number(bwPrice) || 0)}/পৃষ্ঠা।</>}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
