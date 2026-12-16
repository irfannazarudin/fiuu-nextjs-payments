import { md5Hex, safeEqualHex } from "./hash";

/**
 * Fields used in the payment response skey. Values must be the raw strings FIUU sent
 * (do not reformat the amount or the date before hashing).
 */
export interface SkeyFields {
  tranID: string;
  orderid: string;
  status: string;
  /** Merchant ID, sent by FIUU as `domain`. */
  domain: string;
  amount: string;
  currency: string;
  /** "YYYY-MM-DD HH:mm:ss" */
  paydate: string;
  /** Bank approval code. Can be empty for some channels. */
  appcode: string;
}

/**
 * First hash.
 *
 * Source: spec "skey (in payment response)":
 *   pre_skey = md5( {txnID}{orderID}{status}{merchantID}{amount}{currency} )
 */
export function computePreSkey(f: SkeyFields): string {
  return md5Hex(`${f.tranID}${f.orderid}${f.status}${f.domain}${f.amount}${f.currency}`);
}

/**
 * Final hash.
 *
 * Source: spec "skey (in payment response)":
 *   skey = md5( {paydate}{merchantID}{pre_skey}{appcode}{secret_key} )
 *
 * Uses the SECRET key, not the verify key. (Other merchant APIs also have a field
 * called "skey" with different formulas; this one is only for payment responses.)
 */
export function computeSkey(f: SkeyFields, secretKey: string): string {
  return md5Hex(`${f.paydate}${f.domain}${computePreSkey(f)}${f.appcode}${secretKey}`);
}

/** Recomputes the skey and compares it to the received one in constant time. */
export function verifySkey(f: SkeyFields & { skey: string }, secretKey: string): boolean {
  if (!secretKey) return false;
  return safeEqualHex(computeSkey(f, secretKey), f.skey);
}
