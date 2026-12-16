import { describe, expect, it } from "vitest";
import { endpointOf, outcomeOf, parseGatewayParams } from "./response";

const body =
  "nbcb=2&amount=1.10&orderid=DEMO1001&tranID=30810850&domain=SB_examplemerchant&status=00" +
  "&appcode=123456&error_code=&error_desc=&skey=aaf7ec0b0ae8f97c761c5203e85d5afa&currency=MYR" +
  "&channel=TNG-EWALLET&paydate=2026-01-15+10%3A20%3A30";

describe("parseGatewayParams", () => {
  it("parses a form-encoded notification", () => {
    const parsed = parseGatewayParams(new URLSearchParams(body));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.result).toMatchObject({
      nbcb: "2",
      tranID: "30810850",
      orderid: "DEMO1001",
      status: "00",
      domain: "SB_examplemerchant",
      amount: "1.10",
      currency: "MYR",
      paydate: "2026-01-15 10:20:30",
      appcode: "123456",
      channel: "TNG-EWALLET",
      error_code: "",
    });
    expect(parsed.result.raw[0]).toEqual(["nbcb", "2"]);
    expect(parsed.result.raw).toHaveLength(13);
  });

  it("accepts a raw, non-encoded space in paydate", () => {
    const parsed = parseGatewayParams(new URLSearchParams(body.replace("2026-01-15+10%3A20%3A30", "2026-01-15 10:20:30")));
    expect(parsed.ok && parsed.result.paydate).toBe("2026-01-15 10:20:30");
  });

  it("treats a missing appcode as empty", () => {
    const parsed = parseGatewayParams(new URLSearchParams(body.replace("&appcode=123456", "")));
    expect(parsed.ok && parsed.result.appcode).toBe("");
  });

  it("reports missing required fields", () => {
    const parsed = parseGatewayParams(new URLSearchParams("orderid=X&status=00"));
    expect(parsed).toEqual({
      ok: false,
      missing: ["tranID", "domain", "amount", "currency", "paydate", "skey"],
    });
  });
});

describe("endpointOf", () => {
  it("maps nbcb to the endpoint", () => {
    expect(endpointOf("1")).toBe("callback");
    expect(endpointOf("2")).toBe("notification");
    expect(endpointOf(undefined)).toBe("return");
  });
});

describe("outcomeOf", () => {
  it("maps documented status codes", () => {
    expect(outcomeOf("00")).toBe("success");
    expect(outcomeOf("11")).toBe("failed");
    expect(outcomeOf("22")).toBe("pending");
    expect(outcomeOf("-1")).toBe("unknown");
  });
});
