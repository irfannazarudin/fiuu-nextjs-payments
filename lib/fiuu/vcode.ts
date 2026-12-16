import { md5Hex } from "./hash";

export interface VcodeInput {
  /** Amount exactly as it will be sent in the `amount` field, e.g. "27.60". */
  amount: string;
  merchantId: string;
  orderId: string;
  verifyKey: string;
  /**
   * Only set this when "Use extended format for Verify Payment" is enabled in the
   * merchant portal (Transactions -> Settings). The spec says it is compulsory for
   * multi-currency channels and recommended for digital goods / instant delivery.
   * The hash must match the portal setting or the payment page shows an error.
   */
  currency?: string;
}

/**
 * Payment request hash.
 *
 * Source: spec "vcode (in payment request)":
 *   vcode = md5( {amount}{merchantID}{orderID}{verify_key} )
 *   vcode = md5( {amount}{merchantID}{orderID}{verify_key}{currency} )   (extended)
 *
 * The amount string is hashed as-is, so format it once (see formatAmount) and send
 * that same string as the `amount` parameter.
 */
export function computeVcode(input: VcodeInput): string {
  const base = `${input.amount}${input.merchantId}${input.orderId}${input.verifyKey}`;
  return md5Hex(input.currency === undefined ? base : `${base}${input.currency}`);
}
