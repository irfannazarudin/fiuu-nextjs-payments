// Environment is read lazily, on every call, never at import time. That keeps
// `next build` working without credentials and lets tests pass their own values.
import { isFiuuEnvironment, type FiuuEnvironment } from "@/lib/fiuu/constants";

/** Plain key-value view of the environment (process.env by default). */
type Env = Record<string, string | undefined>;

export interface FiuuConfig {
  merchantId: string;
  verifyKey: string;
  secretKey: string;
  environment: FiuuEnvironment;
  /** Public base URL of this app, no trailing slash. Used for return/callback/cancel URLs. */
  baseUrl: string;
  /** Must match "Use extended format for Verify Payment" in the merchant portal. */
  extendedVcode: boolean;
  /** Must match "Enable Instant Payment Notification (IPN)" in the merchant portal. */
  ipnEnabled: boolean;
  /**
   * When false (default), a verified return URL result is shown to the buyer but does
   * not change the order status; only the notification and callback URLs do.
   */
  returnUpdatesOrder: boolean;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

function flag(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

export function getFiuuConfig(env: Env = process.env): FiuuConfig {
  const missing = ["FIUU_MERCHANT_ID", "FIUU_VERIFY_KEY", "FIUU_SECRET_KEY", "APP_BASE_URL"].filter(
    (name) => !env[name]?.trim(),
  );
  if (missing.length > 0) {
    throw new ConfigError(`Missing environment variables: ${missing.join(", ")}. Copy .env.example to .env.local.`);
  }

  const environment = (env.FIUU_ENVIRONMENT ?? "sandbox").trim();
  if (!isFiuuEnvironment(environment)) {
    throw new ConfigError(`FIUU_ENVIRONMENT must be "sandbox" or "production", got "${environment}".`);
  }

  const baseUrl = env.APP_BASE_URL!.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new ConfigError(`APP_BASE_URL is not a valid URL: "${baseUrl}".`);
  }
  if (environment === "production" && parsed.protocol !== "https:") {
    throw new ConfigError("APP_BASE_URL must use https in production. FIUU requires https endpoints.");
  }

  return {
    merchantId: env.FIUU_MERCHANT_ID!.trim(),
    verifyKey: env.FIUU_VERIFY_KEY!.trim(),
    secretKey: env.FIUU_SECRET_KEY!.trim(),
    environment,
    baseUrl,
    extendedVcode: flag(env.FIUU_EXTENDED_VCODE, false),
    ipnEnabled: flag(env.FIUU_IPN_ENABLED, false),
    returnUpdatesOrder: flag(env.FIUU_RETURN_UPDATES_ORDER, false),
  };
}

export interface StoreConfig {
  kind: "file" | "memory";
  filePath: string;
}

export function getStoreConfig(env: Env = process.env): StoreConfig {
  const kind = (env.ORDER_STORE ?? "file").trim();
  if (kind !== "file" && kind !== "memory") {
    throw new ConfigError(`ORDER_STORE must be "file" or "memory", got "${kind}".`);
  }
  return { kind, filePath: env.ORDER_STORE_FILE?.trim() || ".data/orders.json" };
}
