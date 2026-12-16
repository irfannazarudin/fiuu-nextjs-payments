import { FIUU_HOSTS, type FiuuEnvironment } from "./constants";
import { computeVcode } from "./vcode";

/**
 * Hosted payment page URL.
 *
 * Source: spec "Initiating Payment":
 *   Production: https://pay.fiuu.com/RMS/pay/{MerchantID}/{Payment_Method}
 *   Sandbox:    https://sandbox-payment.fiuu.com/RMS/pay/{MerchantID}/{Payment_Method}
 * "For merchants who use the POST method please include the '/' after {MerchantID}".
 *
 * {Payment_Method} (a channel filename such as TNG-EWALLET.php) is optional. This
 * module sends the `channel` parameter instead, which the spec documents as the
 * alternative way to choose the channel.
 */
export function hostedPaymentPageUrl(environment: FiuuEnvironment, merchantId: string): string {
  if (!merchantId) throw new Error("merchantId is required");
  return `${FIUU_HOSTS[environment].payment}/RMS/pay/${encodeURIComponent(merchantId)}/`;
}

export interface PaymentRequestInput {
  environment: FiuuEnvironment;
  merchantId: string;
  verifyKey: string;
  /** Must match "Use extended format for Verify Payment" in the merchant portal. */
  extendedVcode: boolean;

  /** Up to 40 characters. This example restricts it to [A-Za-z0-9_-]. */
  orderId: string;
  /** Already formatted with 2 decimals, e.g. "12.50" (see formatAmount). */
  amount: string;
  /** ISO-4217, e.g. "MYR". */
  currency: string;

  billName: string;
  billEmail: string;
  billMobile: string;
  /** Avoid special characters: the spec warns the request can be blocked by a WAF. */
  billDesc: string;
  /** ISO-3166 alpha-2, e.g. "MY". */
  country?: string;

  /** Channel parameter, e.g. FIUU_CHANNELS.TNG_EWALLET. Omit to let the buyer choose. */
  channel?: string;

  /**
   * Per-request endpoint overrides. The spec marks `returnurl` as "for selected
   * merchants only" and `callbackurl` as used for both callback and notification URL.
   * The URLs configured in the merchant portal are what FIUU normally uses, and the
   * domains must be registered with FIUU if they differ from your website domain.
   */
  returnUrl?: string;
  callbackUrl?: string;
  cancelUrl?: string;

  /** Any other documented optional parameter (langcode, metadata, ...). */
  extra?: Record<string, string>;
}

export interface PaymentRequest {
  method: "POST";
  /** Form action: the hosted payment page URL. */
  action: string;
  /** Hidden form fields, including `vcode`. */
  fields: Record<string, string>;
}

const ORDER_ID = /^[A-Za-z0-9_-]{1,40}$/;
const AMOUNT_2DP = /^\d+\.\d{2}$/;

/**
 * Builds a signed hosted-payment-page request. Render `fields` as hidden inputs in a
 * form that POSTs to `action` (or use toPaymentUrl for a GET link).
 *
 * Mandatory parameters per spec "Payment Page Integration -> Request Parameters":
 * amount, orderid, bill_name, bill_email, bill_mobile, bill_desc, currency, and vcode
 * (vcode is mandatory when "Enable Verify Payment" is on, which you should always use).
 */
export function buildPaymentRequest(input: PaymentRequestInput): PaymentRequest {
  if (!ORDER_ID.test(input.orderId)) {
    throw new Error("orderId must be 1-40 characters of A-Z, a-z, 0-9, '_' or '-'");
  }
  if (!AMOUNT_2DP.test(input.amount)) {
    throw new Error(`amount must be a string with exactly 2 decimals, got "${input.amount}"`);
  }
  if (!/^[A-Z]{3}$/.test(input.currency)) {
    throw new Error(`currency must be an ISO-4217 code, got "${input.currency}"`);
  }
  if (!input.verifyKey) throw new Error("verifyKey is required");

  const vcode = computeVcode({
    amount: input.amount,
    merchantId: input.merchantId,
    orderId: input.orderId,
    verifyKey: input.verifyKey,
    currency: input.extendedVcode ? input.currency : undefined,
  });

  const fields: Record<string, string> = {
    ...input.extra,
    amount: input.amount,
    orderid: input.orderId,
    bill_name: input.billName,
    bill_email: input.billEmail,
    bill_mobile: input.billMobile,
    bill_desc: input.billDesc,
    currency: input.currency,
  };
  if (input.country) fields.country = input.country;
  if (input.channel) fields.channel = input.channel;
  if (input.returnUrl) fields.returnurl = input.returnUrl;
  if (input.callbackUrl) fields.callbackurl = input.callbackUrl;
  if (input.cancelUrl) fields.cancelurl = input.cancelUrl;
  fields.vcode = vcode;

  return {
    method: "POST",
    action: hostedPaymentPageUrl(input.environment, input.merchantId),
    fields,
  };
}

/**
 * GET variant of the same request. Works (the spec shows GET examples), but it puts
 * the buyer's name, email and phone in the URL, where they end up in browser history
 * and logs. Prefer the POST form.
 */
export function toPaymentUrl(request: PaymentRequest): string {
  return `${request.action}?${new URLSearchParams(request.fields).toString()}`;
}
