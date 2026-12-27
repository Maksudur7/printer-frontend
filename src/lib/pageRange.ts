/**
 * "1-3, 5" -> number of pages chosen. Bengali digits and dashes are
 * accepted; empty means every page. Returns null when the text is wrong.
 * The server applies the same rules (order/print-document.ts) and has
 * the final say on the price.
 */
export function countSelectedPages(input: string, pageCount: number): number | null {
  const text = normalizePageRange(input);
  if (!text) return pageCount;
  const picked = new Set<number>();
  for (const part of text.split(',')) {
    if (!part.trim()) continue;
    const match = /^\s*(\d{1,5})\s*(?:-\s*(\d{1,5})\s*)?$/.exec(part);
    if (!match) return null;
    const from = Number(match[1]);
    const to = match[2] ? Number(match[2]) : from;
    if (from < 1 || to < from || to > pageCount) return null;
    for (let page = from; page <= to; page++) picked.add(page);
  }
  return picked.size || pageCount;
}

export function normalizePageRange(input: string): string {
  return input
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[–—]/g, '-')
    .replace(/[،;]/g, ',')
    .trim();
}
