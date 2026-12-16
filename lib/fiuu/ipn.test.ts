import { describe, expect, it, vi } from "vitest";
import { buildIpnAckBody, ipnAckUrl, sendIpnAck } from "./ipn";

describe("ipnAckUrl", () => {
  it("points at returnipn.php on the payment host", () => {
    expect(ipnAckUrl("production")).toBe("https://pay.fiuu.com/RMS/API/chkstat/returnipn.php");
    expect(ipnAckUrl("sandbox")).toBe("https://sandbox-payment.fiuu.com/RMS/API/chkstat/returnipn.php");
  });
});

describe("buildIpnAckBody", () => {
  it("echoes every field in order and appends treq=1", () => {
    const body = buildIpnAckBody([
      ["nbcb", "2"],
      ["orderid", "DEMO1001"],
      ["paydate", "2026-01-15 10:20:30"],
    ]);
    expect([...body.entries()]).toEqual([
      ["nbcb", "2"],
      ["orderid", "DEMO1001"],
      ["paydate", "2026-01-15 10:20:30"],
      ["treq", "1"],
    ]);
  });

  it("forces treq to 1 even if it was already present", () => {
    const body = buildIpnAckBody([
      ["treq", "0"],
      ["orderid", "X"],
    ]);
    expect(body.getAll("treq")).toEqual(["1"]);
  });
});

describe("sendIpnAck", () => {
  it("POSTs a form-encoded body", async () => {
    const fetchImpl = vi.fn(async () => new Response("", { status: 200 }));
    const result = await sendIpnAck({
      environment: "sandbox",
      received: [["orderid", "X"]],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: true, httpStatus: 200 });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://sandbox-payment.fiuu.com/RMS/API/chkstat/returnipn.php");
    expect(init.method).toBe("POST");
    expect(init.body).toBe("orderid=X&treq=1");
  });

  it("never throws on network errors", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    const result = await sendIpnAck({
      environment: "production",
      received: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(result).toEqual({ ok: false, error: "ECONNRESET" });
  });
});
