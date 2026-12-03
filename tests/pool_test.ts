// Arif Mert Şengel — 2024501012
import { assertEquals, assertRejects, assertThrows } from "@std/assert";
import { Pool } from "../src/pool.ts";
Deno.test("pool runs 20 concurrent jobs with at most three active leases", async () => {
  const pool = new Pool([{}, {}, {}]);
  let active = 0, max = 0, finished = 0;
  await Promise.all(Array.from({ length: 20 }, () =>
    pool.use(async () => {
      active++;
      max = Math.max(max, active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active--;
      finished++;
    })));
  assertEquals(max, 3);
  assertEquals(finished, 20);
  assertEquals(pool.stats.active, 0);
  await pool.close();
});
Deno.test("pool returns a resource after a callback throws", async () => {
  const pool = new Pool([{}]);
  await assertRejects(() =>
    pool.use(() => Promise.reject(new Error("intentional failure")))
  );
  assertEquals(await pool.use(() => Promise.resolve("available")), "available");
  await pool.close();
});
Deno.test("pool queue is FIFO and rejects double release", async () => {
  const resource = {};
  const pool = new Pool([resource]);
  const first = await pool.acquire();
  const order: number[] = [];
  const a = pool.acquire().then((item) => {
    order.push(1);
    pool.release(item);
  });
  const b = pool.acquire().then((item) => {
    order.push(2);
    pool.release(item);
  });
  pool.release(first);
  await Promise.all([a, b]);
  assertEquals(order, [1, 2]);
  assertThrows(() => pool.release(first));
  await pool.close();
});
Deno.test("pool shutdown rejects queued work, drains active work and closes once", async () => {
  let disposed = 0;
  const pool = new Pool([{}], () => {
    disposed++;
  });
  const item = await pool.acquire();
  const queued = assertRejects(() => pool.acquire(), Error, "closed");
  const closing = pool.close();
  pool.release(item);
  await queued;
  await closing;
  await pool.close();
  assertEquals(disposed, 1);
  await assertRejects(() => pool.acquire(), Error, "closed");
});

Deno.test("pool closes every resource even when one disposer throws synchronously", async () => {
  const closed: number[] = [];
  const pool = new Pool([1, 2, 3], (item) => {
    closed.push(item);
    if (item === 1) throw new Error("simulated close failure");
  });
  await assertRejects(() => pool.close(), AggregateError, "pool cleanup failed");
  assertEquals(closed, [1, 2, 3]);
});
