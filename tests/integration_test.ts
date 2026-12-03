// Arif Mert Şengel — 2024501012
import { assert, assertEquals, assertRejects } from "@std/assert";
import { account, error, fixture, request, task } from "./helpers.ts";
import { configureDb, createDb, migrate } from "../src/db.ts";
import { migrate as migrateFolder } from "drizzle-orm/libsql/migrator";
import { tasks } from "../src/schema.ts";
import { purgeOldDone } from "../src/jobs.ts";
import { TaskCache } from "../src/cache.ts";
import { eq } from "drizzle-orm";
Deno.test("a database at the first migration upgrades without losing its user's task", async () => {
  await using f = await fixture();
  const old = createDb(`file:${f.dir}/old.db`);
  const initial = `${f.dir}/initial`;
  await Deno.mkdir(initial + "/meta", { recursive: true });
  const root = new URL("../drizzle/", import.meta.url);
  const journal = JSON.parse(
    await Deno.readTextFile(new URL("meta/_journal.json", root)),
  );
  journal.entries = journal.entries.slice(0, 1);
  await Deno.writeTextFile(initial + "/meta/_journal.json", JSON.stringify(journal));
  const name = journal.entries[0].tag + ".sql";
  await Deno.copyFile(new URL(name, root), initial + "/" + name);
  try {
    await configureDb(old);
    await migrateFolder(old.db, { migrationsFolder: initial });
    await old.client.execute({
      sql: "INSERT INTO users(email,password_hash) VALUES (?,?)",
      args: ["old@example.com", "not-login-enabled"],
    });
    await old.client.execute({
      sql: "INSERT INTO tasks(user_id,title) VALUES (?,?)",
      args: [1, "Preserve me"],
    });
    await migrate(old);
    await migrate(old);
    const [row] = await old.db.select().from(tasks);
    assertEquals(row.title, "Preserve me");
    assertEquals(row.dueDate, null);
    assertEquals(
      (await old.client.execute("SELECT role FROM users")).rows[0].role,
      "user",
    );
  } finally {
    old.client.close();
  }
});
Deno.test("SQLite itself enforces task status, priority, title and user foreign key", async () => {
  await using f = await fixture();
  const user = await account(f);
  for (
    const [id, title, status, priority] of [
      [user.id, "Valid", "invalid", "medium"],
      [user.id, "Valid", "todo", "urgent"],
      [user.id, " ", "todo", "low"],
      [999999, "Valid", "todo", "medium"],
    ]
  ) {
    await assertRejects(() =>
      f.database.client.execute({
        sql: "INSERT INTO tasks(user_id,title,status,priority) VALUES (?,?,?,?)",
        args: [id, title, status, priority],
      })
    );
  }
});
Deno.test("two concurrent registrations for one email produce 201 and 409, not 500", async () => {
  await using f = await fixture();
  const input = { email: "race@example.com", password: "secret123" };
  const responses = await Promise.all([
    request(f, "/auth/register", "POST", input),
    request(f, "/auth/register", "POST", input),
  ]);
  assertEquals(responses.map((r) => r.status).sort(), [201, 409]);
  assertEquals(
    (await f.database.client.execute("SELECT count(*) AS n FROM tasks")).rows[0].n,
    1,
  );
});
Deno.test("twenty concurrent API writes finish and return every pool connection", async () => {
  await using f = await fixture();
  const user = await account(f);
  const responses = await Promise.all(
    Array.from(
      { length: 20 },
      (_, i) =>
        request(f, "/api/tasks", "POST", { title: `Concurrent ${i}` }, user.token),
    ),
  );
  assertEquals(responses.map((r) => r.status), Array(20).fill(201));
  assertEquals(f.pool.stats.active, 0);
  assertEquals(f.pool.stats.waiting, 0);
  assertEquals(
    (await (await request(f, "/api/tasks?limit=100", "GET", undefined, user.token))
      .json()).total,
    21,
  );
});
Deno.test("cache's default 60-second boundary is enforced independently of KV cleanup timing", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  let now = 100_000, reads = 0;
  const cache = new TaskCache(f.kv, 60_000, () => now);
  const load = async () => {
    reads++;
    return (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0];
  };
  await cache.get(user.id, t.id, load);
  now += 59_999;
  await cache.get(user.id, t.id, load);
  assertEquals(reads, 1);
  now++;
  await cache.get(user.id, t.id, load);
  assertEquals(reads, 2);
});
Deno.test("purge removes an old task's file and cached data together", async () => {
  await using f = await fixture();
  const user = await account(f);
  const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const attachment = await f.attachments.save(
    new File([png], "a.png", { type: "image/png" }),
  );
  const [row] = await f.database.db.insert(tasks).values({
    userId: user.id,
    title: "Old image",
    status: "done",
    completedAt: 1,
    attachment,
  }).returning();
  await request(f, `/api/tasks/${row.id}`, "GET", undefined, user.token);
  assertEquals(
    await purgeOldDone(f.database, 30, { cache: f.cache, attachments: f.attachments }),
    1,
  );
  assertEquals((await f.kv.get(["task", user.id, row.id])).value, null);
  await assertRejects(() => f.attachments.read(attachment));
});
Deno.test("the 1,000,000-byte upload boundary is accepted and task metadata invalidates cache", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  await request(f, `/api/tasks/${t.id}`, "GET", undefined, user.token);
  const data = new Uint8Array(1_000_000);
  data.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const form = new FormData();
  form.append("file", new File([data], "limit.png", { type: "image/png" }));
  const res = await f.app.request(`/api/tasks/${t.id}/attachment`, {
    method: "POST",
    headers: { authorization: `Bearer ${user.token}` },
    body: form,
  });
  assertEquals(res.status, 200);
  const reread =
    await (await request(f, `/api/tasks/${t.id}`, "GET", undefined, user.token)).json();
  assert(typeof reread.attachment === "string");
});
Deno.test("due date persists, createdAt stays immutable, and invalid custom fields are rejected", async () => {
  await using f = await fixture();
  const user = await account(f), t = await task(f, user.token);
  const res = await request(f, `/api/tasks/${t.id}`, "PUT", {
    title: "Exam",
    dueDate: 1796428800,
  }, user.token);
  const updated = await res.json();
  assertEquals(updated.dueDate, 1796428800);
  assertEquals(updated.createdAt, t.createdAt);
  await error(
    await request(f, "/api/tasks", "POST", { title: "Invalid", dueDate: -1 }, user.token),
    400,
  );
});

