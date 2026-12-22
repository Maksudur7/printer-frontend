'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Loader2, Lock, Save } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import {
  DESIGN_PRICE_LABELS,
  DOCUMENT_PRICE_LABELS,
  SHOP_PAYMENT_LABELS,
  SHOP_PAYMENT_METHODS,
  fetchPricing,
  formatBdt,
  invalidatePricingCache,
  normalizePaymentMethods,
  type PricingTable,
  type ShopPaymentMethod,
} from '@/lib/pricing';

/**
 * Per-shop settings: price overrides + active payment methods.
 *
 * Contract: PATCH /v1/kiosks/:deviceId/shop-settings
 *   { priceOverrides: { bwPrice, colorPrice, photo4RPrice,
 *       designPrices: {...}, documentPrices: {...} },
 *     paymentMethods: ['CASH'|'BKASH'|'NAGAD'|'CARD'] }
 * Empty input = no override (global price); saved as null so clearing
 * an old override works. Current methods come from
 * GET /v1/pricing?kiosk=<deviceId>; existing overrides are read from
 * the kiosk stats row when the backend includes them.
 */

export interface ShopPriceOverrides {
  bwPrice?: number | null;
  colorPrice?: number | null;
  photo4RPrice?: number | null;
  designPrices?: Record<string, number | null>;
  documentPrices?: Record<string, number | null>;
}

type Draft = Record<string, string>;

const draftOf = (v: number | null | undefined): string =>
  typeof v === 'number' && Number.isFinite(v) ? String(v) : '';

const mapDraft = (m?: Record<string, number | null>): Draft =>
  Object.fromEntries(Object.entries(m ?? {}).map(([k, v]) => [k, draftOf(v)]));

