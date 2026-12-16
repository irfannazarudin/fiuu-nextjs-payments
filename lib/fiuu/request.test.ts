import { describe, expect, it } from "vitest";
import { FIUU_CHANNELS } from "./constants";
import { buildPaymentRequest, hostedPaymentPageUrl, toPaymentUrl, type PaymentRequestInput } from "./request";
import { computeVcode } from "./vcode";

const input: PaymentRequestInput = {
  environment: "sandbox",
  merchantId: "SB_examplemerchant",
  verifyKey: "example-verify-key",
  extendedVcode: false,
  orderId: "ORDER-123",
  amount: "15.90",
  currency: "MYR",
  billName: "Test Buyer",
  billEmail: "buyer@example.com",
  billMobile: "0123456789",
  billDesc: "Order ORDER-123",
  country: "MY",
  channel: FIUU_CHANNELS.TNG_EWALLET,
  returnUrl: "https://shop.example.com/api/fiuu/return",
  callbackUrl: "https://shop.example.com/api/fiuu/callback",
  cancelUrl: "https://shop.example.com/orders/ORDER-123?cancelled=1",
};

describe("hostedPaymentPageUrl", () => {
  it("uses the documented sandbox and production hosts with a trailing slash", () => {
    expect(hostedPaymentPageUrl("sandbox", "SB_x")).toBe("https://sandbox-payment.fiuu.com/RMS/pay/SB_x/");
    expect(hostedPaymentPageUrl("production", "acme")).toBe("https://pay.fiuu.com/RMS/pay/acme/");
  });
});

describe("buildPaymentRequest", () => {
  it("builds a POST request with the mandatory fields and a vcode", () => {
    const req = buildPaymentRequest(input);
    expect(req.method).toBe("POST");
    expect(req.action).toBe("https://sandbox-payment.fiuu.com/RMS/pay/SB_examplemerchant/");
    expect(req.fields).toMatchObject({
      amount: "15.90",
      orderid: "ORDER-123",
      bill_name: "Test Buyer",
      bill_email: "buyer@example.com",
      bill_mobile: "0123456789",
      bill_desc: "Order ORDER-123",
      currency: "MYR",
      country: "MY",
      channel: "TNG-EWALLET",
      returnurl: input.returnUrl,
      callbackurl: input.callbackUrl,
      cancelurl: input.cancelUrl,
    });
    expect(req.fields.vcode).toBe(
      computeVcode({ amount: "15.90", merchantId: "SB_examplemerchant", orderId: "ORDER-123", verifyKey: "example-verify-key" }),
    );
  });

  it("includes the currency in the vcode only when extended vcode is enabled", () => {
    const normal = buildPaymentRequest(input).fields.vcode;
    const extended = buildPaymentRequest({ ...input, extendedVcode: true }).fields.vcode;
    expect(extended).not.toBe(normal);
    expect(extended).toBe(
      computeVcode({
        amount: "15.90",
        merchantId: "SB_examplemerchant",
        orderId: "ORDER-123",
        verifyKey: "example-verify-key",
        currency: "MYR",
      }),
    );
  });

  it("omits channel when the buyer should choose on the hosted page", () => {
    const req = buildPaymentRequest({ ...input, channel: undefined });
    expect(req.fields).not.toHaveProperty("channel");
  });

  it("does not let `extra` override signed fields", () => {
    const req = buildPaymentRequest({ ...input, extra: { amount: "0.01", vcode: "x", langcode: "en" } });
    expect(req.fields.amount).toBe("15.90");
    expect(req.fields.vcode).not.toBe("x");
    expect(req.fields.langcode).toBe("en");
  });

  it.each([
    ["amount without 2 decimals", { amount: "15.9" }],
    ["amount with a comma", { amount: "1,500.00" }],
    ["order id longer than 40 chars", { orderId: "A".repeat(41) }],
    ["order id with spaces", { orderId: "ORDER 1" }],
    ["lower-case currency", { currency: "myr" }],
    ["missing verify key", { verifyKey: "" }],
  ])("rejects %s", (_label, override) => {
    expect(() => buildPaymentRequest({ ...input, ...override })).toThrow();
  });
});

describe("toPaymentUrl", () => {
  it("encodes the fields as a query string", () => {
    const url = new URL(toPaymentUrl(buildPaymentRequest(input)));
    expect(url.origin + url.pathname).toBe("https://sandbox-payment.fiuu.com/RMS/pay/SB_examplemerchant/");
    expect(url.searchParams.get("bill_email")).toBe("buyer@example.com");
    expect(url.searchParams.get("channel")).toBe("TNG-EWALLET");
  });
});
