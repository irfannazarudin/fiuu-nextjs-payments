import { createHash, timingSafeEqual } from "node:crypto";

/** Lower-case hex MD5 of a UTF-8 string (same output as PHP's md5()). */
export function md5Hex(input: string): string {
  return createHash("md5").update(input, "utf8").digest("hex");
}

const MD5_HEX = /^[0-9a-f]{32}$/;

/**
 * Constant-time comparison of two MD5 hex digests.
 *
 * Both values are lower-cased first. Anything that is not a 32-character hex string
 * is rejected before comparing, so timingSafeEqual always sees equal-length buffers.
 * That early return only reveals that the input was malformed, not anything about
 * the expected hash.
 */
export function safeEqualHex(expected: string, received: string): boolean {
  const a = expected.toLowerCase();
  const b = received.trim().toLowerCase();
  if (!MD5_HEX.test(a) || !MD5_HEX.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}
