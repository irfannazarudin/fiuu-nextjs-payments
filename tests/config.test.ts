import { describe, expect, it } from "vitest";
import { ConfigError, getFiuuConfig, getStoreConfig } from "@/lib/config";

const base: Record<string, string> = {
  FIUU_MERCHANT_ID: "SB_examplemerchant",
  FIUU_VERIFY_KEY: "verify",
  FIUU_SECRET_KEY: "secret",
  APP_BASE_URL: "http://localhost:3000/",
};

describe("getFiuuConfig", () => {
  it("defaults to sandbox with every optional feature off", () => {
    expect(getFiuuConfig(base)).toEqual({
      merchantId: "SB_examplemerchant",
      verifyKey: "verify",
      secretKey: "secret",
      environment: "sandbox",
      baseUrl: "http://localhost:3000",
      extendedVcode: false,
      ipnEnabled: false,
      returnUpdatesOrder: false,
    });
  });

  it("lists every missing variable", () => {
    expect(() => getFiuuConfig({})).toThrow(
      "Missing environment variables: FIUU_MERCHANT_ID, FIUU_VERIFY_KEY, FIUU_SECRET_KEY, APP_BASE_URL",
    );
  });

  it("rejects an unknown environment", () => {
    expect(() => getFiuuConfig({ ...base, FIUU_ENVIRONMENT: "live" })).toThrow(ConfigError);
  });

  it("requires https in production", () => {
    expect(() => getFiuuConfig({ ...base, FIUU_ENVIRONMENT: "production" })).toThrow(/https/);
    expect(
      getFiuuConfig({ ...base, FIUU_ENVIRONMENT: "production", APP_BASE_URL: "https://shop.example.com" }).environment,
    ).toBe("production");
  });

  it("parses boolean flags", () => {
    const config = getFiuuConfig({
      ...base,
      FIUU_EXTENDED_VCODE: "true",
      FIUU_IPN_ENABLED: "1",
      FIUU_RETURN_UPDATES_ORDER: "no",
    });
    expect(config).toMatchObject({ extendedVcode: true, ipnEnabled: true, returnUpdatesOrder: false });
  });
});

describe("getStoreConfig", () => {
  it("defaults to the file store", () => {
    expect(getStoreConfig({})).toEqual({ kind: "file", filePath: ".data/orders.json" });
  });

  it("rejects unknown store kinds", () => {
    expect(() => getStoreConfig({ ORDER_STORE: "redis" })).toThrow(ConfigError);
  });
});
