export interface User {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN' | 'OPERATOR';
  avatar?: string;
  isApproved?: boolean;
}

// ─── Kiosk ───────────────────────────────────────────────
export type KioskStatus =
  | 'ONLINE'
  | 'OFFLINE'
  | 'MAINTENANCE'
  | 'OUT_OF_PAPER'
  | 'OUT_OF_INK'
  | 'SYSTEM_ERROR';

export interface Kiosk {
  id: string;
  deviceId: string;
  name: string;
  location?: string | null;
  status: KioskStatus;
  /** null until the shop PC has reported. */
  paperLevel: number | null;
  inkLevel: number | null;
  qrCodeUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Order ───────────────────────────────────────────────
export type PrintStatus =
  | 'WAITING_FOR_PAYMENT'
  | 'QUEUED'
  | 'PRINTING'
  | 'COMPLETED'
  | 'FAILED';

export type PaymentStatus =
  | 'PENDING'
  | 'PARTIAL'
  | 'COMPLETED'
  | 'FAILED'
  | 'REFUNDED';

export interface Order {
  id: string;
  orderNumber?: number;
  kioskId: string;
  fileName: string;
  fileUrl?: string | null;
  pageCount: number;
  copyCount: number;
  isColor: boolean;
  isDuplex?: boolean;
  orientation?: string;
  paperSize?: string;
  fitMode?: string;
  userEmail?: string | null;
  userPhone?: string | null;
  totalAmount: number;
  paidAmount?: number;
  paymentStatus: PaymentStatus;
  printStatus: PrintStatus;
  /** Queue info when the backend provides it (tolerant/optional). */
  queuePosition?: number | null;
  jobsAhead?: number | null;
  estimatedMinutes?: number | null;
  etaMinutes?: number | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Payment ─────────────────────────────────────────────
export type PaymentMethod =
  | 'CASH'
  | 'BKASH'
  | 'NAGAD'
  | 'SSLCOMMERZ'
  | 'STRIPE';

export interface PaymentInitiateResponse {
  paymentUrl?: string;
  message: string;
  success?: boolean;
  url?: string | null;
}

// ─── API Error ───────────────────────────────────────────
export interface ApiErrorResponse {
  message: string;
  statusCode: number;
}
