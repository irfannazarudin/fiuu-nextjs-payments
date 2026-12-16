import type { Order, OrderStore } from "./types";

/** In-memory store. Good for tests and quick demos; data is lost on restart. */
export class MemoryOrderStore implements OrderStore {
  private readonly orders = new Map<string, Order>();

  async create(order: Order): Promise<void> {
    if (this.orders.has(order.id)) throw new Error(`Order ${order.id} already exists`);
    this.orders.set(order.id, structuredClone(order));
  }

  async get(id: string): Promise<Order | null> {
    const order = this.orders.get(id);
    return order ? structuredClone(order) : null;
  }

  // Synchronous between read and write, so atomic within one Node.js process.
  async update(id: string, mutate: (order: Order) => Order): Promise<Order | null> {
    const current = this.orders.get(id);
    if (!current) return null;
    const next = mutate(structuredClone(current));
    this.orders.set(id, structuredClone(next));
    return structuredClone(next);
  }
}
