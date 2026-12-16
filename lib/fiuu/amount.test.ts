import { describe, expect, it } from "vitest";
import { formatAmount, parseAmountToMinor } from "./amount";
import { safeEqualHex } from "./hash";

describe("formatAmount", () => {
  it.each([
    [0, "0.00"],
    [5, "0.05"],
    [110, "1.10"],
    [1590, "15.90"],
    [100000, "1000.00"],
  ])("%i -> %s", (minor, expected) => {
    expect(formatAmount(minor)).toBe(expected);
  });

  it("rejects fractions and negatives", () => {
    expect(() => formatAmount(1.5)).toThrow();
    expect(() => formatAmount(-1)).toThrow();
  });
});

describe("parseAmountToMinor", () => {
  it.each([
    ["1.10", 110],
    ["1.1", 110],
    ["15", 1500],
    ["1000.00", 100000],
  ])("%s -> %i", (amount, expected) => {
    expect(parseAmountToMinor(amount)).toBe(expected);
  });

  it.each(["", "1,000.00", "-1.00", "1.234", "abc", "1."])("rejects %j", (amount) => {
    expect(parseAmountToMinor(amount)).toBeNull();
  });
});

describe("safeEqualHex", () => {
  it("compares case-insensitively", () => {
    expect(safeEqualHex("5bf33e6500a53830d4f80087b67e13de", "5BF33E6500A53830D4F80087B67E13DE")).toBe(true);
  });

  it("returns false for different or malformed values", () => {
    expect(safeEqualHex("5bf33e6500a53830d4f80087b67e13de", "5bf33e6500a53830d4f80087b67e13df")).toBe(false);
    expect(safeEqualHex("5bf33e6500a53830d4f80087b67e13de", "")).toBe(false);
    expect(safeEqualHex("5bf33e6500a53830d4f80087b67e13de", "zz")).toBe(false);
  });
});
