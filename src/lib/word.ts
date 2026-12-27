import { apiClient } from './apiClient';

/** What the server converts at most (order/word-to-pdf.ts). */
const MAX_WORD_BYTES = 20 * 1024 * 1024;

export function isWordFile(file: File): boolean {
  return /\.docx?$/i.test(file.name);
}

/**
 * The PDF of a Word file, made by the server, so that the page count,
 * preview and price shown are those of the real print. Throws an Error
 * with a message for the customer.
 */
export async function wordFileToPdf(file: File, shopId: string): Promise<File> {
  if (file.size > MAX_WORD_BYTES) {
    throw new Error('Word ফাইল ২০ MB এর বেশি হতে পারবে না। PDF হিসেবে সেভ করে দিন।');
  }
  const form = new FormData();
  form.append('kioskId', shopId);
  form.append('file', file);
  const res = await apiClient.post<{ pdf: string }>('/v1/order/word-to-pdf', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 180_000,
  });
  const bytes = Uint8Array.from(atob(res.data.pdf), (c) => c.charCodeAt(0));
  return new File([bytes], file.name.replace(/\.docx?$/i, '.pdf'), {
    type: 'application/pdf',
    lastModified: file.lastModified,
  });
}
