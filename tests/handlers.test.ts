import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryOrderStore } from "@/lib/orders";
import { handleReturn, handleWebhook, type HandlerDeps } from "@/lib/payments/http";
import { TEST_CONFIG, gatewayBody, makeOrder, postForm, silentLog } from "./helpers";

let store: MemoryOrderStore;
let fetchImpl: ReturnType<typeof vi.fn>;
let deps: HandlerDeps;

beforeEach(async () => {
  store = new MemoryOrderStore();
  await store.create(makeOrder());
  fetchImpl = vi.fn(async () => new Response("", { status: 200 }));
  deps = {
    config: TEST_CONFIG,
    store,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    log: silentLog,
    now: () => new Date("2026-01-15T02:01:00.000Z"),
  };
});

const notify = (body: URLSearchParams, extra: Partial<HandlerDeps> = {}) =>
  handleWebhook(postForm("https://shop.example.com/api/fiuu/notify", body), "notify", { ...deps, ...extra });

describe("notification URL", () => {
  it("marks the order paid and answers 200 without IPN when IPN is disabled", async () => {
    const res = await notify(gatewayBody({ nbcb: "2" }));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("OK");
    expect((await store.get("FNTEST0001"))?.status).toBe("paid");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("posts the IPN acknowledgement with treq=1 when IPN is enabled", async () => {
    await notify(gatewayBody({ nbcb: "2" }), { config: { ...TEST_CONFIG, ipnEnabled: true } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://sandbox-payment.fiuu.com/RMS/API/chkstat/returnipn.php");
    const sent = new URLSearchParams(String(init.body));
    expect(sent.get("treq")).toBe("1");
    expect(sent.get("nbcb")).toBe("2");
    expect(sent.get("skey")).toBe(gatewayBody({ nbcb: "2" }).get("skey"));
  });

  it("is idempotent when FIUU retries", async () => {
    await notify(gatewayBody({ nbcb: "2" }));
    const again = await notify(gatewayBody({ nbcb: "2" }));
    expect(again.status).toBe(200);
    const order = await store.get("FNTEST0001");
    expect(order?.status).toBe("paid");
    expect(order?.events).toHaveLength(1);
  });

  it("rejects a bad skey with 400 and no acknowledgement", async () => {
    const res = await notify(gatewayBody({ nbcb: "2" }, "wrong-secret"), {
      config: { ...TEST_CONFIG, ipnEnabled: true },
    });
    expect(res.status).toBe(400);
    expect((await store.get("FNTEST0001"))?.status).toBe("pending");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a correctly signed payload with the wrong amount and flags the order", async () => {
    const res = await notify(gatewayBody({ nbcb: "2", amount: "1.00" }));
    expect(res.status).toBe(400);
    const order = await store.get("FNTEST0001");
    expect(order?.status).toBe("pending");
    expect(order?.needsReview).toMatch(/Expected MYR 15.90/);
  });

  it("rejects a different merchant ID", async () => {
    const res = await notify(gatewayBody({ nbcb: "2", domain: "SB_someoneelse" }));
    expect(res.status).toBe(400);
  });

  it("rejects unknown orders and malformed bodies", async () => {
    expect((await notify(gatewayBody({ nbcb: "2", orderid: "UNKNOWN" }))).status).toBe(400);
    expect((await notify(new URLSearchParams("orderid=FNTEST0001"))).status).toBe(400);
  });

  it("runs the IPN acknowledgement through `defer` (Next.js after())", async () => {
    const tasks: Array<() => Promise<void>> = [];
    await notify(gatewayBody({ nbcb: "2" }), {
      config: { ...TEST_CONFIG, ipnEnabled: true },
      defer: (task) => tasks.push(task),
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    await tasks[0]?.();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("callback URL", () => {
  it("answers with the plain-text CBTOKEN acknowledgement", async () => {
    const res = await handleWebhook(
      postForm("https://shop.example.com/api/fiuu/callback", gatewayBody({ nbcb: "1", status: "00" })),
      "callback",
      deps,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(await res.text()).toBe("CBTOKEN:MPSTATOK");
    expect((await store.get("FNTEST0001"))?.status).toBe("paid");
  });

  it("still acknowledges a callback that arrives after the order is paid", async () => {
    await notify(gatewayBody({ nbcb: "2" }));
    const res = await handleWebhook(
      postForm("https://shop.example.com/api/fiuu/callback", gatewayBody({ nbcb: "1" })),
      "callback",
      deps,
    );
    expect(await res.text()).toBe("CBTOKEN:MPSTATOK");
  });

  it("does not acknowledge an unverified callback", async () => {
    const res = await handleWebhook(
      postForm("https://shop.example.com/api/fiuu/callback", gatewayBody({ nbcb: "1", skey: "0".repeat(32) })),
      "callback",
      deps,
    );
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain("CBTOKEN");
  });
});

describe("return URL", () => {
  const ret = (body: URLSearchParams, extra: Partial<HandlerDeps> = {}) =>
    handleReturn(postForm("https://shop.example.com/api/fiuu/return", body), { ...deps, ...extra });

  it("redirects with 303 and records the result without changing status by default", async () => {
    const res = await ret(gatewayBody());
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://shop.example.com/orders/FNTEST0001");
    const order = await store.get("FNTEST0001");
    expect(order?.status).toBe("pending");
    expect(order?.returnStatus).toBe("00");
  });

  it("updates the order when FIUU_RETURN_UPDATES_ORDER is enabled", async () => {
    await ret(gatewayBody(), { config: { ...TEST_CONFIG, returnUpdatesOrder: true } });
    expect((await store.get("FNTEST0001"))?.status).toBe("paid");
  });

  it("flags an unverified response in the redirect and ignores it", async () => {
    const res = await ret(gatewayBody({}, "wrong-secret"));
    expect(res.headers.get("location")).toBe("https://shop.example.com/orders/FNTEST0001?notice=unverified");
    expect((await store.get("FNTEST0001"))?.events).toHaveLength(0);
  });

  it("refuses to redirect to an unsafe order ID", async () => {
    const res = await ret(gatewayBody({ orderid: "../../evil" }));
    expect(res.status).toBe(400);
  });

  it("accepts multipart form bodies too", async () => {
    const form = new FormData();
    for (const [key, value] of gatewayBody()) form.append(key, value);
    const res = await handleReturn(
      new Request("https://shop.example.com/api/fiuu/return", { method: "POST", body: form }),
      deps,
    );
    expect(res.status).toBe(303);
    expect((await store.get("FNTEST0001"))?.returnStatus).toBe("00");
  });
});
