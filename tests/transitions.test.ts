import { describe, expect, it } from "vitest";
import { applyGatewayUpdate, recordRejectedUpdate, type GatewayUpdate } from "@/lib/orders";
import { makeOrder } from "./helpers";

const update = (overrides: Partial<GatewayUpdate> = {}): GatewayUpdate => ({
  source: "notification",
  tranID: "1001",
  status: "00",
  amount: "15.90",
  currency: "MYR",
  channel: "TNG-EWALLET",
  at: "2026-01-15T02:01:00.000Z",
  authoritative: true,
  ...overrides,
});

describe("applyGatewayUpdate", () => {
  it("marks a pending order as paid on 00", () => {
    const { order, outcome } = applyGatewayUpdate(makeOrder(), update());
    expect(outcome).toBe("applied");
    expect(order).toMatchObject({ status: "paid", gatewayStatus: "00", tranID: "1001", paidChannel: "TNG-EWALLET" });
    expect(order.events).toHaveLength(1);
  });

  it("marks a pending order as failed on 11 and keeps it pending on 22", () => {
    expect(applyGatewayUpdate(makeOrder(), update({ status: "11" })).order.status).toBe("failed");
    const pending = applyGatewayUpdate(makeOrder(), update({ status: "22" })).order;
    expect(pending).toMatchObject({ status: "pending", gatewayStatus: "22" });
  });

  it("is idempotent for the same source, transaction and status", () => {
    const first = applyGatewayUpdate(makeOrder(), update()).order;
    const second = applyGatewayUpdate(first, update({ at: "2026-01-15T02:05:00.000Z" }));
    expect(second.outcome).toBe("duplicate");
    expect(second.order).toBe(first);
  });

  it("records the same result from another endpoint without changing a paid order", () => {
    const paid = applyGatewayUpdate(makeOrder(), update()).order;
    const viaCallback = applyGatewayUpdate(paid, update({ source: "callback" }));
    expect(viaCallback.outcome).toBe("duplicate");
    expect(viaCallback.order.status).toBe("paid");
    expect(viaCallback.order.events.at(-1)?.applied).toBe(false);
  });

  it("never downgrades a paid order", () => {
    const paid = applyGatewayUpdate(makeOrder(), update()).order;
    const late = applyGatewayUpdate(paid, update({ status: "11", tranID: "1002" }));
    expect(late.outcome).toBe("ignored");
    expect(late.order.status).toBe("paid");
  });

  it("flags a second successful payment for review", () => {
    const paid = applyGatewayUpdate(makeOrder(), update()).order;
    const second = applyGatewayUpdate(paid, update({ tranID: "1002" }));
    expect(second.outcome).toBe("ignored");
    expect(second.order.tranID).toBe("1001");
    expect(second.order.needsReview).toMatch(/Second successful payment/);
  });

  it("allows a failed order to become paid (deferred update)", () => {
    const failed = applyGatewayUpdate(makeOrder(), update({ status: "11" })).order;
    const paid = applyGatewayUpdate(failed, update({ source: "callback", status: "00" }));
    expect(paid.outcome).toBe("applied");
    expect(paid.order.status).toBe("paid");
  });

  it("only records non-authoritative (browser return) results", () => {
    const { order, outcome } = applyGatewayUpdate(makeOrder(), update({ source: "return", authoritative: false }));
    expect(outcome).toBe("recorded");
    expect(order.status).toBe("pending");
    expect(order.returnStatus).toBe("00");
  });

  it("ignores unknown status codes", () => {
    const { order, outcome } = applyGatewayUpdate(makeOrder(), update({ status: "99" }));
    expect(outcome).toBe("ignored");
    expect(order.status).toBe("pending");
  });
});

describe("recordRejectedUpdate", () => {
  it("flags the order and does not change status", () => {
    const order = recordRejectedUpdate(makeOrder(), update({ amount: "0.10" }), "amount mismatch");
    expect(order.status).toBe("pending");
    expect(order.needsReview).toBe("amount mismatch");
    expect(order.events[0]?.applied).toBe(false);
  });
});
