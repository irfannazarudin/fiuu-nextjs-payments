import type { FiuuEndpoint } from "@/lib/fiuu";

/**
 * Order status in this app. Deliberately small:
 *   pending -> paid
 *   pending -> failed -> paid   (a later success for the same order, e.g. a retry or
 *                                deferred status update via the callback URL)
 * `paid` is final here. Refunds and chargebacks are out of scope for this example.
 */
export type OrderStatus = "pending" | "paid" | "failed";

export interface PaymentEvent {
  at: string;
  source: FiuuEndpoint;
  tranID: string;
  /** Raw FIUU status code: "00", "11", "22", ... */
  status: string;
  amount: string;
  currency: string;
  channel?: string;
  paydate?: string;
  errorCode?: string;
  errorDesc?: string;
  /** True if this event changed the order status. */
  applied: boolean;
  note?: string;
}

export interface Order {
  id: string;
  createdAt: string;
  updatedAt: string;
  productId: string;
  description: string;
  /** Integer minor units (sen). */
  amountMinor: number;
  currency: string;
  /** Channel requested at checkout. Undefined means the buyer chose on FIUU's page. */
  requestedChannel?: string;
  buyer: { name: string; email: string; mobile: string };

  status: OrderStatus;
  /** Last FIUU status code that was applied to the order. */
  gatewayStatus?: string;
  tranID?: string;
  paidAt?: string;
  /** Channel reported by FIUU for the payment that was applied. */
  paidChannel?: string;
  /** Status code the buyer's browser brought back on the return URL (display only). */
  returnStatus?: string;
  /** Set when something needs a human: amount mismatch, second successful payment, ... */
  needsReview?: string;
  events: PaymentEvent[];
}

/**
 * Pluggable persistence. Swap the file/memory implementations for your database.
 *
 * `update` must be atomic per order (read-modify-write without interleaving), because
 * FIUU can deliver the return, notification and callback for the same payment at the
 * same time. In SQL that is a transaction with `SELECT ... FOR UPDATE`, or a
 * conditional `UPDATE ... WHERE status = 'pending'`.
 */
export interface OrderStore {
  create(order: Order): Promise<void>;
  get(id: string): Promise<Order | null>;
  /** Applies `mutate` atomically. Returns null if the order does not exist. */
  update(id: string, mutate: (order: Order) => Order): Promise<Order | null>;
}
