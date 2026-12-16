import { CheckoutForm } from "@/app/components/checkout-form";

export default function CheckoutPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Checkout</h1>
        <p className="mt-2 text-zinc-600">
          Pick a product and a payment method. You will be sent to FIUU&apos;s hosted payment page to pay, then
          brought back here to see the order status.
        </p>
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <CheckoutForm />
      </div>
    </div>
  );
}
