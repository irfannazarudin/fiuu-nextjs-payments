# fiuu-nextjs-payments

Accept Touch 'n Go eWallet, FPX and card payments in Next.js through FIUU's hosted payment page, with signed requests, verified webhooks and idempotent order updates.

> **Unofficial example.** This project is not affiliated with, endorsed by, or supported by FIUU (formerly Razer Merchant Services / MOLPay). Every FIUU-specific fact here is taken from FIUU's public documentation and official GitHub repositories, linked in [References](#references). Anything that could not be confirmed is marked as such. Check the current official documentation before going live.

![Checkout page with product choice and payment methods: Touch 'n Go eWallet, FPX online banking, card, or choose on FIUU](docs/checkout.png)

## Why this exists

FIUU is a common payment gateway in Malaysia, but public integration examples are scarce, especially for Touch 'n Go eWallet and for modern TypeScript stacks. The official material is a long PDF and PHP snippets. This repository shows the whole hosted-payment-page flow in a current Next.js App Router app, and keeps the signing code in a small module you can copy into any Node.js project.

## Features

- Checkout page: pick a product and a payment method (Touch 'n Go eWallet, FPX online banking, card, or let the buyer choose on FIUU's page).
- Server-side signed payment request (`vcode`), sent to the hosted payment page with an auto-submitting POST form, so the buyer's details stay out of the URL.
- Route handlers for all three FIUU endpoints: return URL, notification URL and callback URL.
- `skey` verification with the two-step MD5 hash and constant-time comparison, before any data is touched.
- Merchant ID, amount and currency checks against the stored order.
- Idempotent order state machine. Duplicate and late messages never double-apply or downgrade a paid order, and a second successful payment for the same order is flagged for review.
- Correct acknowledgements: plain-text `CBTOKEN:MPSTATOK` for the callback URL, and the optional backend IPN post to `returnipn.php` (run after the response with Next.js `after()`).
- Pluggable `OrderStore` interface with a JSON-file store (default) and an in-memory store.
- Order result page that polls while the payment is pending and shows every FIUU message received.
- `lib/fiuu`: pure, dependency-free helpers (only `node:crypto` and `fetch`) with Vitest tests, including the official `vcode` example from FIUU's spec.
- Environment read lazily, so `npm run build` works without credentials.

## How the flow works

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Buyer (browser)
    participant App as Next.js app
    participant Store as Order store
    participant FIUU as FIUU hosted payment page
    participant Channel as TNG eWallet / FPX bank / card 3DS

    Buyer->>App: Submit checkout (product, channel, details)
    App->>Store: Create order (pending, amount from server catalog)
    App-->>Buyer: Redirect to /pay/{orderId}
    Buyer->>App: GET /pay/{orderId}
    App-->>Buyer: Auto-submitting form (amount, orderid, channel, vcode, ...)
    Buyer->>FIUU: POST /RMS/pay/{MerchantID}/
    FIUU->>Channel: Buyer authorises payment
    Channel-->>FIUU: Approved / declined

    par Server to server (source of truth)
        FIUU->>App: POST /api/fiuu/notify (nbcb=2, skey)
        App->>App: Verify skey, merchant ID, amount, currency
        App->>Store: Apply status idempotently (00 paid, 11 failed, 22 pending)
        App-->>FIUU: 200 OK
        opt IPN enabled
            App->>FIUU: POST returnipn.php (all fields + treq=1)
        end
    and Browser redirect
        FIUU-->>Buyer: Auto-POST to return URL
        Buyer->>App: POST /api/fiuu/return (skey)
        App->>App: Verify skey, record browser result
        App-->>Buyer: 303 to /orders/{orderId}
    end

    Buyer->>App: GET /orders/{orderId} (refreshes while pending)
    App->>Store: Read order status

    opt Deferred or non-real-time status change
        FIUU->>App: POST /api/fiuu/callback (nbcb=1, skey)
        App->>Store: Apply status idempotently
        App-->>FIUU: CBTOKEN:MPSTATOK
    end
```

The three endpoints, as FIUU describes them:

| Endpoint | Called by | Identified by | Purpose | Acknowledgement |
| --- | --- | --- | --- | --- |
| Return URL | Buyer's browser (HTTP POST) | no `nbcb` | Show the result to the buyer. Not reliable: the buyer can close the browser. | Optional backend IPN: POST all fields + `treq=1` to `returnipn.php` |
| Notification URL | FIUU server | `nbcb=2` | Real-time server-to-server update. FIUU calls it the most robust way to update status. | Backend IPN: POST all fields + `treq=1` to `returnipn.php` |
| Callback URL | FIUU server | `nbcb=1` | Deferred and non-real-time updates (for example a status that changes later). | Respond with the plain text `CBTOKEN:MPSTATOK` |

In this app the notification and callback routes share one handler that decides what to answer from `nbcb`, not from the URL. That keeps the reply correct even if the portal points both at the same URL. FIUU's spec describes the `callbackurl` request parameter as being "used for both multiple callback URL and Notification URL", which is another reason not to rely on the route alone.

## Quick start (sandbox)

Requirements: Node.js 24 and npm 11. You need a FIUU sandbox account. Sandbox merchant IDs usually start with `SB_` and have their own verify key, secret key and portal at `sandbox-portal.fiuu.com`.

```bash
git clone https://github.com/irfannazarudin/fiuu-nextjs-payments.git
cd fiuu-nextjs-payments
npm install
cp .env.example .env.local
# edit .env.local with your sandbox merchant ID, verify key and secret key
npm run dev
```

Open http://localhost:3000, pick a product and a method, and you will be sent to `https://sandbox-payment.fiuu.com/RMS/pay/{MerchantID}/`.

To receive the notification and callback messages locally, FIUU must be able to reach your machine over HTTPS:

1. Start an HTTPS tunnel to port 3000 (any tunnelling tool works) and set `APP_BASE_URL` to the tunnel URL.
2. In the sandbox merchant portal, go to **Transactions -> Settings** and set:
   - Return URL: `{APP_BASE_URL}/api/fiuu/return`
   - Notification URL: `{APP_BASE_URL}/api/fiuu/notify`
   - Callback URL: `{APP_BASE_URL}/api/fiuu/callback`
3. If you turn on **Enable Instant Payment Notification (IPN)** or **Use extended format for Verify Payment** in the portal, set `FIUU_IPN_ENABLED` / `FIUU_EXTENDED_VCODE` to `true` to match.
4. If the endpoint domain differs from your registered website domain, register it in the portal first (FIUU's spec says unregistered endpoint domains may not receive statuses).
5. FIUU's best-practice notes say the sandbox demo bank page requires your IP address to be whitelisted in the sandbox portal (**Merchant Profile -> Profile Settings**).

Without a tunnel, checkout and the hosted page still work, and the browser return is verified and shown, but the order stays pending because no notification can arrive. For a quick local demo only, `FIUU_RETURN_UPDATES_ORDER=true` lets a verified return result update the order.

## Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `FIUU_MERCHANT_ID` | Yes | | Merchant ID. Sandbox IDs usually start with `SB_`. |
| `FIUU_VERIFY_KEY` | Yes | | Verify key. Signs payment requests (`vcode`). Portal: Transaction -> Settings -> Integration. |
| `FIUU_SECRET_KEY` | Yes | | Secret key. Verifies payment responses (`skey`). Server-side only, never expose it. |
| `FIUU_ENVIRONMENT` | No | `sandbox` | `sandbox` (`sandbox-payment.fiuu.com`) or `production` (`pay.fiuu.com`). |
| `APP_BASE_URL` | Yes | | Public base URL of this app. Must be `https` when `FIUU_ENVIRONMENT=production`. |
| `FIUU_EXTENDED_VCODE` | No | `false` | Must match "Use extended format for Verify Payment" in the portal. Adds the currency to the `vcode`. |
| `FIUU_IPN_ENABLED` | No | `false` | Must match "Enable Instant Payment Notification (IPN)" in the portal. Enables the backend IPN post to `returnipn.php`. |
| `FIUU_RETURN_UPDATES_ORDER` | No | `false` | Let a verified return URL result change the order status. Keep `false` in production. |
| `ORDER_STORE` | No | `file` | `file` (JSON file) or `memory`. |
| `ORDER_STORE_FILE` | No | `.data/orders.json` | Path of the JSON file for the file store. |

Configuration is read when a request needs it, not at import time, so `next build` succeeds with no variables set. Missing variables produce a clear error at checkout.

## How `vcode` and `skey` work

Both are MD5 hex digests of plain string concatenation, no separators. All formulas are from the "Security & Data Integrity" section of FIUU's API spec.

### `vcode`: signing the payment request

```text
vcode = md5( amount + merchantID + orderID + verify_key )
vcode = md5( amount + merchantID + orderID + verify_key + currency )   # extended format enabled
```

- Uses the **verify key**.
- The amount is hashed exactly as sent, so format it once (`15.90`) and use the same string for the `amount` field. `15.9` and `15.90` give different hashes.
- Whether the currency is included depends on a merchant portal setting. A mismatch makes the payment page show an error.
- FIUU provides a checker at https://api.fiuu.com/RMS/query/vcode.php.

```ts
import { buildPaymentRequest, formatAmount, FIUU_CHANNELS } from "@/lib/fiuu";

const request = buildPaymentRequest({
  environment: "sandbox",
  merchantId: "SB_yourmerchant",
  verifyKey: process.env.FIUU_VERIFY_KEY!,
  extendedVcode: false,
  orderId: "FN1A2B3C",
  amount: formatAmount(1590), // "15.90"
  currency: "MYR",
  billName: "Buyer Name",
  billEmail: "buyer@example.com",
  billMobile: "0123456789",
  billDesc: "Order FN1A2B3C",
  channel: FIUU_CHANNELS.TNG_EWALLET, // "TNG-EWALLET"
});
// request.action -> https://sandbox-payment.fiuu.com/RMS/pay/SB_yourmerchant/
// request.fields -> hidden inputs for a POST form, including vcode
```

### `skey`: verifying the payment response

```text
pre_skey = md5( tranID + orderid + status + domain + amount + currency )
skey     = md5( paydate + domain + pre_skey + appcode + secret_key )
```

- Uses the **secret key**, not the verify key.
- `domain` is your merchant ID as FIUU sends it. `appcode` can be empty for some channels; it is then an empty string in the hash.
- Hash the raw values FIUU sent. Do not reformat the amount or the date first.
- Compare in constant time. `verifySkey` lower-cases both sides, rejects anything that is not a 32-character hex string, then uses `crypto.timingSafeEqual`.
- FIUU's other merchant APIs (requery, refunds) also have fields called `skey` with different formulas. These helpers are only for payment responses.

```ts
import { parseGatewayParams, verifySkey } from "@/lib/fiuu";

const parsed = parseGatewayParams(new URLSearchParams(await request.text()));
if (!parsed.ok || !verifySkey(parsed.result, process.env.FIUU_SECRET_KEY!)) {
  return new Response("Invalid signature", { status: 400 });
}
```

A valid `skey` proves the message came from FIUU and was not altered. It does not prove the buyer paid the amount you expected, so the handlers also check `domain`, `amount` and `currency` against the stored order.

### Status codes

| `status` | Meaning (from the spec) | What this app does |
| --- | --- | --- |
| `00` | Successful (authorised, captured or settled) | Mark the order paid |
| `11` | Failed | Mark a pending order failed |
| `22` | Pending (also "authorised" for FPX B2B and FPX M2E) | Keep the order pending |
| anything else | Not documented for these endpoints | Record it, change nothing |

### Test vectors

`lib/fiuu/vcode.test.ts` uses the `vcode` example published in FIUU's spec (`27.60`, `ACME`, `OD8842`, verify key `f5bb0c8d...`, `MYR` -> `5bf33e6500a53830d4f80087b67e13de`). FIUU does not publish a complete `skey` example, so the `skey` vectors in `lib/fiuu/skey.test.ts` are computed from the documented formula and cross-checked with `md5sum` outside Node.js. They are labelled as computed in the test file.

## Project structure

```text
app/
  page.tsx                     Checkout page
  actions.ts                   Server Action: validates input, creates the order
  pay/[orderId]/page.tsx       Builds the signed request, auto-POSTs to FIUU
  orders/[orderId]/page.tsx    Order status page
  api/fiuu/return/route.ts     Return URL (browser POST)
  api/fiuu/notify/route.ts     Notification URL (nbcb=2)
  api/fiuu/callback/route.ts   Callback URL (nbcb=1)
  components/                  Checkout form, auto-submit form, auto-refresh, status badge
lib/
  fiuu/                        Pure FIUU helpers + unit tests (copy this folder)
  orders/                      Order types, state machine, file and memory stores
  payments/                    Shared request handling for the three endpoints
  catalog.ts                   Products and payment method options
  config.ts                    Lazy environment parsing
tests/                         Handler, state machine, store and config tests
```

To use a database, implement the three-method `OrderStore` interface in `lib/orders/types.ts`. `update` must be atomic per order, because FIUU can deliver the return, notification and callback for one payment at the same time. In SQL that is a transaction with `SELECT ... FOR UPDATE`, or a conditional `UPDATE ... WHERE status = 'pending'`.

## Going to production checklist

- [ ] **Use the notification URL as the source of truth.** FIUU's own guidance says not to rely on the return URL to update transaction status. Configure the notification and callback URLs, and keep `FIUU_RETURN_UPDATES_ORDER=false`.
- [ ] **HTTPS everywhere.** FIUU requires the return, notification and callback URLs to start with `https`. The app refuses a non-HTTPS `APP_BASE_URL` in production.
- [ ] **Register your endpoint domains** in the merchant portal if they differ from your business website domain.
- [ ] **Verify every message**: `skey` with the secret key, then `domain` equals your merchant ID, then `amount` and `currency` equal the stored order. Price orders on the server, never from client input.
- [ ] **Idempotency.** Expect duplicates. FIUU states that multiple notifications for one transaction are possible and do not mean the buyer paid twice. Process each message with an atomic, idempotent update, and acknowledge duplicates again.
- [ ] **Acknowledge correctly** and only after you have stored the result: `CBTOKEN:MPSTATOK` for the callback URL, and the backend IPN post for return and notification URLs if IPN is enabled. Return a 4xx without acknowledging when verification fails, so FIUU retries.
- [ ] **Network allowlist.** FIUU's best-practice page says to validate that notifications come from FIUU's servers. FIUU does not publish its server IP ranges in the documents referenced here. Ask FIUU support for them if you want to restrict the webhook routes by IP, and treat that as an extra layer on top of `skey`, not a replacement.
- [ ] **Match portal settings**: extended `vcode` and IPN flags must match the portal.
- [ ] **Use a real database** instead of the JSON file store. The file store is single-process only and serverless file systems are usually read-only or ephemeral.
- [ ] **Reconcile pending orders.** Use FIUU's status requery APIs for orders that stay pending (FIUU's fault-tolerance guide recommends it). Respect FIUU's rate limit of one query every 5 seconds.
- [ ] **Protect secrets.** The secret key never leaves the server. Do not log `skey`, keys or buyer details. Rotate keys through FIUU support if you suspect a leak.
- [ ] **Switch hosts**: `FIUU_ENVIRONMENT=production` with your production merchant ID and keys. Sandbox and production keys are different.

## Common pitfalls

- **Wrong key.** `vcode` uses the verify key, `skey` uses the secret key. Swapping them makes every check fail.
- **Amount formatting.** Hash exactly the string you send, with 2 decimals and no thousands separators. On the way back, hash FIUU's string as received.
- **Extended `vcode` mismatch.** If "Use extended format for Verify Payment" is on in the portal, the currency must be in the hash, and vice versa.
- **Trusting the return URL.** The browser may never come back. Wait for the notification URL.
- **Comparing `channel` values.** The `channel` FIUU sends back is not always the value you requested. The spec lists `Credit` on the return URL and `credit` on the notification URL for cards, and FPX payments come back as the specific bank (for example `FPX_MB2U` or `maybank2u`). Touch 'n Go eWallet is `TNG-EWALLET` in both directions. Do not validate payments by `channel`.
- **Returning HTML from the callback URL.** It must be exactly `CBTOKEN:MPSTATOK` in plain text, no quotes or markup.
- **Parsing the body as JSON.** FIUU posts form fields (`application/x-www-form-urlencoded` per FIUU's cheatsheet for its APIs). The spec also notes that notification and callback values are "not URL encoded", so parse leniently. This is one reason the example only generates order IDs from `[A-Z0-9]`: nothing in the signed fields can be changed by form decoding.
- **Order ID format.** Up to 40 characters. Keep it alphanumeric (the example allows `-` and `_` too).
- **Missing buyer details.** `bill_name`, `bill_email`, `bill_mobile` and `bill_desc` are mandatory. Avoid special characters in `bill_desc`; the spec warns a web application firewall can block the request.
- **Amounts at or below RM 1.00.** The channel list gives the payable range for Touch 'n Go eWallet, FPX B2C and cards as "> 1.00".
- **Embedding the payment page in an iframe.** The spec warns that banks and channels block this.
- **Sandbox is not production.** FIUU notes that sandbox configuration can differ from production. Test again with your production account before launch.

## Not confirmed

These points could not be confirmed from FIUU's public documentation. The code takes the conservative option and says so in comments.

- **Notification server IP ranges** are not published in the documents referenced here. No IP allowlist is implemented.
- **Sandbox IPN host.** The spec gives `https://pay.fiuu.com/RMS/API/chkstat/returnipn.php` for production. The sandbox URL (`https://sandbox-payment.fiuu.com/RMS/API/chkstat/returnipn.php`) is derived from the documented host substitution rule. FIUU's WooCommerce plugin uses the same sandbox host, but with the older `/MOLPay/` path prefix.
- **Per-request `returnurl` and `callbackurl`.** The spec marks `returnurl` as "for selected merchants only". This app sends both, but the URLs configured in the portal are the ones to rely on.
- **Exact wire format of webhook bodies.** The spec says values are "not URL encoded" without giving the content type. The handlers accept URL-encoded, raw and multipart bodies.
- **IPN body encoding.** FIUU's PHP samples join `key=value` pairs without URL-encoding. This app sends a properly form-encoded body, which standard form parsers decode to the same values. It has not been checked against FIUU's live endpoint.
- **Callback retry count.** The spec says FIUU retries the callback up to 3 times at 15-minute intervals. FIUU's cheatsheet says up to 4 retries.
- **Touch 'n Go eWallet in sandbox.** Whether TNG eWallet is enabled on sandbox accounts by default, and what test credentials it uses, is not documented publicly. Ask FIUU support to enable the channels you need.
- **Retrying a failed order with the same `orderid`.** Not documented. The example asks for a new checkout instead.
- **`skey` test vector.** FIUU does not publish one; the vectors used are computed (see [Test vectors](#test-vectors)).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build (works without credentials) |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint (Next.js core web vitals + TypeScript rules) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit and handler tests |

## References

FIUU official sources used for this example:

- FIUU API Spec for Merchant, v13.97 (PDF, last updated 25 Sep 2026), in the official documentation repository: https://github.com/FiuuPayment/Documentation-Fiuu_API_Spec
- Initiating Payment (hosted page URLs for sandbox and production): https://docs.fiuu.dev/reference/initiating-payment
- Security & Data Integrity (verify key, secret key, `vcode`, `skey`): https://docs.fiuu.dev/reference/security-data-integrity
- Simulation (Sandbox Account) (sandbox hosts): https://docs.fiuu.dev/reference/simulation-sandbox-account
- Channel Lists (`TNG-EWALLET`, `fpx`, `credit`): https://docs.fiuu.dev/reference/channel-lists
- Payment Page Integration (request parameters): https://docs.fiuu.dev/reference/payment-page-integration
- Getting Payment Result (response parameters, status codes): https://docs.fiuu.dev/reference/getting-payment-result-1
- Payment Status Notification (return, notification and callback URLs, IPN, `CBTOKEN:MPSTATOK`): https://docs.fiuu.dev/reference/payment-status-notification
- TL;DR summary of the 3 endpoints and IPN: https://docs.fiuu.dev/reference/tldr
- Best Practices for High Fault-Tolerance: https://docs.fiuu.dev/docs/best-practices-for-high-fault-tolerance-with-fiuu
- `vcode` verification tool: https://api.fiuu.com/RMS/query/vcode.php
- Cheatsheet and best practices (do not rely on return URL, IPN retries, form encoding, sandbox IP whitelisting): https://github.com/FiuuPayment/Cheatsheet-BestPractices-Fiuu_API
- Official PHP SDK (hosted page URLs, amount formatting, `skey` check): https://github.com/FiuuPayment/SDK-Fiuu_PHP
- Official WooCommerce plugin (endpoint handling by `nbcb`, IPN acknowledgement, amount and currency validation): https://github.com/FiuuPayment/Shopping-Cart-Plugins-Fiuu_WooCommerce

Framework documentation:

- Next.js App Router, Route Handlers and `after()`: https://nextjs.org/docs/app
- Node.js `crypto.timingSafeEqual`: https://nodejs.org/api/crypto.html#cryptotimingsafeequala-b

## License

[MIT](./LICENSE). Copyright (c) 2026 Muhammad Irfan Nazarudin.

FIUU, Touch 'n Go eWallet, FPX and other names are trademarks of their respective owners and are used here only to describe compatibility.