Deno.test("remote upload backup survives loss of the local directory and is deleted with the file", async () => {
  await using f = await fixture();
  const { Attachments } = await import("../src/files.ts");
  const storage = new Attachments(`${f.dir}/remote-cache`, f.database);
  const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const name = await storage.save(new File([bytes], "backup.png", { type: "image/png" }));
  await Deno.remove(`${f.dir}/remote-cache`, { recursive: true });
  const cold = new Attachments(`${f.dir}/new-instance-cache`, f.database);
  assertEquals(await cold.read(name), bytes);
  await cold.remove(name);
  await assertRejects(() => cold.read(name));
  assertEquals(
    (await f.database.client.execute("SELECT count(*) AS n FROM attachment_blobs"))
      .rows[0].n,
    0,
  );
});
Deno.test("failed remote blob persistence cleans up the newly written local file", async () => {
  await using f = await fixture();
  const { Attachments } = await import("../src/files.ts");
  await f.database.client.execute(
    "CREATE TRIGGER reject_blob BEFORE INSERT ON attachment_blobs BEGIN SELECT RAISE(ABORT,'intentional blob write failure'); END",
  );
  const storage = new Attachments(`${f.dir}/failed-upload`, f.database);
  await assertRejects(() =>
    storage.save(
      new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "a.png", {
        type: "image/png",
      }),
    )
  );
  const entries = [];
  for await (const entry of Deno.readDir(`${f.dir}/failed-upload`)) {
    entries.push(entry.name);
  }
  assertEquals(entries, []);
});
