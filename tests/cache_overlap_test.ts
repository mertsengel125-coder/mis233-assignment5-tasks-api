// Arif Mert Şengel — 2024501012
import { assertEquals, assertRejects } from "@std/assert";
import { eq } from "drizzle-orm";
import { TaskCache } from "../src/cache.ts";
import { tasks } from "../src/schema.ts";
import { account, fixture, task } from "./helpers.ts";
const gate = () => {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => release = resolve);
  return { promise, release };
};
Deno.test("overlapping invalidations retain a newer failed marker and prevent stale refill", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  const old = (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0];
  const revisionStarted = gate(),
    allowRevision = gate(),
    firstCommitted = gate(),
    allowFirstReturn = gate(),
    loadStarted = gate(),
    allowOldReturn = gate();
  let commits = 0, heldRevision = false;
  const store: Pick<Deno.Kv, "get" | "atomic"> = {
    async get<T>(key: Deno.KvKey, options?: { consistency?: "strong" | "eventual" }) {
      if (key[0] === "task-revision" && !heldRevision) {
        heldRevision = true;
        revisionStarted.release();
        await allowRevision.promise;
      }
      return await f.kv.get<T>(key, options);
    },
    atomic() {
      const operation = f.kv.atomic(), commit = operation.commit.bind(operation);
      operation.commit = async () => {
        const sequence = ++commits;
        if (sequence === 2) throw new Error("second invalidation outage");
        const result = await commit();
        if (sequence === 1) {
          firstCommitted.release();
          await allowFirstReturn.promise;
        }
        return result;
      };
      return operation;
    },
  };
  const cache = new TaskCache(store);
  const watchdog = setTimeout(() => {
    allowRevision.release();
    allowFirstReturn.release();
    allowOldReturn.release();
  }, 5000);
  try {
    const staleRead = cache.get(user.id, t.id, async () => {
      loadStarted.release();
      await allowOldReturn.promise;
      return old;
    });
    await revisionStarted.promise;
    const firstInvalidation = cache.invalidate(user.id, t.id);
    await firstCommitted.promise;
    allowRevision.release();
    await loadStarted.promise;
    await f.database.db.update(tasks).set({ title: "Latest committed row" }).where(
      eq(tasks.id, t.id),
    );
    await assertRejects(
      () => cache.invalidate(user.id, t.id),
      Error,
      "second invalidation outage",
    );
    allowFirstReturn.release();
    await firstInvalidation;
    allowOldReturn.release();
    await staleRead;
    const actual = await cache.get(
      user.id,
      t.id,
      async () => (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0],
    );
    assertEquals(actual?.title, "Latest committed row");
  } finally {
    clearTimeout(watchdog);
    allowRevision.release();
    allowFirstReturn.release();
    allowOldReturn.release();
  }
});
