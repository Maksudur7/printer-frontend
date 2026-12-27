/**
 * Design library taxonomy — shared by the customer gallery and the admin
 * Design route. Subcategory slugs match the builtin generator
 * (Printer-backend/scripts/generate-templates.mjs) and admin imports.
 */

export const DESIGN_SUBCATEGORIES: { value: string; label: string }[] = [
  { value: 'visiting-card', label: 'ভিজিটিং কার্ড' },
  { value: 'id-card-student', label: 'ছাত্র আইডি কার্ড' },
  { value: 'id-card-office', label: 'অফিস আইডি কার্ড' },
  { value: 'id-card-member', label: 'সদস্য কার্ড' },
  { value: 'invitation-wedding', label: 'বিয়ের দাওয়াত' },
  { value: 'invitation-milad', label: 'মিলাদের দাওয়াত' },
  { value: 'certificate-achievement', label: 'কৃতিত্ব সার্টিফিকেট' },
  { value: 'certificate-course', label: 'কোর্স সার্টিফিকেট' },
  { value: 'poster-event', label: 'অনুষ্ঠানের পোস্টার' },
  { value: 'poster-coaching', label: 'কোচিং পোস্টার' },
  { value: 'leaflet-shop', label: 'দোকানের লিফলেট' },
  { value: 'leaflet-coaching', label: 'কোচিং লিফলেট' },
  { value: 'banner-shop-opening', label: 'উদ্বোধনী ব্যানার' },
  { value: 'banner-eid', label: 'ঈদ ব্যানার' },
  { value: 'banner-admission', label: 'ভর্তি ব্যানার' },
  { value: 'banner-waaz-mahfil', label: 'মাহফিল ব্যানার' },
  { value: 'shop-signboard', label: 'সাইনবোর্ড' },
  { value: 'cash-memo', label: 'ক্যাশ মেমো' },
  { value: 'invoice', label: 'ইনভয়েস' },
  { value: 'money-receipt', label: 'মানি রিসিট' },
  { value: 'letterhead', label: 'লেটারহেড' },
  { value: 'price-list', label: 'মূল্য তালিকা' },
  { value: 'menu-restaurant', label: 'রেস্টুরেন্ট মেনু' },
  { value: 'discount-coupon', label: 'ডিসকাউন্ট কুপন' },
  { value: 'product-label', label: 'প্রোডাক্ট লেবেল' },
  { value: 'admission-form', label: 'ভর্তি ফরম' },
  { value: 'wall-calendar', label: 'দেয়াল ক্যালেন্ডার' },
  { value: 'social', label: 'সোশ্যাল মিডিয়া' },
];

/** Gallery filter chips: each groups several subcategories. */
export const DESIGN_GROUPS: { id: string; label: string; subs: string[] }[] = [
  { id: 'cards', label: 'কার্ড', subs: ['visiting-card', 'id-card-student', 'id-card-office', 'id-card-member', 'discount-coupon'] },
  { id: 'invitation', label: 'দাওয়াত', subs: ['invitation-wedding', 'invitation-milad'] },
  { id: 'certificate', label: 'সার্টিফিকেট', subs: ['certificate-achievement', 'certificate-course'] },
  { id: 'poster', label: 'পোস্টার ও লিফলেট', subs: ['poster-event', 'poster-coaching', 'leaflet-shop', 'leaflet-coaching', 'social'] },
  { id: 'banner', label: 'ব্যানার', subs: ['banner-shop-opening', 'banner-eid', 'banner-admission', 'banner-waaz-mahfil', 'shop-signboard'] },
  { id: 'business', label: 'ব্যবসার কাগজ', subs: ['cash-memo', 'invoice', 'money-receipt', 'letterhead', 'price-list', 'menu-restaurant', 'product-label', 'admission-form', 'wall-calendar'] },
];

export const designSubLabel = (sub?: string | null) =>
  DESIGN_SUBCATEGORIES.find((s) => s.value === sub)?.label ?? '';

/** Subcategories that have templates, in catalog order; ones added by
 *  import (unknown to the catalog) come last so they are not lost. */
export function orderDesignSubs(present: string[]): string[] {
  const known = DESIGN_SUBCATEGORIES.map((s) => s.value);
  return [...known.filter((v) => present.includes(v)), ...present.filter((v) => !known.includes(v))];
}
