/**
 * Access keys for the orders placed from this browser. The backend hands
 * one out with each new order and asks for it before showing or paying
 * that order.
 */
const STORAGE_KEY = 'printer-order-keys';
const KEEP = 50;
let memory: Record<string, string> = {}; // when storage is unavailable

function read(): Record<string, string> {
  try {
    return { ...memory, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
  } catch {
    return memory;
  }
}

/** Keep the key from a response that created an order. */
export function rememberOrderKey(data: unknown): void {
  const d = data as { id?: string; orderId?: string; accessKey?: string } | null;
  const orderId = d?.orderId ?? d?.id;
  if (!d?.accessKey || !orderId) return;
  const entries = Object.entries(read()).filter(([id]) => id !== orderId);
  memory = Object.fromEntries([...entries, [orderId, d.accessKey]].slice(-KEEP));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    // Private mode or full storage: the key lasts until the page closes.
  }
}

/** The key for the order a request is about, if this browser placed it. */
export function orderKeyFor(url = '', body?: unknown): string | undefined {
  const inPath = url.match(/\/v1\/(?:order|jobs\/queue|payments\/init|issues\/order)\/([^/?]+)/)?.[1];
  const orderId = inPath
    ? decodeURIComponent(inPath)
    : (body as { orderId?: string } | undefined)?.orderId;
  return orderId ? read()[orderId] : undefined;
}
