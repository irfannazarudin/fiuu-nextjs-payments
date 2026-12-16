import { getFiuuConfig, type FiuuConfig } from "@/lib/config";
import { FIUU_CALLBACK_ACK, sendIpnAck, type FiuuPaymentResult } from "@/lib/fiuu";
import { getOrderStore, type OrderStore } from "@/lib/orders";
import { processGatewayPayload, type ProcessResult } from "./process-gateway-payload";

export interface HandlerDeps {
  config?: FiuuConfig;
  store?: OrderStore;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  /** Runs work after the response is sent. Route handlers pass Next.js `after`. */
  defer?: (task: () => Promise<void>) => void;
  log?: Pick<Console, "info" | "warn" | "error">;
}

/**
 * Reads a FIUU POST body. FIUU posts form fields; the spec notes that notification
 * and callback values are "not URL encoded", so the body is parsed leniently with
 * URLSearchParams (a literal space, as in paydate, is kept as a space).
 */
export async function readFormParams(request: Request): Promise<Array<[string, string]>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("multipart/form-data")) {
    const form = await request.formData();
    const entries: Array<[string, string]> = [];
    for (const [key, value] of form.entries()) {
      if (typeof value === "string") entries.push([key, value]);
    }
    return entries;
  }
  return [...new URLSearchParams(await request.text()).entries()];
}

function text(body: string, status: number): Response {
  return new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
}

function logResult(log: HandlerDeps["log"], route: string, result: ProcessResult, payload?: FiuuPaymentResult) {
  // Never log skey, keys, or buyer details.
  const summary = {
    route,
    kind: result.kind,
    endpoint: "endpoint" in result ? result.endpoint : undefined,
    orderId: "orderId" in result ? result.orderId : undefined,
    tranID: payload?.tranID,
    status: payload?.status,
    outcome: result.kind === "ok" ? result.outcome : undefined,
  };
  if (result.kind === "ok") log?.info("[fiuu]", summary);
  else log?.warn("[fiuu]", summary, result.kind === "malformed" ? { missing: result.missing } : "");
}

function resolveDeps(deps: HandlerDeps) {
  const config = deps.config ?? getFiuuConfig();
  const store = deps.store ?? getOrderStore();
  const log = deps.log ?? console;
  const defer = deps.defer ?? ((task: () => Promise<void>) => void task());
  return { config, store, log, defer };
}

function scheduleIpnAck(
  config: FiuuConfig,
  payload: FiuuPaymentResult,
  deps: HandlerDeps,
  defer: (task: () => Promise<void>) => void,
  log: Pick<Console, "info" | "warn" | "error">,
) {
  if (!config.ipnEnabled) return;
  defer(async () => {
    const ack = await sendIpnAck({ environment: config.environment, received: payload.raw, fetchImpl: deps.fetchImpl });
    if (!ack.ok) {
      // FIUU will resend the notification; processing is idempotent, so that is safe.
      log.warn("[fiuu] IPN acknowledgement failed", { orderId: payload.orderid, ...ack });
    }
  });
}

/**
 * Notification URL and callback URL (server to server).
 *
 * Both routes use this handler and decide what to answer from `nbcb`, so a
 * misconfigured portal (e.g. the same URL for both) still gets the right reply:
 *   nbcb=1 (callback)     -> plain text "CBTOKEN:MPSTATOK"
 *   nbcb=2 (notification) -> 200, plus a backend IPN POST to returnipn.php if enabled
 * Anything we cannot verify or accept gets a 4xx and NO acknowledgement, so FIUU
 * retries and nothing is marked as delivered by mistake.
 */
export async function handleWebhook(request: Request, route: string, deps: HandlerDeps = {}): Promise<Response> {
  const { config, store, log, defer } = resolveDeps(deps);
  const params = await readFormParams(request);
  const { result, payload } = await processGatewayPayload(params, { config, store, now: deps.now });
  logResult(log, route, result, payload);

  switch (result.kind) {
    case "malformed":
      return text("Bad request", 400);
    case "invalid_signature":
    case "wrong_merchant":
      return text("Invalid signature", 400);
    case "unknown_order":
      return text("Unknown order", 400);
    case "rejected":
      return text("Rejected", 400);
    case "ok":
      if (result.endpoint === "callback") return text(FIUU_CALLBACK_ACK, 200);
      scheduleIpnAck(config, payload!, deps, defer, log);
      return text("OK", 200);
  }
}

const SAFE_ORDER_ID = /^[A-Za-z0-9_-]{1,40}$/;

/**
 * Return URL (buyer's browser, POST from FIUU's page).
 *
 * Verifies the skey and records what the browser brought back, then sends the buyer
 * to the order page with a 303 so a refresh does not re-POST. By default this does
 * NOT change the order status; the notification URL does (see FIUU_RETURN_UPDATES_ORDER).
 */
export async function handleReturn(request: Request, deps: HandlerDeps = {}): Promise<Response> {
  const { config, store, log, defer } = resolveDeps(deps);
  const params = await readFormParams(request);
  const { result, payload } = await processGatewayPayload(params, { config, store, now: deps.now });
  logResult(log, "return", result, payload);

  if (result.kind === "malformed" || !SAFE_ORDER_ID.test(result.orderId)) {
    return text("Invalid payment response", 400);
  }

  const target = new URL(`/orders/${encodeURIComponent(result.orderId)}`, config.baseUrl);
  if (result.kind === "invalid_signature" || result.kind === "wrong_merchant") {
    target.searchParams.set("notice", "unverified");
  } else if (result.kind === "rejected") {
    target.searchParams.set("notice", "review");
  } else if (result.kind === "ok") {
    scheduleIpnAck(config, payload!, deps, defer, log);
  }

  return new Response(null, { status: 303, headers: { location: target.toString() } });
}
