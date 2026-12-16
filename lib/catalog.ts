// Imports constants directly (not "@/lib/fiuu") so client components can use this
// file without pulling node:crypto into the browser bundle.
import { FIUU_CHANNELS } from "@/lib/fiuu/constants";

export const CURRENCY = "MYR";

export interface Product {
  id: string;
  name: string;
  description: string;
  /** Integer minor units (sen). The server always prices from here, never from the client. */
  amountMinor: number;
}

// FIUU lists the minimum for TNG eWallet, FPX B2C and cards as "> 1.00", so every
// product here is comfortably above RM 1.00.
export const PRODUCTS: readonly Product[] = [
  { id: "sticker-pack", name: "Sticker pack", description: "Five vinyl stickers", amountMinor: 300 },
  { id: "ebook", name: "Payments 101 ebook", description: "PDF and EPUB", amountMinor: 1590 },
  { id: "workshop", name: "Workshop seat", description: "Two-hour online session", amountMinor: 5000 },
];

export interface ChannelOption {
  /** Empty string means "let the buyer choose on FIUU's hosted page". */
  value: string;
  label: string;
  hint: string;
}

export const CHANNEL_OPTIONS: readonly ChannelOption[] = [
  { value: FIUU_CHANNELS.TNG_EWALLET, label: "Touch 'n Go eWallet", hint: "Pay in the TNG eWallet app" },
  { value: FIUU_CHANNELS.FPX, label: "FPX online banking", hint: "Pick your bank on the next page" },
  { value: FIUU_CHANNELS.CARD, label: "Credit or debit card", hint: "Visa or Mastercard" },
  { value: "", label: "Choose on FIUU", hint: "Show every channel enabled for the merchant" },
];

export function findProduct(id: string): Product | undefined {
  return PRODUCTS.find((p) => p.id === id);
}

export function channelLabel(value: string | undefined): string {
  return CHANNEL_OPTIONS.find((c) => c.value === (value ?? ""))?.label ?? value ?? "Not specified";
}

export function formatMoney(amountMinor: number, currency = CURRENCY): string {
  return `${currency === "MYR" ? "RM" : currency} ${(amountMinor / 100).toFixed(2)}`;
}
