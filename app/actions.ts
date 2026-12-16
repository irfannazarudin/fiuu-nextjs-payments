"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { CHANNEL_OPTIONS, CURRENCY, findProduct } from "@/lib/catalog";
import { ConfigError, getFiuuConfig } from "@/lib/config";
import { getOrderStore, type Order } from "@/lib/orders";

type Field = "productId" | "channel" | "name" | "email" | "mobile";

export interface CheckoutState {
  error?: string;
  fieldErrors?: Partial<Record<Field, string>>;
  values?: Partial<Record<Field, string>>;
}

function newOrderId(): string {
  // Short, unique, and only [A-Z0-9], which keeps it safe for FIUU's 40-char `orderid`
  // and for the skey string (no characters that form encoding could change).
  return `FN${Date.now().toString(36)}${randomBytes(3).toString("hex")}`.toUpperCase();
}

export async function createCheckout(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const read = (key: Field) => String(formData.get(key) ?? "").trim();
  const values = {
    productId: read("productId"),
    channel: read("channel"),
    name: read("name"),
    email: read("email"),
    mobile: read("mobile"),
  };

  const fieldErrors: CheckoutState["fieldErrors"] = {};
  const product = findProduct(values.productId);
  if (!product) fieldErrors.productId = "Choose a product.";
  if (!CHANNEL_OPTIONS.some((c) => c.value === values.channel)) fieldErrors.channel = "Choose a payment method.";
  if (values.name.length < 2 || values.name.length > 128) fieldErrors.name = "Enter your full name.";
  if (values.email.length > 128 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
    fieldErrors.email = "Enter a valid email address.";
  }
  if (!/^\+?[0-9][0-9 -]{6,30}$/.test(values.mobile)) fieldErrors.mobile = "Enter a valid mobile number.";

  if (!product || Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  try {
    // Fail early with a readable message if the server has no FIUU credentials.
    getFiuuConfig();
  } catch (error) {
    if (error instanceof ConfigError) return { error: error.message, values };
    throw error;
  }

  const now = new Date().toISOString();
  const order: Order = {
    id: newOrderId(),
    createdAt: now,
    updatedAt: now,
    productId: product.id,
    description: product.name,
    // Price comes from the server-side catalog, never from the form.
    amountMinor: product.amountMinor,
    currency: CURRENCY,
    requestedChannel: values.channel || undefined,
    buyer: { name: values.name, email: values.email, mobile: values.mobile },
    status: "pending",
    events: [],
  };
  await getOrderStore().create(order);

  redirect(`/pay/${order.id}`);
}
