// Arif Mert Şengel — 2024501012
import { assertEquals, assertRejects } from "@std/assert";
import { eq } from "drizzle-orm";
import { TaskCache } from "../src/cache.ts";
import { tasks } from "../src/schema.ts";
import { account, error, fixture, request, task } from "./helpers.ts";

// Real KV reads/transactions with an injected storage failure at commit time.
function failingStore(kv: Deno.Kv) {
  let unavailable = false;
  const store: Pick<Deno.Kv, "get" | "atomic"> = {
    get: kv.get.bind(kv),
    atomic() {
      const operation = kv.atomic();
      const commit = operation.commit.bind(operation);
      operation.commit = () =>
        unavailable ? Promise.reject(new Error("injected KV outage")) : commit();
      return operation;
    },
  };
  return { store, fail: (value: boolean) => unavailable = value };
}

Deno.test("KV invalidation failure cannot turn committed writes into 500 or serve stale tasks", async () => {
  const kv = await Deno.openKv(":memory:");
  try {
    const fault = failingStore(kv), cache = new TaskCache(fault.store);
    await using f = await fixture({ cache });
    const user = await account(f), t = await task(f, user.token);
    const path = `/api/tasks/${t.id}`;
    assertEquals(
      (await (await request(f, path, "GET", undefined, user.token)).json()).title,
      t.title,
    );
    fault.fail(true);
    assertEquals(
      (await request(f, path, "PUT", { title: "Committed update" }, user.token)).status,
      200,
    );
    assertEquals(f.logs.at(-1)?.diagnostic?.type, "Error");
    assertEquals(
      (await (await request(f, path, "GET", undefined, user.token)).json()).title,
      "Committed update",
    );
    assertEquals((await request(f, path, "DELETE", undefined, user.token)).status, 200);
    await error(await request(f, path, "GET", undefined, user.token), 404);
    assertEquals(
      (await request(f, `${path}/restore`, "POST", undefined, user.token)).status,
      200,
    );
    assertEquals(
      (await (await request(f, path, "GET", undefined, user.token)).json()).title,
      "Committed update",
    );
    fault.fail(false);
    assertEquals(
      (await (await request(f, path, "GET", undefined, user.token)).json()).title,
      "Committed update",
    );
    assertEquals(
      (await kv.get<{ task: { title: string } }>(["task", user.id, t.id])).value?.task
        .title,
      "Committed update",
    );
  } finally {
    kv.close();
  }
});

Deno.test("KV read/fill outages fall back to SQL while SQL failures propagate once", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  const load = async () =>
    (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0];
  const row = await load(), fault = failingStore(f.kv);
  fault.fail(true);
  assertEquals(await new TaskCache(fault.store).get(user.id, t.id, load), row);
  const cache = new TaskCache({
    ...fault.store,
    get: () => Promise.reject(new Error("injected KV read outage")),
  });
  assertEquals(await cache.get(user.id, t.id, load), row);
  let reads = 0;
  await assertRejects(
    () =>
      cache.get(user.id, t.id, () => {
        reads++;
        return Promise.reject(new Error("injected SQL outage"));
      }),
    Error,
    "injected SQL outage",
  );
  assertEquals(reads, 1);
});

Deno.test("a failed invalidation also blocks an older in-flight cache fill", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  const old = (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0];
  const fault = failingStore(f.kv), cache = new TaskCache(fault.store);
  let loaded!: () => void, finish!: (row: typeof old) => void;
  const started = new Promise<void>((resolve) => loaded = resolve);
  const pending = cache.get(user.id, t.id, () => {
    loaded();
    return new Promise((resolve) => finish = resolve);
  });
  await started;
  fault.fail(true);
  await assertRejects(() => cache.invalidate(user.id, t.id), Error, "injected KV outage");
  finish(old);
  await pending;
  assertEquals((await f.kv.get(["task", user.id, t.id])).value, null);
  fault.fail(false);
  assertEquals(await cache.get(user.id, t.id, () => Promise.resolve(old)), old);
});