/** '' -> null (global); invalid -> undefined (block save). */
const parsePrice = (raw: string): number | null | undefined => {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

function PriceInput({
  id, label, value, placeholder, onChange, disabled,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block truncate text-xs font-semibold">{label}</label>
      <input
        id={id}
        type="number"
        min="0"
        step="0.5"
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="input-field mt-1 !px-3 !py-2 text-center font-semibold disabled:opacity-50"
      />
    </div>
  );
}

export default function ShopSettingsPanel({
  deviceId, name, initialOverrides, initialMethods,
  defaultOpen = false, priceLocked = false, paymentLocked = false,
}: {
  deviceId: string;
  name: string;
  initialOverrides?: ShopPriceOverrides | null;
  initialMethods?: unknown;
  defaultOpen?: boolean;
  /** Admin lock: price inputs disabled and not sent on save. */
  priceLocked?: boolean;
  /** Admin lock: payment toggles disabled and not sent on save. */
  paymentLocked?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(defaultOpen);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [global, setGlobal] = useState<PricingTable | null>(null);
  const [shopTable, setShopTable] = useState<PricingTable | null>(null);

  const [bw, setBw] = useState(draftOf(initialOverrides?.bwPrice));
  const [color, setColor] = useState(draftOf(initialOverrides?.colorPrice));
  const [photo, setPhoto] = useState(draftOf(initialOverrides?.photo4RPrice));
  const [design, setDesign] = useState<Draft>(mapDraft(initialOverrides?.designPrices));
  const [documentPrices, setDocumentPrices] = useState<Draft>(mapDraft(initialOverrides?.documentPrices));
  const [methods, setMethods] = useState<ShopPaymentMethod[]>(
    normalizePaymentMethods(initialMethods) ?? [...SHOP_PAYMENT_METHODS],
  );
  const methodsTouched = useRef(false);

  // Load global (placeholder) + this shop's effective table (methods)
  // only when first opened — kiosk grid can be long.
  useEffect(() => {
    if (!open || loaded) return;
    Promise.allSettled([fetchPricing(false, null), fetchPricing(true, deviceId)])
      .then(([g, s]) => {
        if (g.status === 'fulfilled') setGlobal(g.value);
        if (s.status === 'fulfilled') {
          setShopTable(s.value);
          const active = normalizePaymentMethods(s.value.paymentMethods);
          if (active && !methodsTouched.current) setMethods(active);
        }
      })
      .finally(() => {
        setLoading(false);
        setLoaded(true);
      });
  }, [open, loaded, deviceId]);

  const designKeys = Object.keys(global?.basePrices?.design ?? DESIGN_PRICE_LABELS);
  const documentKeys = Object.keys(global?.basePrices?.document ?? DOCUMENT_PRICE_LABELS);
  const globalPlaceholder = (v?: number) =>
    typeof v === 'number' ? `সাধারণ ${formatBdt(v)}` : 'সাধারণ দাম';

  const toggleMethod = (m: ShopPaymentMethod) => {
    methodsTouched.current = true;
    setMethods((prev) => {
      const next = prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m];
      return SHOP_PAYMENT_METHODS.filter((x) => next.includes(x));
    });
  };

  const save = async () => {
    if (!paymentLocked && methods.length === 0) {
      setNotice({ type: 'error', text: 'কমপক্ষে একটি পেমেন্ট মাধ্যম চালু রাখুন।' });
      return;
    }
    const buildMap = (draft: Draft, keys: string[]) => {
      const out: Record<string, number | null> = {};
      for (const k of keys) {
        const v = parsePrice(draft[k] ?? '');
        if (v === undefined) return null;
        out[k] = v;
      }
      return out;
    };
    const bwPrice = parsePrice(bw);
    const colorPrice = parsePrice(color);
    const photo4RPrice = parsePrice(photo);
    const designPrices = buildMap(design, designKeys);
    const docPrices = buildMap(documentPrices, documentKeys);
    if (bwPrice === undefined || colorPrice === undefined ||
        photo4RPrice === undefined || !designPrices || !docPrices) {
      setNotice({ type: 'error', text: 'দাম ০ বা তার বেশি হতে হবে। খালি রাখলে সাধারণ দাম চলবে।' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await apiClient.patch(
        `/v1/kiosks/${encodeURIComponent(deviceId)}/shop-settings`,
        {
          ...(priceLocked ? {} : {
            priceOverrides: {
              bwPrice, colorPrice, photo4RPrice,
              designPrices, documentPrices: docPrices,
            },
          }),
          ...(paymentLocked ? {} : { paymentMethods: methods }),
        },
      );
      invalidatePricingCache();
      setNotice({ type: 'success', text: `${name}-এর সেটিংস সংরক্ষণ হয়েছে।` });
      // Re-read effective table so placeholders/methods stay honest.
      fetchPricing(true, deviceId).then(setShopTable).catch(() => {});
    } catch (err) {
      setNotice({
        type: 'error',
        text: `সংরক্ষণ হয়নি${err instanceof Error && err.message ? ` (${err.message})` : ''}। আবার চেষ্টা করুন।`,
      });
    } finally {
      setSaving(false);
    }
  };

  const shopNow = shopTable && global && (
    shopTable.print.bwPerPage !== global.print.bwPerPage ||
    shopTable.print.colorPerPage !== global.print.colorPerPage ||
    shopTable.photo.base4RPrice !== global.photo.base4RPrice
  )
    ? `এই দোকানে এখন: সাদা-কালো ${formatBdt(shopTable.print.bwPerPage)} · রঙিন ${formatBdt(shopTable.print.colorPerPage)} · ছবি ${formatBdt(shopTable.photo.base4RPrice)}`
    : null;

  return (
    <div className="mt-4 rounded-2xl border border-ink-100 bg-white">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open && !loaded) setLoading(true);
          setOpen((v) => !v);
        }}
        className="flex min-h-12 w-full items-center justify-between px-4 text-sm font-semibold"
      >
        দোকানের দাম ও পেমেন্ট
        <ChevronDown size={18} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-ink-100 px-4 py-4">
          {loading ? (
            <p className="flex items-center gap-2 text-sm font-bold">
              <Loader2 size={16} className="animate-spin" aria-hidden /> লোড হচ্ছে…
            </p>
          ) : (
            <>
              <p className="text-xs font-bold opacity-75">
                খালি রাখলে সাধারণ দাম চলবে।{shopNow ? ` ${shopNow}` : ''}
              </p>
              {(priceLocked || paymentLocked) && (
                <p className="flex items-center gap-1.5 rounded-xl bg-amber-100 p-2.5 text-xs font-semibold text-amber-900">
                  <Lock size={14} aria-hidden />
                  {priceLocked && paymentLocked
                    ? 'দাম ও পেমেন্ট বদলানো বন্ধ আছে — উপরে তালা খুলুন।'
                    : priceLocked
                      ? 'দাম বদলানো বন্ধ আছে — উপরে তালা খুলুন।'
                      : 'পেমেন্ট বদলানো বন্ধ আছে — উপরে তালা খুলুন।'}
                </p>
              )}

              <div className="grid grid-cols-3 gap-2">
                <PriceInput id={`bw-${deviceId}`} label="সাদা-কালো (৳)" value={bw}
                  placeholder={globalPlaceholder(global?.basePrices?.bwPrice ?? global?.print.bwPerPage)}
                  onChange={setBw} disabled={priceLocked} />
                <PriceInput id={`color-${deviceId}`} label="রঙিন (৳)" value={color}
                  placeholder={globalPlaceholder(global?.basePrices?.colorPrice ?? global?.print.colorPerPage)}
                  onChange={setColor} disabled={priceLocked} />
                <PriceInput id={`photo-${deviceId}`} label="ছবি 4R (৳)" value={photo}
                  placeholder={globalPlaceholder(global?.basePrices?.photo4RPrice ?? global?.photo.base4RPrice)}
                  onChange={setPhoto} disabled={priceLocked} />
              </div>

              <div>
                <p className="text-xs font-semibold">ডিজাইন (৳)</p>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {designKeys.map((k) => (
                    <PriceInput key={k} id={`design-${deviceId}-${k}`}
                      label={DESIGN_PRICE_LABELS[k] ?? k}
                      value={design[k] ?? ''}
                      placeholder={globalPlaceholder(global?.basePrices?.design?.[k])}
                      onChange={(v) => setDesign({ ...design, [k]: v })} disabled={priceLocked} />
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold">ডকুমেন্ট (৳)</p>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {documentKeys.map((k) => (
                    <PriceInput key={k} id={`doc-${deviceId}-${k}`}
                      label={DOCUMENT_PRICE_LABELS[k] ?? k}
                      value={documentPrices[k] ?? ''}
                      placeholder={globalPlaceholder(global?.basePrices?.document?.[k])}
                      onChange={(v) => setDocumentPrices({ ...documentPrices, [k]: v })} disabled={priceLocked} />
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold">পেমেন্ট মাধ্যম</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {SHOP_PAYMENT_METHODS.map((m) => {
                    const on = methods.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-label={`${SHOP_PAYMENT_LABELS[m]} ${on ? 'চালু' : 'বন্ধ'}`}
                        disabled={paymentLocked}
                        onClick={() => toggleMethod(m)}
                        className={`min-h-12 rounded-full border-2 px-3 text-sm font-semibold transition disabled:opacity-50 ${
                          on
                            ? 'border-primary bg-primary text-white'
                            : 'border-ink-200 bg-white text-ink-500'
                        }`}
                      >
                        {SHOP_PAYMENT_LABELS[m]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {notice && (
                <p role={notice.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-xl p-3 text-sm font-bold ${
                    notice.type === 'success'
                      ? 'bg-secondary/30 text-primary-dark'
                      : 'bg-red-50 text-red-700'
                  }`}>
                  {notice.text}
                </p>
              )}

              <button
                type="button"
                disabled={saving || (priceLocked && paymentLocked)}
                onClick={save}
                className="btn-primary min-h-12 w-full text-sm disabled:opacity-60"
              >
                {saving
                  ? <><Loader2 size={16} className="animate-spin" aria-hidden /> সংরক্ষণ হচ্ছে…</>
                  : <><Save size={16} aria-hidden /> সংরক্ষণ করুন</>}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
