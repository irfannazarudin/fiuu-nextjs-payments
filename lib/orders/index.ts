import { getStoreConfig } from "@/lib/config";
import { FileOrderStore } from "./file-store";
import { MemoryOrderStore } from "./memory-store";
import type { OrderStore } from "./types";

export * from "./transitions";
export * from "./types";
export { FileOrderStore, MemoryOrderStore };

// Kept on globalThis so dev-mode hot reloads reuse the same instance (and, for the
// memory store, the same data).
const globalForStore = globalThis as typeof globalThis & { __fiuuOrderStore?: OrderStore };

/** Lazily creates the configured store on first use. */
export function getOrderStore(): OrderStore {
  if (!globalForStore.__fiuuOrderStore) {
    const config = getStoreConfig();
    globalForStore.__fiuuOrderStore =
      config.kind === "memory" ? new MemoryOrderStore() : new FileOrderStore(config.filePath);
  }
  return globalForStore.__fiuuOrderStore;
}

/** For tests: replace or reset the store. */
export function setOrderStore(store: OrderStore | undefined): void {
  globalForStore.__fiuuOrderStore = store;
}
