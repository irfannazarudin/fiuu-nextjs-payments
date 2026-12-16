"use client";

import { useActionState } from "react";
import { createCheckout, type CheckoutState } from "@/app/actions";
import { CHANNEL_OPTIONS, PRODUCTS, formatMoney } from "@/lib/catalog";

const initialState: CheckoutState = {};

const card =
  "flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 bg-white p-4 transition " +
  "hover:border-zinc-300 has-checked:border-emerald-600 has-checked:ring-1 has-checked:ring-emerald-600";

function FieldError({ message }: { message?: string }) {
  return message ? <p className="mt-1 text-sm text-red-600">{message}</p> : null;
}

export function CheckoutForm() {
  const [state, formAction, pending] = useActionState(createCheckout, initialState);
  const values = state.values ?? {};
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-8">
      <fieldset>
        <legend className="text-sm font-semibold text-zinc-900">1. Product</legend>
        <div className="mt-3 grid gap-3">
          {PRODUCTS.map((product, index) => (
            <label key={product.id} className={card}>
              <input
                type="radio"
                name="productId"
                value={product.id}
                defaultChecked={values.productId ? values.productId === product.id : index === 0}
                className="mt-1 accent-emerald-600"
              />
              <span className="flex-1">
                <span className="block font-medium text-zinc-900">{product.name}</span>
                <span className="block text-sm text-zinc-500">{product.description}</span>
              </span>
              <span className="font-semibold tabular-nums text-zinc-900">{formatMoney(product.amountMinor)}</span>
            </label>
          ))}
        </div>
        <FieldError message={errors.productId} />
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold text-zinc-900">2. Payment method</legend>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {CHANNEL_OPTIONS.map((channel, index) => (
            <label key={channel.label} className={card}>
              <input
                type="radio"
                name="channel"
                value={channel.value}
                defaultChecked={values.channel !== undefined ? values.channel === channel.value : index === 0}
                className="mt-1 accent-emerald-600"
              />
              <span>
                <span className="block font-medium text-zinc-900">{channel.label}</span>
                <span className="block text-sm text-zinc-500">{channel.hint}</span>
              </span>
            </label>
          ))}
        </div>
        <FieldError message={errors.channel} />
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-sm font-semibold text-zinc-900">3. Your details</legend>
        <p className="text-sm text-zinc-500">
          FIUU requires a name, email and mobile number for every payment.
        </p>
        {(
          [
            { name: "name", label: "Full name", type: "text", autoComplete: "name" },
            { name: "email", label: "Email", type: "email", autoComplete: "email" },
            { name: "mobile", label: "Mobile number", type: "tel", autoComplete: "tel" },
          ] as const
        ).map((field) => (
          <div key={field.name}>
            <label htmlFor={field.name} className="block text-sm font-medium text-zinc-700">
              {field.label}
            </label>
            <input
              id={field.name}
              name={field.name}
              type={field.type}
              autoComplete={field.autoComplete}
              defaultValue={values[field.name]}
              required
              className="mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 shadow-sm outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
            />
            <FieldError message={errors[field.name]} />
          </div>
        ))}
      </fieldset>

      {state.error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {state.error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-emerald-600 px-4 py-3 font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Creating order..." : "Continue to payment"}
      </button>
    </form>
  );
}
