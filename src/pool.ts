// Arif Mert Şengel — 2024501012
/** FIFO admission; every lease is returned exactly once, including on failure. */
export class Pool<T> {
  #items: T[];
  #idle: T[];
  #borrowed = new Set<T>();
  #waiting: { resolve: (item: T) => void; reject: (err: Error) => void }[] = [];
  #closed = false;
  #drained?: () => void;
  #closing?: Promise<void>;
  constructor(items: T[], private dispose: (item: T) => void | Promise<void> = () => {}) {
    if (!items.length || new Set(items).size !== items.length) {
      throw new Error("pool needs distinct resources");
    }
    this.#items = [...items];
    this.#idle = [...items];
  }
  get stats() {
    return {
      capacity: this.#items.length,
      active: this.#borrowed.size,
      waiting: this.#waiting.length,
    };
  }
  acquire(): Promise<T> {
    if (this.#closed) return Promise.reject(new Error("pool is closed"));
    if (this.#idle.length) {
      const item = this.#idle.pop() as T;
      this.#borrowed.add(item);
      return Promise.resolve(item);
    }
    return new Promise((resolve, reject) => this.#waiting.push({ resolve, reject }));
  }
  release(item: T) {
    if (!this.#borrowed.delete(item)) {
      throw new Error("resource is not borrowed from this pool");
    }
    const next = this.#closed ? undefined : this.#waiting.shift();
    if (next) {
      this.#borrowed.add(item);
      next.resolve(item);
    } else this.#idle.push(item);
    if (this.#closed && !this.#borrowed.size) this.#drained?.();
  }
  async use<R>(fn: (item: T) => Promise<R>): Promise<R> {
    const item = await this.acquire();
    try {
      return await fn(item);
    } finally {
      this.release(item);
    }
  }
  close(): Promise<void> {
    return this.#closing ??= this.#close();
  }
  async #close() {
    this.#closed = true;
    for (const waiter of this.#waiting.splice(0)) {
      waiter.reject(new Error("pool is closed"));
    }
    if (this.#borrowed.size) {
      await new Promise<void>((resolve) => this.#drained = resolve);
    }
    // A throwing disposer must not prevent the remaining resources from closing.
    const results = await Promise.allSettled(
      this.#items.map(async (item) => await this.dispose(item)),
    );
    const failures = results.filter((result) => result.status === "rejected");
    if (failures.length) {
      throw new AggregateError(
        failures.map((result) => result.reason),
        "pool cleanup failed",
      );
    }
  }
}
