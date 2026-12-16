import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { Order, OrderStore } from "./types";

interface FileShape {
  orders: Record<string, Order>;
}

/**
 * JSON-file store for local development. Survives dev-server restarts and hot reloads.
 *
 * All operations go through one promise queue, so read-modify-write is atomic within a
 * single Node.js process, and writes use write-to-temp + rename. It is NOT safe across
 * several processes or servers, and serverless platforms usually have a read-only or
 * ephemeral filesystem. Use a database in production.
 */
export class FileOrderStore implements OrderStore {
  private readonly path: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(path: string) {
    this.path = resolve(path);
  }

  create(order: Order): Promise<void> {
    return this.exclusive(async () => {
      const data = await this.read();
      if (data.orders[order.id]) throw new Error(`Order ${order.id} already exists`);
      data.orders[order.id] = order;
      await this.write(data);
    });
  }

  get(id: string): Promise<Order | null> {
    return this.exclusive(async () => (await this.read()).orders[id] ?? null);
  }

  update(id: string, mutate: (order: Order) => Order): Promise<Order | null> {
    return this.exclusive(async () => {
      const data = await this.read();
      const current = data.orders[id];
      if (!current) return null;
      const next = mutate(current);
      data.orders[id] = next;
      await this.write(data);
      return next;
    });
  }

  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async read(): Promise<FileShape> {
    try {
      return JSON.parse(await readFile(this.path, "utf8")) as FileShape;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { orders: {} };
      throw error;
    }
  }

  private async write(data: FileShape): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    const temp = `${this.path}.${process.pid}.tmp`;
    await writeFile(temp, JSON.stringify(data, null, 2), "utf8");
    await rename(temp, this.path);
  }
}
