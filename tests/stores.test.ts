import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileOrderStore, MemoryOrderStore, type OrderStore } from "@/lib/orders";
import { makeOrder } from "./helpers";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "fiuu-orders-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const stores: Array<[string, () => OrderStore]> = [
  ["MemoryOrderStore", () => new MemoryOrderStore()],
  ["FileOrderStore", () => new FileOrderStore(join(dir, "nested", "orders.json"))],
];

describe.each(stores)("%s", (_name, createStore) => {
  it("creates, reads and updates orders", async () => {
    const store = createStore();
    await store.create(makeOrder());
    expect((await store.get("FNTEST0001"))?.status).toBe("pending");

    const updated = await store.update("FNTEST0001", (o) => ({ ...o, status: "paid" }));
    expect(updated?.status).toBe("paid");
    expect((await store.get("FNTEST0001"))?.status).toBe("paid");
  });

  it("returns null for unknown orders", async () => {
    const store = createStore();
    expect(await store.get("NOPE")).toBeNull();
    expect(await store.update("NOPE", (o) => o)).toBeNull();
  });

  it("rejects duplicate order IDs", async () => {
    const store = createStore();
    await store.create(makeOrder());
    await expect(store.create(makeOrder())).rejects.toThrow(/already exists/);
  });

  it("serialises concurrent updates (no lost writes)", async () => {
    const store = createStore();
    await store.create(makeOrder());
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        store.update("FNTEST0001", (o) => ({
          ...o,
          events: [
            ...o.events,
            { at: "", source: "notification", tranID: String(i), status: "22", amount: "", currency: "", applied: true },
          ],
        })),
      ),
    );
    expect((await store.get("FNTEST0001"))?.events).toHaveLength(20);
  });
});
