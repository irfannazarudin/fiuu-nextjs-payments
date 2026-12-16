import { describe, expect, it } from "vitest";
import { computePreSkey, computeSkey, verifySkey, type SkeyFields } from "./skey";

// FIUU does not publish a full input/output example for the payment response skey.
// The vectors below are COMPUTED from the documented formula
//   pre_skey = md5( tranID orderid status domain amount currency )
//   skey     = md5( paydate domain pre_skey appcode secret_key )
// and were cross-checked outside Node with `printf '%s' ... | md5sum`.
// All values (merchant ID, secret key, transaction IDs) are made up.
const SECRET = "example-secret-key-not-real";

const success: SkeyFields = {
  tranID: "30810850",
  orderid: "DEMO1001",
  status: "00",
  domain: "SB_examplemerchant",
  amount: "1.10",
  currency: "MYR",
  paydate: "2026-01-15 10:20:30",
  appcode: "123456",
};

const failedNoAppcode: SkeyFields = {
  tranID: "30810851",
  orderid: "DEMO1002",
  status: "11",
  domain: "SB_examplemerchant",
  amount: "1.10",
  currency: "MYR",
  paydate: "2026-01-15 10:21:00",
  appcode: "",
};

describe("skey (computed vectors)", () => {
  it("computes the first hash", () => {
    expect(computePreSkey(success)).toBe("6b31315ec886d080983c1fe7f915f290");
  });

  it("computes the final hash", () => {
    expect(computeSkey(success, SECRET)).toBe("aaf7ec0b0ae8f97c761c5203e85d5afa");
  });

  it("handles an empty appcode", () => {
    expect(computeSkey(failedNoAppcode, SECRET)).toBe("64734f196d37e50e07c6c40659d08f64");
  });
});

describe("verifySkey", () => {
  const skey = "aaf7ec0b0ae8f97c761c5203e85d5afa";

  it("accepts a valid skey", () => {
    expect(verifySkey({ ...success, skey }, SECRET)).toBe(true);
  });

  it("accepts an upper-case skey", () => {
    expect(verifySkey({ ...success, skey: skey.toUpperCase() }, SECRET)).toBe(true);
  });

  it("rejects the wrong secret key", () => {
    expect(verifySkey({ ...success, skey }, "another-secret")).toBe(false);
  });

  it("rejects an empty secret key", () => {
    expect(verifySkey({ ...success, skey }, "")).toBe(false);
  });

  it.each([
    ["amount", "100.10"],
    ["status", "11"],
    ["orderid", "DEMO9999"],
    ["currency", "SGD"],
    ["paydate", "2026-01-15 10:20:31"],
    ["domain", "SB_othermerchant"],
    ["appcode", "654321"],
    ["tranID", "30810859"],
  ] as const)("rejects a tampered %s", (field, value) => {
    expect(verifySkey({ ...success, [field]: value, skey }, SECRET)).toBe(false);
  });

  it("rejects malformed skey values without throwing", () => {
    expect(verifySkey({ ...success, skey: "" }, SECRET)).toBe(false);
    expect(verifySkey({ ...success, skey: "not-a-hash" }, SECRET)).toBe(false);
    expect(verifySkey({ ...success, skey: `${skey}00` }, SECRET)).toBe(false);
  });
});
