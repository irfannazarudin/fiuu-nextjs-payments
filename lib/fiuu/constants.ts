/**
 * Constants taken from the official FIUU "API Spec for Merchant" (v13.97, Sep 2026)
 * and https://docs.fiuu.dev. See README "References" for exact sources.
 */

/**
 * Hosts per environment.
 *
 * Source: spec section "SIMULATION (Sandbox Account)": replace
 *   pay.fiuu.com    -> sandbox-payment.fiuu.com
 *   api.fiuu.com    -> sandbox-api.fiuu.com
 *   portal.fiuu.com -> sandbox-portal.fiuu.com
 */
export const FIUU_HOSTS = {
  production: {
    payment: "https://pay.fiuu.com",
    api: "https://api.fiuu.com",
    portal: "https://portal.fiuu.com",
  },
  sandbox: {
    payment: "https://sandbox-payment.fiuu.com",
    api: "https://sandbox-api.fiuu.com",
    portal: "https://sandbox-portal.fiuu.com",
  },
} as const;

export type FiuuEnvironment = keyof typeof FIUU_HOSTS;

export function isFiuuEnvironment(value: unknown): value is FiuuEnvironment {
  return value === "production" || value === "sandbox";
}

/**
 * Payment status codes returned in the `status` field of the return URL,
 * notification URL and callback URL.
 *
 * Source: spec "Response Parameters":
 *   00 = Authorized / Captured / Settled (successful payment)
 *   11 = failed
 *   22 = pending (or Authorized for FPX-B2B / FPX-M2E)
 */
export const FIUU_STATUS = {
  SUCCESS: "00",
  FAILED: "11",
  PENDING: "22",
} as const;

export type FiuuStatusCode = (typeof FIUU_STATUS)[keyof typeof FIUU_STATUS];

/**
 * Values for the `channel` request parameter (Malaysia, default currency MYR).
 *
 * Source: spec "Channel Lists" -> "Malaysia" (column "channel parameter"), also
 * https://docs.fiuu.dev/reference/channel-lists
 *
 * NOTE: the `channel` value FIUU sends BACK in the return / notification / callback
 * payload is a different list and is not always the same string. For example a card
 * payment requested with `credit` comes back as `Credit` on the return URL and
 * `credit` on the notification URL, and an FPX payment can come back as the specific
 * bank (e.g. `FPX_MB2U` or `maybank2u`). Do not compare the response `channel` to the
 * requested one to decide whether a payment is valid.
 */
export const FIUU_CHANNELS = {
  /** Touch 'n Go eWallet. Filename TNG-EWALLET.php, channel TNG-EWALLET, amount > 1.00 */
  TNG_EWALLET: "TNG-EWALLET",
  /** FPX B2C, all supported banks (buyer picks bank). Filename fpx.php, amount > 1.00 */
  FPX: "fpx",
  /** Visa / Mastercard credit, debit and prepaid cards. Filename index.php, amount > 1.00 */
  CARD: "credit",
  /** DuitNow QR. Filename RPP_DuitNowQR.php */
  DUITNOW_QR: "RPP_DuitNowQR",
  /** GrabPay (Malaysia). Filename GrabPay.php */
  GRABPAY: "GrabPay",
  /** ShopeePay (Malaysia). Filename ShopeePay.php */
  SHOPEEPAY: "ShopeePay",
  /** Boost. Filename BOOST.php */
  BOOST: "BOOST",
} as const;

/**
 * `nbcb` is only present on server-to-server requests.
 *
 * Source: spec "Notification Parameters" (nbcb always 2) and "Callback Parameters"
 * (nbcb always 1). The browser return URL has no `nbcb`.
 */
export const FIUU_NBCB = {
  CALLBACK: "1",
  NOTIFICATION: "2",
} as const;

/**
 * Plain-text body the merchant must echo from the callback URL to acknowledge it
 * when Callback URL IPN is enabled. No quotes, no HTML.
 *
 * Source: spec "Callback URL with IPN".
 */
export const FIUU_CALLBACK_ACK = "CBTOKEN:MPSTATOK";

/** Path of the backend IPN acknowledgement endpoint on the payment host. */
export const FIUU_IPN_PATH = "/RMS/API/chkstat/returnipn.php";
