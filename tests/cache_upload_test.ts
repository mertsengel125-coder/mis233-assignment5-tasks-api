// Arif Mert Şengel — 2024501012
import { assert, assertEquals } from "@std/assert";
import { account, error, fixture, request, task } from "./helpers.ts";
import { TaskCache } from "../src/cache.ts";
import { tasks } from "../src/schema.ts";
import { eq } from "drizzle-orm";
const png = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII=",
  ),
  (c) => c.charCodeAt(0),
);
async function upload(
  f: Awaited<ReturnType<typeof fixture>>,
  id: number,
  token: string,
  file?: File,
) {
  const form = new FormData();
  if (file) form.append("file", file);
  return await f.app.request(`/api/tasks/${id}/attachment`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
}
Deno.test("cache hit saves reads; keys isolate users; invalidation loads the updated row", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  let reads = 0;
  const load = async () => {
    reads++;
    return (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0];
  };
  await f.cache.get(user.id, t.id, load);
  await f.cache.get(user.id, t.id, load);
  assertEquals(reads, 1);
  assertEquals(
    await f.cache.get(user.id + 1, t.id, () => Promise.resolve(undefined)),
    undefined,
  );
  await request(f, `/api/tasks/${t.id}`, "PUT", { title: "Changed" }, user.token);
  assertEquals((await f.cache.get(user.id, t.id, load))?.title, "Changed");
  assertEquals(reads, 2);
});
Deno.test("cache expiration reloads data", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  let now = Date.now();
  const cache = new TaskCache(f.kv, 10, () => now);
  let reads = 0;
  const load = async () => {
    reads++;
    return (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0];
  };
  await cache.get(user.id, t.id, load);
  now += 11;
  await cache.get(user.id, t.id, load);
  assertEquals(reads, 2);
});
Deno.test("concurrent invalidation prevents a stale read from refilling the cache", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  const old = (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0];
  let loaded!: () => void, finish!: (value: typeof old) => void;
  const started = new Promise<void>((resolve) => loaded = resolve);
  const pending = f.cache.get(user.id, t.id, () => {
    loaded();
    return new Promise((resolve) => finish = resolve);
  });
  await started;
  await f.cache.invalidate(user.id, t.id);
  finish(old);
  await pending;
  assertEquals((await f.kv.get(["task", user.id, t.id])).value, null);
});
Deno.test("cache cannot serve soft-deleted tasks and restore invalidates again", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  await request(f, `/api/tasks/${t.id}`, "GET", undefined, user.token);
  await request(f, `/api/tasks/${t.id}`, "DELETE", undefined, user.token);
  await error(await request(f, `/api/tasks/${t.id}`, "GET", undefined, user.token), 404);
  await request(f, `/api/tasks/${t.id}/restore`, "POST", undefined, user.token);
  assertEquals(
    (await request(f, `/api/tasks/${t.id}`, "GET", undefined, user.token)).status,
    200,
  );
});
Deno.test("upload validates missing file, size, declared MIME and actual signature", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  await error(await upload(f, t.id, user.token), 400);
  await error(
    await upload(
      f,
      t.id,
      user.token,
      new File([new Uint8Array(1_000_001)], "large.png", { type: "image/png" }),
    ),
    413,
  );
  await error(
    await upload(
      f,
      t.id,
      user.token,
      new File(["text"], "a.txt", { type: "text/plain" }),
    ),
    415,
  );
  await error(
    await upload(
      f,
      t.id,
      user.token,
      new File(["not a PNG"], "fake.png", { type: "image/png" }),
    ),
    415,
  );
});
Deno.test("upload/download round-trip bytes, generated names, replacement cleanup and ownership", async () => {
  await using f = await fixture();
  const a = await account(f),
    b = await account(f, "b@example.com"),
    t = await task(f, a.token);
  const saved = await upload(
    f,
    t.id,
    a.token,
    new File([png], "../../user.png", { type: "image/png" }),
  );
  assertEquals(saved.status, 200);
  const row = await saved.json();
  assert(/^[a-f0-9-]{36}\.png$/.test(row.attachment));
  const downloaded = await request(
    f,
    `/api/tasks/${t.id}/attachment`,
    "GET",
    undefined,
    a.token,
  );
  assertEquals(downloaded.headers.get("content-type"), "image/png");
  assertEquals(new Uint8Array(await downloaded.arrayBuffer()), png);
  await error(
    await request(f, `/api/tasks/${t.id}/attachment`, "GET", undefined, b.token),
    404,
  );
  await error(
    await upload(f, t.id, b.token, new File([png], "b.png", { type: "image/png" })),
    404,
  );
  assertEquals(
    (await upload(
      f,
      t.id,
      a.token,
      new File([png], "replacement.png", { type: "image/png" }),
    )).status,
    200,
  );
  const remaining = [];
  for await (const entry of Deno.readDir(`${f.dir}/uploads`)) remaining.push(entry.name);
  assertEquals(remaining.length, 1);
  assert(remaining[0] !== row.attachment);
});
