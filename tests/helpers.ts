import type { FiuuConfig } from "@/lib/config";
import { computeSkey, type SkeyFields } from "@/lib/fiuu";
import type { Order } from "@/lib/orders";

export const TEST_CONFIG: FiuuConfig = {
  merchantId: "SB_examplemerchant",
  verifyKey: "example-verify-key-not-real",
  secretKey: "example-secret-key-not-real",
  environment: "sandbox",
  baseUrl: "https://shop.example.com",
  extendedVcode: false,
  ipnEnabled: false,
  returnUpdatesOrder: false,
};

export function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: "FNTEST0001",
    createdAt: "2026-01-15T02:00:00.000Z",
    updatedAt: "2026-01-15T02:00:00.000Z",
    productId: "ebook",
    description: "Payments 101 ebook",
    amountMinor: 1590,
    currency: "MYR",
    requestedChannel: "TNG-EWALLET",
    buyer: { name: "Test Buyer", email: "buyer@example.com", mobile: "0123456789" },
    status: "pending",
    events: [],
    ...overrides,
  };
}

/** Builds a FIUU-style POST body with a valid skey (unless `skey` is overridden). */
export function gatewayBody(
  overrides: Partial<SkeyFields> & { nbcb?: string; channel?: string; skey?: string } = {},
  secretKey = TEST_CONFIG.secretKey,
): URLSearchParams {
  const fields: SkeyFields = {
    tranID: "30810850",
    orderid: "FNTEST0001",
    status: "00",
    domain: TEST_CONFIG.merchantId,
    amount: "15.90",
    currency: "MYR",
    paydate: "2026-01-15 10:20:30",
    appcode: "123456",
    ...overrides,
  };
  const body = new URLSearchParams();
  if (overrides.nbcb) body.set("nbcb", overrides.nbcb);
  body.set("amount", fields.amount);
  body.set("orderid", fields.orderid);
  body.set("tranID", fields.tranID);
  body.set("domain", fields.domain);
  body.set("status", fields.status);
  body.set("appcode", fields.appcode);
  body.set("error_code", "");
  body.set("error_desc", "");
  body.set("skey", overrides.skey ?? computeSkey(fields, secretKey));
  body.set("currency", fields.currency);
  body.set("channel", overrides.channel ?? "TNG-EWALLET");
  body.set("paydate", fields.paydate);
  return body;
}

export function postForm(url: string, body: URLSearchParams): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
}

export const silentLog = { info: () => {}, warn: () => {}, error: () => {} };
