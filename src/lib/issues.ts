/** Words for a customer's problem report (server: issues.service.ts). */
export const ISSUE_REASONS: Record<string, string> = {
  NOT_PRINTED: 'প্রিন্ট পাইনি',
  BAD_QUALITY: 'ঝাপসা বা দাগ পড়েছে',
  WRONG_PRINT: 'ভুল জিনিস বা ভুল মাপ',
  WRONG_COUNT: 'পৃষ্ঠা বা কপি কম',
  PAYMENT: 'টাকা নিয়ে সমস্যা',
  OTHER: 'অন্য কিছু',
};

export const ISSUE_RESOLUTIONS: Record<string, string> = {
  REPRINTED: 'দোকান আবার প্রিন্ট দিয়েছে',
  REFUNDED: 'দোকান টাকা ফেরত দিয়েছে',
  EXPLAINED: 'দোকানের সাথে কথা বলে মিটেছে',
};

export interface OrderIssue {
  reason: string;
  note: string | null;
  status: 'OPEN' | 'RESOLVED';
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface StaffIssue extends OrderIssue {
  id: string;
  kioskId: string;
  orderNumber: number;
  serviceType: string;
  fileName: string | null;
  totalAmount: number;
  paymentStatus: string;
  shopName: string | null;
  customerName: string | null;
  phone: string | null;
  resolvedBy: string | null;
}
