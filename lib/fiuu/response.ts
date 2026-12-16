import { FIUU_NBCB, FIUU_STATUS } from "./constants";
import type { SkeyFields } from "./skey";

/** Which of the three FIUU endpoints a payload belongs to. */
export type FiuuEndpoint = "return" | "notification" | "callback";

/**
 * Payment result as POSTed by FIUU to the return, notification and callback URLs.
 * Source: spec "Response Parameters", "Notification Parameters", "Callback Parameters".
 */
export interface FiuuPaymentResult extends SkeyFields {
  skey: string;
  channel?: string;
  error_code?: string;
  error_desc?: string;
  /** JSON string, only if enabled for your account. */
  extraP?: string;
  /** "1" = callback, "2" = notification, absent = browser return. */
  nbcb?: string;
  /** Every received field in arrival order. Needed for the backend IPN echo. */
  raw: Array<[string, string]>;
}

export type ParseResult =
  | { ok: true; result: FiuuPaymentResult }
  | { ok: false; missing: string[] };

const REQUIRED = ["tranID", "orderid", "status", "domain", "amount", "currency", "paydate", "skey"] as const;

/**
 * Normalises a FIUU POST body into a typed result.
 *
 * `appcode` is allowed to be missing or empty because the spec says "Certain channels
 * return empty value". Everything else that goes into the skey is required.
 */
export function parseGatewayParams(params: Iterable<[string, string]>): ParseResult {
  const raw: Array<[string, string]> = [];
  const map = new Map<string, string>();
  for (const [key, value] of params) {
    raw.push([key, value]);
    map.set(key, value);
  }

  const missing = REQUIRED.filter((key) => !map.get(key));
  if (missing.length > 0) return { ok: false, missing };

  const get = (key: string) => map.get(key) ?? "";
  const optional = (key: string) => (map.has(key) ? get(key) : undefined);

  return {
    ok: true,
    result: {
      tranID: get("tranID"),
      orderid: get("orderid"),
      status: get("status"),
      domain: get("domain"),
      amount: get("amount"),
      currency: get("currency"),
      paydate: get("paydate"),
      appcode: get("appcode"),
      skey: get("skey"),
      channel: optional("channel"),
      error_code: optional("error_code"),
      error_desc: optional("error_desc"),
      extraP: optional("extraP"),
      nbcb: optional("nbcb"),
      raw,
    },
  };
}

/** Identifies the endpoint from `nbcb`, regardless of which URL received it. */
export function endpointOf(nbcb: string | undefined): FiuuEndpoint {
  if (nbcb === FIUU_NBCB.CALLBACK) return "callback";
  if (nbcb === FIUU_NBCB.NOTIFICATION) return "notification";
  return "return";
}

export type PaymentOutcome = "success" | "failed" | "pending" | "unknown";

export function outcomeOf(status: string): PaymentOutcome {
  switch (status) {
    case FIUU_STATUS.SUCCESS:
      return "success";
    case FIUU_STATUS.FAILED:
      return "failed";
    case FIUU_STATUS.PENDING:
      return "pending";
    default:
      return "unknown";
  }
}
