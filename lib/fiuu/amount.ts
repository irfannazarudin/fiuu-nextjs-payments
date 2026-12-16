/**
 * Amount helpers. Keep money as integer minor units (sen) in your own system and only
 * format to FIUU's "2 decimal points" string at the edge. The exact same string must
 * be used for the `amount` field and for the vcode.
 */

/** 1250 -> "12.50" */
export function formatAmount(minorUnits: number): string {
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) {
    throw new RangeError(`Amount must be a non-negative integer of minor units, got ${minorUnits}`);
  }
  const major = Math.floor(minorUnits / 100);
  const minor = minorUnits % 100;
  return `${major}.${minor.toString().padStart(2, "0")}`;
}

const AMOUNT = /^(\d{1,12})(?:\.(\d{1,2}))?$/;

/**
 * "12.50" -> 1250, "12.5" -> 1250, "12" -> 1200.
 * Returns null for anything else (commas, signs, more than 2 decimals, blanks).
 */
export function parseAmountToMinor(amount: string): number | null {
  const match = AMOUNT.exec(amount.trim());
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number((match[2] ?? "0").padEnd(2, "0"));
  const value = major * 100 + minor;
  return Number.isSafeInteger(value) ? value : null;
}
