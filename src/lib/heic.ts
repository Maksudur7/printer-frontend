/**
 * iPhone HEIC/HEIF support.
 *
 * Browsers (except Safari) cannot preview HEIC, and the backend/AI
 * pipeline accepts JPG/PNG only, so HEIC files are converted to JPEG
 * in the customer's own browser before preview/upload. The converter
 * (heic2any, libheif WASM ~1.4 MB) is dynamically imported, so it is
 * downloaded only when a customer actually picks a HEIC file — never
 * in the main bundle. The original HEIC never leaves the phone.
 */

const HEIC_EXTENSIONS = ['.heic', '.heif', '.hif'];
const HEIC_MIME_TYPES = new Set([
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
]);

/** accept="" value fragment for photo inputs (extension + MIME: iOS
 *  Safari sometimes reports an empty type for HEIC from Files). */
export const HEIC_ACCEPT = '.heic,.heif,image/heic,image/heif';

/** Honest Bengali fallback shown when conversion is impossible. */
export const HEIC_CONVERSION_FAILED_MESSAGE =
  'এই HEIC ছবিটি রূপান্তর করা যায়নি। iPhone-এ Settings → Camera → Formats → Most Compatible করে আবার ছবি তুলুন, অথবা ছবিটি JPG/PNG করে আবার দিন। দোকানের সহায়তাও নিতে পারেন।';

export function isHeicFile(file: File): boolean {
  const name = file.name.toLowerCase();
  if (HEIC_EXTENSIONS.some((ext) => name.endsWith(ext))) return true;
  return HEIC_MIME_TYPES.has(file.type.toLowerCase());
}

/** True for files a photo flow can accept (HEIC included, pre-conversion). */
export function isPhotoFile(file: File): boolean {
  return file.type.startsWith('image/') || isHeicFile(file);
}

/**
 * Return a browser/backend-safe image file: HEIC/HEIF converted to
 * JPEG (quality 0.92), anything else returned unchanged.
 * Throws an Error with a Bengali, customer-readable message on failure.
 */
export async function ensureBrowserImage(file: File): Promise<File> {
  if (!isHeicFile(file)) return file;
  try {
    const { default: heic2any } = await import('heic2any');
    const converted = await heic2any({
      blob: file,
      toType: 'image/jpeg',
      quality: 0.92,
    });
    // Multi-image HEIF returns an array; the first frame is the photo.
    const blob = Array.isArray(converted) ? converted[0] : converted;
    if (!blob || blob.size === 0) throw new Error('empty conversion');
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: file.lastModified,
    });
  } catch {
    throw new Error(HEIC_CONVERSION_FAILED_MESSAGE);
  }
}
