/**
 * Staff-facing name of each order type. The API sends the stored code
 * (GENERAL_PRINT, TEMPLATE_STUDIO, …) or its lower-case form; no admin
 * screen should show either to a person.
 */
const LABELS: Record<string, string> = {
  GENERAL_PRINT: 'ফাইল প্রিন্ট',
  PHOTO_STUDIO: 'ছবি',
  DESIGN_STUDIO: 'ডিজাইন',
  DOCUMENT_SERVICE: 'ডকুমেন্ট',
  TEMPLATE_STUDIO: 'টেমপ্লেট',
  REPRINT: 'আবার প্রিন্ট',
  // Short forms some endpoints use.
  PHOTO: 'ছবি',
  DESIGN: 'ডিজাইন',
  DOCUMENT: 'ডকুমেন্ট',
  TEMPLATE: 'টেমপ্লেট',
  PRINT: 'ফাইল প্রিন্ট',
  UPLOAD: 'ফাইল প্রিন্ট',
};

export function serviceLabel(code: string | null | undefined): string {
  return LABELS[String(code ?? '').toUpperCase()] ?? 'কাজ';
}
