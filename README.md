# SmartPrint — printer-frontend

Customer + admin web app for the SmartPrint print-shop kiosk network
(Bangladesh). Customers scan the shop QR code (`/?kiosk=<deviceId>`),
order document prints, AI passport/NID/family photos, design templates
and CV/legal documents from their phone, pay (bKash/Nagad/card/cash at
shop), then track/reprint by token. Admins manage kiosks, photo review,
users, pricing and backups under `/admin`.

## Run

```bash
npm install
npm run dev                  # http://localhost:3000 (no env needed locally)

# Browser calls same-origin /api/*, proxied server-side to the backend
# (API_URL env, default http://localhost:5000 — see next.config.ts).
# Start the backend first, or prices show 'দাম জানা যাচ্ছে না'.
# Deployed: set API_URL to the backend origin. Do NOT set
# NEXT_PUBLIC_API_URL=http://localhost:5000 on a deployed site: that
# address is baked into the bundle and points at the customer's phone.
```

Scripts: `npm run build`, `npm run typecheck`, `npm run lint`,
`npm run e2e:smoke` (mock mode by default; see `e2e/README.md`).

## Notes

- The browser talks only to the backend (same-origin `/api` proxy by default). The AI
  vision service and its key stay server-side behind
  `/v1/photo-studio/ai-process`.
- Displayed prices come from `GET /v1/pricing` only — never hardcode a
  price in a page.
- Operator pro studio: `/photo-studio?mode=pro&kiosk=<deviceId>`
  (admin login required; direct print uses the local agent bridge on
  `ws://localhost:9100` with its bridge token).
- Phone-number history search is OTP-gated by the backend; token
  search is not.
