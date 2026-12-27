#!/usr/bin/env node
/**
 * SmartPrint E2E smoke test (no dependencies, Node >= 18 fetch/FormData).
 *
 * Flow: QR kiosk landing -> kiosk lookup -> photo order create ->
 *       checkout page + order fetch -> cash-intent (must NOT mark paid) ->
 *       unauthenticated cash-confirm rejected -> operator cash-confirm ->
 *       order status COMPLETED / QUEUED+ (track page loads).
 *
 * Modes:
 *   Mock (default):  node e2e/smoke.mjs
 *                    Spins up an in-process mock of the frontend pages +
 *                    backend API on an ephemeral port. No stack needed.
 *   Real stack:      BASE_URL=http://localhost:3000 \
 *                    API_BASE_URL=http://localhost:5000 \
 *                    E2E_KIOSK_ID=<deviceId> \
 *                    E2E_KIOSK_SECRET=<secret> \
 *                    node e2e/smoke.mjs
 *
 * WARNING (real mode): this creates a real photo order and confirms cash
 * payment, which queues it for printing. Use a test kiosk with the agent
 * offline / printer disconnected unless you want a real print.
 * Set E2E_SKIP_CASH_CONFIRM=1 to stop after cash-intent (order stays unpaid).
 *
 * Optional env: E2E_PHONE, E2E_NAME, E2E_PHOTO_PATH (real jpg/png; default
 * is a generated 1x1 PNG), E2E_TIMEOUT_MS (per request, default 30000),
 * E2E_POLL_MS (final status poll budget, default 15000).
 * Flags: --mock forces mock mode even if BASE_URL is set.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const args = new Set(process.argv.slice(2));
const env = process.env;
const mockMode = args.has('--mock') || env.SMOKE_MOCK === '1' || !env.BASE_URL;

const TIMEOUT_MS = Number(env.E2E_TIMEOUT_MS || 30_000);
const POLL_MS = Number(env.E2E_POLL_MS || 15_000);
const PHONE = env.E2E_PHONE || '01712345678'; // fake test number
const NAME = env.E2E_NAME || 'E2E Smoke';
const SKIP_CONFIRM = env.E2E_SKIP_CASH_CONFIRM === '1';

const MOCK_KIOSK_ID = 'mock-kiosk-001';
const MOCK_KIOSK_SECRET = 'mock-kiosk-secret';
const kioskId = env.E2E_KIOSK_ID || (mockMode ? MOCK_KIOSK_ID : '');
const kioskSecret = env.E2E_KIOSK_SECRET || (mockMode ? MOCK_KIOSK_SECRET : '');

// ---------------------------------------------------------------- mock ---
function startMock() {
  const state = { order: null, seq: 0 };
  const json = (res, code, body) => {
    res.writeHead(code, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const html = (res, title) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html><head><title>${title}</title></head>` +
      `<body><div id="__next">SmartPrint ${title} kiosk=${MOCK_KIOSK_ID}</div></body></html>`);
  };
  const readBody = (req) => new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://mock');
    const path = url.pathname;
    try {
      // Frontend pages (QR landing + flow pages)
      if (req.method === 'GET' && ['/', '/photo-studio', '/checkout', '/track'].includes(path)) {
        return html(res, path === '/' ? 'kiosk landing' : path.slice(1));
      }
      // GET /v1/kiosk/:deviceId  (publicKiosk shape: no apiSecret)
      if (req.method === 'GET' && path === `/v1/kiosk/${MOCK_KIOSK_ID}`) {
        return json(res, 200, {
          id: 'kiosk-row-1', deviceId: MOCK_KIOSK_ID, name: 'Mock Print Shop',
          location: 'Dhaka (mock)', status: 'ONLINE', paperLevel: 80, inkLevel: 70,
          qrCodeUrl: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        });
      }
      // POST /v1/photo-studio/upload  (multipart: image + fields)
      if (req.method === 'POST' && path === '/v1/photo-studio/upload') {
        const raw = (await readBody(req)).toString('latin1');
        for (const field of ['name="image"', 'name="kioskId"', 'name="phone"', 'name="preset"']) {
          if (!raw.includes(field)) return json(res, 400, { message: `missing ${field}`, statusCode: 400 });
        }
        if (!raw.includes(MOCK_KIOSK_ID)) return json(res, 400, { message: 'wrong kioskId', statusCode: 400 });
        state.seq += 1;
        const orderId = `mock-order-${state.seq}`;
        const token = `PH-MOCK-${String(state.seq).padStart(4, '0')}`;
        state.order = {
          id: orderId, orderNumber: 1000 + state.seq, kioskId: MOCK_KIOSK_ID,
          fileName: 'photo.png', fileUrl: null, pageCount: 1, copyCount: 1,
          isColor: true, paperSize: '4R', totalAmount: 120, paidAmount: 0,
          paymentStatus: 'PENDING', printStatus: 'WAITING_FOR_PAYMENT',
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        };
        return json(res, 201, {
          success: true, totalAmount: 120, jobId: `mock-job-${state.seq}`, token,
          orderId, customer: { id: 'mock-customer', phone: PHONE, name: NAME },
          job: { id: `mock-job-${state.seq}`, token, orderId, kioskId: MOCK_KIOSK_ID, status: 'PROCESSING' },
        });
      }
      // GET /v1/order/:id
      if (req.method === 'GET' && state.order && path === `/v1/order/${state.order.id}`) {
        return json(res, 200, state.order);
      }
      // POST /v1/payments/cash-intent — intent only, never marks paid
      if (req.method === 'POST' && path === '/v1/payments/cash-intent') {
        const body = JSON.parse((await readBody(req)).toString() || '{}');
        if (!state.order || body.orderId !== state.order.id) {
          return json(res, 404, { message: 'Order not found', statusCode: 404 });
        }
        if (state.order.paymentStatus === 'COMPLETED') {
          return json(res, 201, { message: 'Order already paid', orderId: body.orderId, success: true });
        }
        return json(res, 201, {
          message: 'Cash intent recorded. Operator must confirm cash receipt via /cash-confirm.',
          orderId: body.orderId, success: true, requiresOperatorConfirmation: true,
          paymentStatus: state.order.paymentStatus, printStatus: state.order.printStatus,
          totalAmount: state.order.totalAmount,
        });
      }
      // POST /v1/payments/cash-confirm — KioskAuthGuard + operatorConfirmed
      if (req.method === 'POST' && path === '/v1/payments/cash-confirm') {
        const body = JSON.parse((await readBody(req)).toString() || '{}');
        const authed = req.headers['x-kiosk-secret'] === MOCK_KIOSK_SECRET;
        if (!authed) return json(res, 401, { message: 'Invalid kiosk secret', statusCode: 401 });
        if (body.operatorConfirmed !== true) {
          return json(res, 400, { message: 'operatorConfirmed=true is required', statusCode: 400 });
        }
        if (!state.order || body.orderId !== state.order.id) {
          return json(res, 404, { message: 'Order not found', statusCode: 404 });
        }
        if (state.order.paymentStatus === 'COMPLETED') {
          return json(res, 201, { message: 'Order already paid', orderId: body.orderId, success: true });
        }
        state.order = {
          ...state.order, paymentStatus: 'COMPLETED', printStatus: 'QUEUED',
          paidAmount: state.order.totalAmount, updatedAt: new Date().toISOString(),
        };
        return json(res, 201, {
          message: 'Cash confirmed; kiosk offline, order queued for pending poll.',
          orderId: body.orderId, success: true, dispatched: false,
        });
      }
      return json(res, 404, { message: `mock: no route ${req.method} ${path}`, statusCode: 404 });
    } catch (err) {
      return json(res, 500, { message: String(err?.message || err), statusCode: 500 });
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

// ------------------------------------------------------------- helpers ---
let passed = 0;
let failed = 0;
async function step(name, fn) {
  try {
    const detail = await fn();
    passed += 1;
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
    return detail;
  } catch (err) {
    failed += 1;
    console.log(`  ✗ ${name} — ${err.message}`);
    throw err;
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

async function req(url, opts = {}) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, text, body };
}
const postJson = (url, data, headers = {}) => req(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(data),
});

// 1x1 transparent PNG, generated in-script so no fixture file is needed.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);
async function photoBlob() {
  if (env.E2E_PHOTO_PATH) {
    const buf = await readFile(env.E2E_PHOTO_PATH);
    const type = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[extname(env.E2E_PHOTO_PATH).toLowerCase()] || 'image/jpeg';
    return { blob: new Blob([buf], { type }), filename: env.E2E_PHOTO_PATH.split('/').pop() };
  }
  return { blob: new Blob([TINY_PNG], { type: 'image/png' }), filename: 'photo.png' };
}

// ---------------------------------------------------------------- main ---
async function main() {
  let mock = null;
  let frontendBase;
  let apiBase;
  if (mockMode) {
    mock = await startMock();
    frontendBase = apiBase = mock.base;
  } else {
    frontendBase = env.BASE_URL.replace(/\/+$/, '');
    apiBase = (env.API_BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');
    if (!kioskId) throw new Error('Real mode requires E2E_KIOSK_ID=<deviceId of a registered test kiosk>');
    if (!SKIP_CONFIRM && !kioskSecret) {
      throw new Error('Real mode requires E2E_KIOSK_SECRET for the shop counter cash-confirm (or E2E_SKIP_CASH_CONFIRM=1)');
    }
  }
  console.log(`SmartPrint E2E smoke — mode=${mockMode ? 'MOCK' : 'REAL'} frontend=${frontendBase} api=${apiBase} kiosk=${kioskId}`);

  try {
    // 1. QR kiosk landing (what scanning the shop QR opens)
    await step('QR kiosk landing loads', async () => {
      const r = await req(`${frontendBase}/?kiosk=${encodeURIComponent(kioskId)}`);
      assert(r.status === 200, `GET /?kiosk=… -> ${r.status}`);
      assert(/<html|__next/i.test(r.text), 'landing did not return HTML');
      return `200, ${r.text.length} bytes`;
    });

    // 2. Kiosk lookup the landing page performs
    await step('kiosk lookup', async () => {
      const r = await req(`${apiBase}/v1/kiosk/${encodeURIComponent(kioskId)}`);
      assert(r.status === 200, `GET /v1/kiosk/${kioskId} -> ${r.status} ${r.text.slice(0, 200)}`);
      assert(r.body?.deviceId === kioskId, `deviceId mismatch: ${r.body?.deviceId}`);
      assert(!('apiSecret' in (r.body || {})), 'kiosk response leaks apiSecret');
      return `${r.body.name || kioskId} status=${r.body.status}`;
    });

    // 3. Photo-studio page + photo order create (same fields as the UI)
    await step('photo-studio page loads', async () => {
      const r = await req(`${frontendBase}/photo-studio?kiosk=${encodeURIComponent(kioskId)}`);
      assert(r.status === 200, `GET /photo-studio -> ${r.status}`);
    });

    let orderId; let token; let totalAmount;
    // Order routes need the key the upload answered with.
    let orderKey = {};
    await step('photo order create', async () => {
      const { blob, filename } = await photoBlob();
      const form = new FormData();
      form.append('image', blob, filename);
      form.append('kioskId', kioskId);
      form.append('phone', PHONE);
      form.append('name', NAME);
      form.append('preset', 'passport');
      form.append('photoType', 'single');
      form.append('bgColor', '#FFFFFF');
      form.append('backdropStyle', 'flat');
      form.append('suitType', 'none');
      form.append('copyCount', '1');
      form.append('paper', 'auto');
      const r = await req(`${apiBase}/v1/photo-studio/upload`, { method: 'POST', body: form });
      assert(r.status === 200 || r.status === 201, `POST /v1/photo-studio/upload -> ${r.status} ${r.text.slice(0, 300)}`);
      assert(r.body?.orderId, 'response has no orderId (checkout cannot start)');
      assert(r.body?.token, 'response has no token');
      ({ orderId, token, totalAmount } = r.body);
      if (r.body.accessKey) orderKey = { 'x-order-key': r.body.accessKey };
      return `orderId=${orderId} token=${token} total=৳${totalAmount}`;
    });

    // 4. Checkout: page loads + order fetch shows unpaid, server-priced
    await step('checkout page + order fetch (unpaid)', async () => {
      const page = await req(`${frontendBase}/checkout?orderId=${encodeURIComponent(orderId)}&token=${encodeURIComponent(token)}`);
      assert(page.status === 200, `GET /checkout -> ${page.status}`);
      const r = await req(`${apiBase}/v1/order/${encodeURIComponent(orderId)}`, { headers: orderKey });
      assert(r.status === 200, `GET /v1/order/${orderId} -> ${r.status}`);
      assert(r.body.id === orderId, 'order id mismatch');
      assert(r.body.paymentStatus !== 'COMPLETED', `order already paid before payment: ${r.body.paymentStatus}`);
      assert(Number(r.body.totalAmount) > 0, `totalAmount not server-priced: ${r.body.totalAmount}`);
      return `paymentStatus=${r.body.paymentStatus} printStatus=${r.body.printStatus} total=৳${r.body.totalAmount}`;
    });

    // 5. Cash intent: recorded, but must NOT mark paid or queue printing
    await step('cash-intent does not mark paid', async () => {
      const r = await postJson(`${apiBase}/v1/payments/cash-intent`, { orderId }, orderKey);
      assert(r.status === 200 || r.status === 201, `POST cash-intent -> ${r.status} ${r.text.slice(0, 200)}`);
      assert(r.body?.success === true, 'cash-intent success !== true');
      const after = await req(`${apiBase}/v1/order/${encodeURIComponent(orderId)}`, { headers: orderKey });
      assert(after.body.paymentStatus !== 'COMPLETED',
        `REGRESSION: cash-intent marked order paid (${after.body.paymentStatus})`);
      assert(!['QUEUED', 'PRINTING', 'COMPLETED'].includes(after.body.printStatus),
        `REGRESSION: cash-intent queued printing (${after.body.printStatus})`);
      return `requiresOperatorConfirmation=${r.body.requiresOperatorConfirmation} still ${after.body.paymentStatus}/${after.body.printStatus}`;
    });

    if (SKIP_CONFIRM) {
      console.log('  … E2E_SKIP_CASH_CONFIRM=1 — stopping before operator confirm; order left unpaid');
    } else {
      // 6. Unauthenticated cash-confirm must be rejected
      await step('unauthenticated cash-confirm rejected', async () => {
        const r = await postJson(`${apiBase}/v1/payments/cash-confirm`, { orderId, operatorConfirmed: true });
        assert(r.status === 401 || r.status === 403, `expected 401/403, got ${r.status} ${r.text.slice(0, 200)}`);
        return `-> ${r.status}`;
      });

      // 7. Shop counter cash-confirm (the shop PC secret only)
      await step('operator cash-confirm', async () => {
        const headers = { 'x-kiosk-secret': kioskSecret, 'x-device-id': kioskId };
        const r = await postJson(`${apiBase}/v1/payments/cash-confirm`,
          { orderId, operatorConfirmed: true }, headers);
        assert(r.status === 200 || r.status === 201, `POST cash-confirm -> ${r.status} ${r.text.slice(0, 300)}`);
        assert(r.body?.success === true, 'cash-confirm success !== true');
        return `dispatched=${r.body.dispatched} (${r.body.message || 'ok'})`;
      });

      // 8. Final order status: paid + queued/printing/done; track page loads
      await step('order status paid + queued (track page)', async () => {
        const deadline = Date.now() + POLL_MS;
        let last = null;
        while (Date.now() <= deadline) {
          const r = await req(`${apiBase}/v1/order/${encodeURIComponent(orderId)}`, { headers: orderKey });
          assert(r.status === 200, `GET /v1/order/${orderId} -> ${r.status}`);
          last = r.body;
          if (last.paymentStatus === 'COMPLETED' &&
              ['QUEUED', 'PRINTING', 'COMPLETED'].includes(last.printStatus)) break;
          await new Promise((s) => setTimeout(s, 1000));
        }
        assert(last?.paymentStatus === 'COMPLETED', `paymentStatus=${last?.paymentStatus}, expected COMPLETED`);
        assert(['QUEUED', 'PRINTING', 'COMPLETED'].includes(last.printStatus),
          `printStatus=${last.printStatus}, expected QUEUED/PRINTING/COMPLETED`);
        const page = await req(`${frontendBase}/track?orderId=${encodeURIComponent(orderId)}`);
        assert(page.status === 200, `GET /track -> ${page.status}`);
        return `paymentStatus=${last.paymentStatus} printStatus=${last.printStatus} paid=৳${last.paidAmount}`;
      });
    }
  } finally {
    if (mock) await new Promise((s) => mock.server.close(s));
  }

  console.log(`\n${failed === 0 ? 'PASS' : 'FAIL'}: ${passed} passed, ${failed} failed (${mockMode ? 'mock' : 'real'} mode)`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`\nFAIL: ${err.message}`);
  console.error(`(${passed} passed, ${failed} failed before abort)`);
  process.exitCode = 1;
});
