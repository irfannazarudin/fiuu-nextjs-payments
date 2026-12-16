import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AutoSubmitForm } from "@/app/components/auto-submit-form";
import { formatMoney } from "@/lib/catalog";
import { getFiuuConfig } from "@/lib/config";
import { buildPaymentRequest, formatAmount } from "@/lib/fiuu";
import { getOrderStore } from "@/lib/orders";

export const metadata: Metadata = { title: "Redirecting to FIUU", robots: { index: false } };

export default async function PayPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const order = await getOrderStore().get(orderId);
  if (!order) notFound();
  if (order.status !== "pending") redirect(`/orders/${order.id}`);

  const config = getFiuuConfig();
  const request = buildPaymentRequest({
    environment: config.environment,
    merchantId: config.merchantId,
    verifyKey: config.verifyKey,
    extendedVcode: config.extendedVcode,
    orderId: order.id,
    amount: formatAmount(order.amountMinor),
    currency: order.currency,
    billName: order.buyer.name,
    billEmail: order.buyer.email,
    billMobile: order.buyer.mobile,
    billDesc: `Order ${order.id} - ${order.description}`,
    country: "MY",
    channel: order.requestedChannel,
    returnUrl: `${config.baseUrl}/api/fiuu/return`,
    callbackUrl: `${config.baseUrl}/api/fiuu/callback`,
    cancelUrl: `${config.baseUrl}/orders/${order.id}?notice=cancelled`,
  });

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
      <h1 className="text-xl font-semibold">Taking you to FIUU</h1>
      <p className="mt-2 text-zinc-600">
        Order <span className="font-mono">{order.id}</span>, {formatMoney(order.amountMinor, order.currency)}
      </p>
      <p className="mt-1 text-sm text-zinc-500">
        {config.environment === "sandbox" ? "Sandbox environment" : "Production environment"}
      </p>
      <div className="mt-6">
        <AutoSubmitForm action={request.action} fields={request.fields} />
      </div>
    </div>
  );
}
