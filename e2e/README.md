# E2E smoke test

`smoke.mjs` — dependency-free (Node ≥ 18, built-in `fetch`/`FormData`; no
Playwright install). It walks the money path end to end over HTTP:

1. **QR kiosk landing** — `GET /?kiosk=<deviceId>` returns the customer app.
2. **Kiosk lookup** — `GET /v1/kiosk/:deviceId` (also asserts no `apiSecret` leak).
3. **Photo order create** — `GET /photo-studio?kiosk=…`, then
   `POST /v1/photo-studio/upload` (multipart, same fields the UI sends:
   `image, kioskId, phone, name, preset=passport, photoType=single, bgColor,
   backdropStyle, suitType, copyCount, paper`) → asserts `orderId` + `token`.
4. **Checkout** — `GET /checkout?orderId=…&token=…` + `GET /v1/order/:id`
   shows an unpaid, server-priced order.
5. **Cash intent** — `POST /v1/payments/cash-intent`, then re-fetches the
   order and asserts it is **still unpaid and not queued** (regression guard:
   intent must never mark paid/dispatch).
6. **Unauthenticated cash-confirm is rejected** (401/403).
7. **Operator cash-confirm** — `POST /v1/payments/cash-confirm`
   `{ orderId, operatorConfirmed: true }` with kiosk secret or admin JWT.
8. **Order status** — polls `GET /v1/order/:id` until
   `paymentStatus=COMPLETED` and `printStatus ∈ QUEUED|PRINTING|COMPLETED`;
   `GET /track?orderId=…` loads.

Exit code `0` = all steps passed, `1` = failure (step list printed either way).

## Mock mode (default, no stack needed)

```bash
node e2e/smoke.mjs          # or: npm run e2e:smoke
```

With no `BASE_URL` set (or `--mock` / `SMOKE_MOCK=1`), the script starts an
in-process mock of the frontend pages + backend API on an ephemeral port,
mirroring the real response shapes and the cash-intent/cash-confirm rules.
Use this in CI and as a contract check when changing either side — if you
change an endpoint shape, update the mock in `smoke.mjs` to match.

## Real stack

Prerequisites: backend running with DB migrated and a **registered test
kiosk** (its `deviceId` + provisioned `apiSecret`, via admin
`POST /v1/kiosk/admin/rotate-secret/:deviceId`), frontend running with
`NEXT_PUBLIC_API_URL` pointing at that backend.

> ⚠️ Real mode creates a real photo order and confirms cash payment, which
> **queues it for printing**. Use a test kiosk with the agent offline /
> printer disconnected unless you want a real print. To stop before payment,
> add `E2E_SKIP_CASH_CONFIRM=1` (order is left unpaid; no credentials needed).

```bash
# terminal 1 — backend (Printer-backend)
npm run start:dev            # http://localhost:5000

# terminal 2 — frontend (printer-frontend)
NEXT_PUBLIC_API_URL=http://localhost:5000 npm run dev   # http://localhost:3000

# terminal 3 — smoke (kiosk-secret auth)
BASE_URL=http://localhost:3000 \
API_BASE_URL=http://localhost:5000 \
E2E_KIOSK_ID=<test-kiosk-deviceId> \
E2E_KIOSK_SECRET=<test-kiosk-secret> \
node e2e/smoke.mjs

# …or with an admin JWT instead of the kiosk secret:
BASE_URL=http://localhost:3000 API_BASE_URL=http://localhost:5000 \
E2E_KIOSK_ID=<test-kiosk-deviceId> E2E_ADMIN_JWT=<admin-jwt> \
node e2e/smoke.mjs
```

### Environment variables

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `BASE_URL` | real mode | — (unset = mock) | Frontend origin, e.g. `http://localhost:3000` |
| `API_BASE_URL` | no | `http://localhost:5000` | Backend origin (matches `NEXT_PUBLIC_API_URL` default) |
| `E2E_KIOSK_ID` | real mode | `mock-kiosk-001` (mock) | Registered kiosk `deviceId` (the QR `?kiosk=` value) |
| `E2E_KIOSK_SECRET` | real mode* | mock secret (mock) | Kiosk `apiSecret`, sent as `x-kiosk-secret` |
| `E2E_ADMIN_JWT` | real mode* | — | Admin JWT alternative to the kiosk secret |
| `E2E_SKIP_CASH_CONFIRM` | no | — | `1` = stop after cash-intent, leave order unpaid |
| `E2E_PHONE` / `E2E_NAME` | no | fake test values | Customer identity on the order |
| `E2E_PHOTO_PATH` | no | generated 1×1 PNG | Real jpg/png/webp to upload instead |
| `E2E_TIMEOUT_MS` | no | `30000` | Per-request timeout |
| `E2E_POLL_MS` | no | `15000` | Budget for final status poll |
| `SMOKE_MOCK` | no | — | `1` forces mock mode even if `BASE_URL` is set |

\* One of `E2E_KIOSK_SECRET` / `E2E_ADMIN_JWT` is required in real mode
unless `E2E_SKIP_CASH_CONFIRM=1`. Never commit real secrets/JWTs — pass them
via the shell/CI secret store only.

## What this does not cover (gaps)

- **Browser/UI behaviour** — pages are fetched over HTTP only; no JS
  execution, clicks, camera/upload widgets, or visual checks. Add Playwright
  later if UI regressions become a problem.
- **AI photo processing** — `POST /v1/photo-studio/ai-process` is not called
  (slow, throttled, needs the image-edit service + a real portrait). The
  order-create step uses the same upload the UI sends after AI processing.
- **Agent dispatch / actual printing** — asserts the order reaches `QUEUED`
  (or beyond); whether the kiosk agent picks it up and prints needs the
  Windows agent + printer (manual test).
- **Online gateways** (bKash/Nagad/SSLCommerz/Stripe) — cash path only.
- **Socket.IO realtime updates** on the track page — status is polled via REST.
