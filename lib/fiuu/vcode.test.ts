import { describe, expect, it } from "vitest";
import { computeVcode } from "./vcode";

describe("computeVcode", () => {
  // OFFICIAL vector: copied from the PHP example in FIUU's "API Spec for Merchant"
  // v13.97, section "vcode (in payment request)", and
  // https://docs.fiuu.dev/reference/security-data-integrity (extended vcode on).
  it("matches the published extended-vcode example from the FIUU spec", () => {
    expect(
      computeVcode({
        amount: "27.60",
        merchantId: "ACME",
        orderId: "OD8842",
        verifyKey: "f5bb0c8de146c67b44babbf4e6584cc0",
        currency: "MYR",
      }),
    ).toBe("5bf33e6500a53830d4f80087b67e13de");
  });

  // COMPUTED vector (not published by FIUU): same inputs with extended vcode off,
  // i.e. md5("27.60" + "ACME" + "OD8842" + "f5bb0c8de146c67b44babbf4e6584cc0").
  // Cross-checked with `printf '%s' ... | md5sum`.
  it("computes the non-extended vcode (computed vector)", () => {
    expect(
      computeVcode({
        amount: "27.60",
        merchantId: "ACME",
        orderId: "OD8842",
        verifyKey: "f5bb0c8de146c67b44babbf4e6584cc0",
      }),
    ).toBe("511b10ef1fe0f678ee85aaafc1b36934");
  });

  it("is sensitive to amount formatting, so format once and reuse the string", () => {
    const base = { merchantId: "ACME", orderId: "OD8842", verifyKey: "k" };
    expect(computeVcode({ ...base, amount: "27.6" })).not.toBe(computeVcode({ ...base, amount: "27.60" }));
  });
});
