// Arif Mert Şengel — 2024501012
import { assert, assertEquals } from "@std/assert";
import { eq } from "drizzle-orm";
import { setup } from "../scripts/setup.ts";
import { Attachments } from "../src/files.ts";
import { cleanupJobs, tasks } from "../src/schema.ts";
import { drainCleanup } from "../src/jobs.ts";
import { checkLoginPassword } from "../src/auth.ts";
import { account, fixture, request, task } from "./helpers.ts";
Deno.test("setup preserves independent credentials even when they contain placeholder words", async () => {
  const dir = await Deno.makeTempDir();
  try {
    const input =
      'JWT_SECRET=IndependentDevelopmentKeyWithEnoughCharacters2026!\nDEMO_PASSWORD="MyDevelopmentPass2026!"\nPORT=8000\n';
    await Deno.writeTextFile(`${dir}/env`, input);
    await setup(`${dir}/env`, `${dir}/missing-template`);
    assertEquals(await Deno.readTextFile(`${dir}/env`), input);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});
Deno.test("unknown-email login performs one bcrypt comparison and never accepts the dummy identity", async () => {
  let calls = 0;
  const seen: string[] = [];
  const compare = (_plain: string, hash: string) => {
    calls++;
    seen.push(hash);
    return Promise.resolve(true);
  };
  assertEquals(await checkLoginPassword("example-password", undefined, compare), false);
  assertEquals(calls, 1);
  assert(seen[0].startsWith("$2"));
  assertEquals(
    await checkLoginPassword("example-password", "existing-hash", compare),
    true,
  );
  assertEquals(calls, 2);
  assertEquals(seen[1], "existing-hash");
});
class RetryFiles extends Attachments {
  fail = false;
  override async remove(name: string) {
    if (this.fail) throw new Error("temporary removal failure");
    await super.remove(name);
  }
}
Deno.test("replacement cleanup failure retains every old key and does not leave the cache stale", async () => {
  const dir = await Deno.makeTempDir();
  const files = new RetryFiles(dir);
  try {
    await using f = await fixture({ attachments: files });
    const user = await account(f), t = await task(f, user.token);
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const upload = () => {
      const form = new FormData();
      form.append("file", new File([png], "a.png", { type: "image/png" }));
      return f.app.request(`/api/tasks/${t.id}/attachment`, {
        method: "POST",
        headers: { authorization: `Bearer ${user.token}` },
        body: form,
      });
    };
    const first = await upload();
    assertEquals(first.status, 200);
    const old = await first.json();
    await request(f, `/api/tasks/${t.id}`, "GET", undefined, user.token);
    files.fail = true;
    const second = await upload();
    assertEquals(second.status, 200);
    const newer = await second.json();
    const third = await upload();
    assertEquals(third.status, 200);
    const latest = await third.json();
    const stored =
      (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0];
    const cached =
      await (await request(f, `/api/tasks/${t.id}`, "GET", undefined, user.token)).json();
    assertEquals(cached.attachment, latest.attachment);
    assertEquals(stored.attachment, latest.attachment);
    const pending = await f.database.db.select().from(cleanupJobs);
    assertEquals(pending.length, 2);
    assertEquals(
      new Set(pending.map((j) => j.attachment)),
      new Set([old.attachment, newer.attachment]),
    );
    files.fail = false;
    await drainCleanup(f.database, { cache: f.cache, attachments: files });
    assertEquals(await f.database.db.select().from(cleanupJobs), []);
    const entries = [];
    for await (const entry of Deno.readDir(dir)) entries.push(entry.name);
    assertEquals(entries, [latest.attachment]);
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});

Deno.test("outbox schema upgrade retains pending work and allows several jobs for one task", async () => {
  await using f = await fixture();
  const { createDb, configureDb, migrate } = await import("../src/db.ts");
  const { migrate: migrateFolder } = await import("drizzle-orm/libsql/migrator");
  const root = new URL("../drizzle/", import.meta.url), dir = `${f.dir}/previous`;
  await Deno.mkdir(`${dir}/meta`, { recursive: true });
  const journal = JSON.parse(
    await Deno.readTextFile(new URL("meta/_journal.json", root)),
  );
  journal.entries = journal.entries.slice(0, 5);
  await Deno.writeTextFile(`${dir}/meta/_journal.json`, JSON.stringify(journal));
  for (const entry of journal.entries) {
    await Deno.copyFile(new URL(entry.tag + ".sql", root), `${dir}/${entry.tag}.sql`);
  }
  const old = createDb(`file:${f.dir}/previous.db`);
  try {
    await configureDb(old);
    await migrateFolder(old.db, { migrationsFolder: dir });
    await old.client.execute(
      "INSERT INTO cleanup_jobs(task_id,user_id,cache_pending,file_pending) VALUES (7,1,1,0)",
    );
    await migrate(old);
    await old.db.insert(cleanupJobs).values({
      taskId: 7,
      userId: 1,
      cachePending: true,
      filePending: false,
    });
    const rows = await old.db.select().from(cleanupJobs);
    assertEquals(rows.length, 2);
    assertEquals(rows[0].taskId, 7);
    assert(rows[0].id !== rows[1].id);
  } finally {
    old.client.close();
  }
});
