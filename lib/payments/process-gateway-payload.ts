import type { FiuuConfig } from "@/lib/config";
import {
  endpointOf,
  formatAmount,
  parseAmountToMinor,
  parseGatewayParams,
  verifySkey,
  type FiuuEndpoint,
  type FiuuPaymentResult,
} from "@/lib/fiuu";
import {
  applyGatewayUpdate,
  recordRejectedUpdate,
  type ApplyOutcome,
  type GatewayUpdate,
  type Order,
  type OrderStore,
} from "@/lib/orders";

export type ProcessResult =
  | { kind: "malformed"; missing: string[] }
  | { kind: "invalid_signature"; endpoint: FiuuEndpoint; orderId: string }
  | { kind: "wrong_merchant"; endpoint: FiuuEndpoint; orderId: string }
  | { kind: "unknown_order"; endpoint: FiuuEndpoint; orderId: string }
  | { kind: "rejected"; endpoint: FiuuEndpoint; orderId: string; reason: string }
  | { kind: "ok"; endpoint: FiuuEndpoint; orderId: string; outcome: ApplyOutcome; order: Order };

export interface ProcessDeps {
  config: Pick<FiuuConfig, "merchantId" | "secretKey" | "returnUpdatesOrder">;
  store: OrderStore;
  now?: () => Date;
}

/**
 * Shared logic for the return, notification and callback URLs:
 *   1. parse the POST body
 *   2. verify skey (constant time) BEFORE touching any data
 *   3. check the merchant ID, that the order exists, and that amount and currency
 *      match what we asked for (the skey proves FIUU sent it, not that it is the
 *      amount you expected)
 *   4. apply the status through an idempotent state transition
 */
export async function processGatewayPayload(
  params: Iterable<[string, string]>,
  deps: ProcessDeps,
): Promise<{ result: ProcessResult; payload?: FiuuPaymentResult }> {
  const parsed = parseGatewayParams(params);
  if (!parsed.ok) return { result: { kind: "malformed", missing: parsed.missing } };

  const payload = parsed.result;
  const endpoint = endpointOf(payload.nbcb);
  const orderId = payload.orderid;

  if (!verifySkey(payload, deps.config.secretKey)) {
    return { result: { kind: "invalid_signature", endpoint, orderId }, payload };
  }

  if (payload.domain !== deps.config.merchantId) {
    return { result: { kind: "wrong_merchant", endpoint, orderId }, payload };
  }

  const existing = await deps.store.get(orderId);
  if (!existing) return { result: { kind: "unknown_order", endpoint, orderId }, payload };

  const update: GatewayUpdate = {
    source: endpoint,
    tranID: payload.tranID,
    status: payload.status,
    amount: payload.amount,
    currency: payload.currency,
    channel: payload.channel,
    paydate: payload.paydate,
    errorCode: payload.error_code,
    errorDesc: payload.error_desc,
    at: (deps.now?.() ?? new Date()).toISOString(),
    authoritative: endpoint !== "return" || deps.config.returnUpdatesOrder,
  };

  const paidMinor = parseAmountToMinor(payload.amount);
  if (paidMinor !== existing.amountMinor || payload.currency !== existing.currency) {
    const reason =
      `Expected ${existing.currency} ${formatAmount(existing.amountMinor)}, ` +
      `FIUU reported ${payload.currency} ${payload.amount}.`;
    await deps.store.update(orderId, (order) => recordRejectedUpdate(order, update, reason));
    return { result: { kind: "rejected", endpoint, orderId, reason }, payload };
  }

  let outcome: ApplyOutcome = "duplicate";
  const order = await deps.store.update(orderId, (current) => {
    const applied = applyGatewayUpdate(current, update);
    outcome = applied.outcome;
    return applied.order;
  });
  if (!order) return { result: { kind: "unknown_order", endpoint, orderId }, payload };

  return { result: { kind: "ok", endpoint, orderId, outcome, order }, payload };
}
