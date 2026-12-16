import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/app/components/auto-refresh";
import { StatusBadge } from "@/app/components/status-badge";
import { channelLabel, formatMoney } from "@/lib/catalog";
import { getOrderStore, type Order } from "@/lib/orders";

export const metadata: Metadata = { title: "Order status", robots: { index: false } };

const notices: Record<string, { tone: "info" | "warn"; text: string }> = {
  cancelled: { tone: "info", text: "You left the payment page before paying. No payment was made." },
  unverified: {
    tone: "warn",
    text: "The payment response could not be verified, so it was ignored. The status below comes only from verified FIUU messages.",
  },
  review: {
    tone: "warn",
    text: "FIUU reported a different amount or currency than this order. The order was flagged for review.",
  },
};

function headline(order: Order): { title: string; body: string } {
  if (order.status === "paid") return { title: "Payment received", body: "FIUU confirmed the payment. Thank you." };
  if (order.status === "failed") {
    return { title: "Payment failed", body: "FIUU reported that the payment did not go through." };
  }
  if (order.gatewayStatus === "22") {
    return { title: "Payment pending", body: "FIUU reported the payment as pending. It can take a while to settle." };
  }
  if (order.returnStatus === "00") {
    return {
      title: "Confirming your payment",
      body: "Your browser came back with a successful result. Waiting for FIUU's server-to-server notification to confirm it.",
    };
  }
  if (order.returnStatus === "11") {
    return {
      title: "Payment not completed",
      body: "Your browser came back with a failed result. Waiting for FIUU's notification to confirm.",
    };
  }
  return { title: "Waiting for payment", body: "No verified result from FIUU yet." };
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const [{ orderId }, query] = await Promise.all([params, searchParams]);
  const order = await getOrderStore().get(orderId);
  if (!order) notFound();

  const notice = typeof query.notice === "string" ? notices[query.notice] : undefined;
  const { title, body } = headline(order);

  return (
    <div className="space-y-6">
      {notice ? (
        <div
          role="status"
          className={
            notice.tone === "warn"
              ? "rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
              : "rounded-lg border border-zinc-200 bg-white p-3 text-sm text-zinc-700"
          }
        >
          {notice.text}
        </div>
      ) : null}

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold">{title}</h1>
            <p className="mt-1 text-zinc-600">{body}</p>
          </div>
          <StatusBadge status={order.status} />
        </div>

        {order.status === "pending" ? (
          <div className="mt-4">
            <AutoRefresh />
          </div>
        ) : null}

        <dl className="mt-6 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-zinc-100 pt-6 text-sm sm:grid-cols-2">
          <Detail label="Order ID" value={<span className="font-mono">{order.id}</span>} />
          <Detail label="Amount" value={formatMoney(order.amountMinor, order.currency)} />
          <Detail label="Item" value={order.description} />
          <Detail label="Requested method" value={channelLabel(order.requestedChannel)} />
          <Detail label="FIUU transaction ID" value={order.tranID ? <span className="font-mono">{order.tranID}</span> : "-"} />
          <Detail label="FIUU status code" value={order.gatewayStatus ?? "-"} />
          {order.paidChannel ? <Detail label="Paid with (FIUU channel)" value={order.paidChannel} /> : null}
          {order.paidAt ? <Detail label="Confirmed at" value={new Date(order.paidAt).toLocaleString("en-MY")} /> : null}
        </dl>

        {order.needsReview ? (
          <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Needs review: {order.needsReview}
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-zinc-900">Messages from FIUU</h2>
        {order.events.length === 0 ? (
          <p className="mt-2 text-sm text-zinc-500">None yet.</p>
        ) : (
          <ol className="mt-3 space-y-3 text-sm">
            {order.events.map((event, index) => (
              <li key={index} className="rounded-lg border border-zinc-100 p-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium capitalize">{event.source}</span>
                  <span className="font-mono text-zinc-600">status {event.status}</span>
                  <span className="text-zinc-500">{new Date(event.at).toLocaleString("en-MY")}</span>
                  <span className={event.applied ? "text-emerald-700" : "text-zinc-500"}>
                    {event.applied ? "applied" : "not applied"}
                  </span>
                </div>
                {event.note ? <p className="mt-1 text-zinc-500">{event.note}</p> : null}
                {event.errorDesc ? <p className="mt-1 text-zinc-500">FIUU: {event.errorDesc}</p> : null}
              </li>
            ))}
          </ol>
        )}
      </section>

      <Link
        href="/"
        className="inline-block rounded-lg border border-zinc-300 bg-white px-4 py-2 font-medium hover:bg-zinc-50"
      >
        New checkout
      </Link>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-zinc-500">{label}</dt>
      <dd className="mt-0.5 text-zinc-900">{value}</dd>
    </div>
  );
}
