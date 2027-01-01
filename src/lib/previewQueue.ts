/**
 * Every gallery preview is one template request, and the server allows
 * 100 a minute per endpoint. Pace them here instead of running into 429s:
 * newest first, so what is on screen now loads before what was scrolled
 * past, and requests nobody is waiting for any more are dropped.
 */
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 90;
const MAX_ACTIVE = 6;

const waiting: (() => void)[] = [];
const started: number[] = [];
let active = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

function pump() {
  if (timer) return;
  while (active < MAX_ACTIVE && waiting.length > 0) {
    const now = Date.now();
    while (started.length > 0 && now - started[0] >= WINDOW_MS) started.shift();
    if (started.length >= MAX_PER_WINDOW) {
      timer = setTimeout(() => { timer = null; pump(); }, WINDOW_MS - (now - started[0]));
      return;
    }
    started.push(now);
    active += 1;
    waiting.pop()!();
  }
}

export function queuePreview<T>(load: () => Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const job = () => {
      load().then(resolve, reject).finally(() => { active -= 1; pump(); });
    };
    signal.addEventListener('abort', () => {
      const i = waiting.indexOf(job);
      if (i < 0) return;
      waiting.splice(i, 1);
      reject(new DOMException('Aborted', 'AbortError'));
    }, { once: true });
    waiting.push(job);
    pump();
  });
}
