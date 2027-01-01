/**
 * What this phone used last time, so a repeat print needs fewer taps.
 * Kept in this browser only; never sent anywhere by itself.
 */
export interface PrintPrefs {
  shopId?: string;
  shopName?: string;
  phone?: string;
  isColor?: boolean;
  isDuplex?: boolean;
  paperSize?: string;
  fitMode?: 'fit' | 'fill';
}

const STORAGE_KEY = 'smartprint-last-print';

export function loadPrintPrefs(): PrintPrefs {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return saved && typeof saved === 'object' ? (saved as PrintPrefs) : {};
  } catch {
    return {};
  }
}

export function savePrintPrefs(changes: PrintPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadPrintPrefs(), ...changes }));
  } catch {
    /* private mode or storage full: nothing is remembered */
  }
}
