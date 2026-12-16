import { FIUU_HOSTS, FIUU_IPN_PATH, type FiuuEnvironment } from "./constants";

/**
 * Backend IPN (Instant Payment Notification) acknowledgement.
 *
 * Source: spec "Return URL with IPN" and "Notification URL with IPN": when IPN is
 * enabled in the merchant portal, the merchant "echo back all the POST variables with
 * one additional variable, i.e. treq with value 1" to
 *   https://pay.fiuu.com/RMS/API/chkstat/returnipn.php
 * Without an acknowledgement FIUU keeps resending the status.
 *
 * The callback URL is different: it is acknowledged by responding with the plain
 * text FIUU_CALLBACK_ACK ("CBTOKEN:MPSTATOK"), not by calling this endpoint.
 *
 * Sandbox host: not spelled out for this path in the spec. It follows the documented
 * host substitution (pay.fiuu.com -> sandbox-payment.fiuu.com), which is also what
 * FIUU's official WooCommerce plugin does.
 */
export function ipnAckUrl(environment: FiuuEnvironment): string {
  return `${FIUU_HOSTS[environment].payment}${FIUU_IPN_PATH}`;
}

/**
 * Builds the IPN body: every received field in the original order, plus treq=1.
 *
 * The PHP samples join `key=value` pairs without URL-encoding. Here the body is
 * properly form-encoded, which a standard form parser decodes to the same values.
 */
export function buildIpnAckBody(received: Iterable<[string, string]>): URLSearchParams {
  const body = new URLSearchParams();
  for (const [key, value] of received) {
    if (key !== "treq") body.append(key, value);
  }
  body.set("treq", "1");
  return body;
}

export interface SendIpnAckOptions {
  environment: FiuuEnvironment;
  received: Iterable<[string, string]>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface IpnAckResult {
  ok: boolean;
  httpStatus?: number;
  error?: string;
}

/** POSTs the IPN acknowledgement. Never throws; check `ok`. */
export async function sendIpnAck(options: SendIpnAckOptions): Promise<IpnAckResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(ipnAckUrl(options.environment), {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: buildIpnAckBody(options.received).toString(),
      signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
    });
    return { ok: response.ok, httpStatus: response.status };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
