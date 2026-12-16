import { outcomeOf, type FiuuEndpoint } from "@/lib/fiuu";
import type { Order, PaymentEvent } from "./types";

/** A verified FIUU payment result, ready to apply to an order. */
export interface GatewayUpdate {
  source: FiuuEndpoint;
  tranID: string;
  status: string;
  amount: string;
  currency: string;
  channel?: string;
  paydate?: string;
  errorCode?: string;
  errorDesc?: string;
  /** ISO timestamp of when we received it. */
  at: string;
  /**
   * Whether this result may change the order status. Notification and callback
   * results are authoritative. Return URL results are only if configured.
   */
  authoritative: boolean;
}

export type ApplyOutcome =
  /** Order status/fields changed. */
  | "applied"
  /** Exact same result was already processed. Nothing changed. */
  | "duplicate"
  /** Stored for information only (e.g. browser return). */
  | "recorded"
  /** Valid but not applicable (e.g. a failure arriving after the order was paid). */
  | "ignored";

function toEvent(update: GatewayUpdate, applied: boolean, note?: string): PaymentEvent {
  return {
    at: update.at,
    source: update.source,
    tranID: update.tranID,
    status: update.status,
    amount: update.amount,
    currency: update.currency,
    channel: update.channel,
    paydate: update.paydate,
    errorCode: update.errorCode || undefined,
    errorDesc: update.errorDesc || undefined,
    applied,
    note,
  };
}

/**
 * Pure, idempotent state transition. Safe to call any number of times with the same
 * update: FIUU documents that one payment can be reported several times across the
 * return, notification and callback URLs, and retries unacknowledged deliveries.
 */
export function applyGatewayUpdate(order: Order, update: GatewayUpdate): { order: Order; outcome: ApplyOutcome } {
  const seen = order.events.some(
    (e) => e.source === update.source && e.tranID === update.tranID && e.status === update.status,
  );
  if (seen) return { order, outcome: "duplicate" };

  const next: Order = { ...order, updatedAt: update.at };
  const record = (applied: boolean, note?: string) => {
    next.events = [...order.events, toEvent(update, applied, note)];
  };

  if (!update.authoritative) {
    next.returnStatus = update.status;
    record(false, "Browser return. Order status waits for the notification URL.");
    return { order: next, outcome: "recorded" };
  }

  const outcome = outcomeOf(update.status);

  if (order.status === "paid") {
    if (outcome === "success" && update.tranID === order.tranID) {
      record(false, "Already paid by this transaction.");
      return { order: next, outcome: "duplicate" };
    }
    if (outcome === "success") {
      next.needsReview =
        `Second successful payment (tranID ${update.tranID}) for an order already paid by ` +
        `tranID ${order.tranID}. Refund one of them.`;
      record(false, "Order already paid by another transaction.");
      return { order: next, outcome: "ignored" };
    }
    record(false, `Status ${update.status} ignored: order already paid.`);
    return { order: next, outcome: "ignored" };
  }

  switch (outcome) {
    case "success":
      next.status = "paid";
      next.gatewayStatus = update.status;
      next.tranID = update.tranID;
      next.paidAt = update.at;
      next.paidChannel = update.channel;
      record(true);
      return { order: next, outcome: "applied" };
    case "failed":
      next.status = "failed";
      next.gatewayStatus = update.status;
      next.tranID = update.tranID;
      record(true);
      return { order: next, outcome: "applied" };
    case "pending":
      next.status = "pending";
      next.gatewayStatus = update.status;
      next.tranID = update.tranID;
      record(true);
      return { order: next, outcome: "applied" };
    default:
      record(false, `Unknown status code "${update.status}".`);
      return { order: next, outcome: "ignored" };
  }
}

/** Stores a verified but rejected result (e.g. wrong amount) and flags the order. */
export function recordRejectedUpdate(order: Order, update: GatewayUpdate, reason: string): Order {
  const seen = order.events.some(
    (e) => e.source === update.source && e.tranID === update.tranID && e.status === update.status,
  );
  if (seen) return order;
  return {
    ...order,
    updatedAt: update.at,
    needsReview: reason,
    events: [...order.events, toEvent(update, false, `Rejected: ${reason}`)],
  };
}
