// Arif Mert Şengel — 2024501012
import { assertEquals, assertRejects } from "@std/assert";
import { eq, inArray } from "drizzle-orm";
import { account, fixture, request } from "./helpers.ts";
import { Attachments } from "../src/files.ts";
import { purgeOldDone } from "../src/jobs.ts";
import { cleanupJobs, tasks } from "../src/schema.ts";

const png = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII=",
  ),
  (c) => c.charCodeAt(0),
);

class FailsOnce extends Attachments {
  failed = false;
  constructor(dir: string, private nameToFail: string) {
    super(dir);
  }
  override async remove(name: string) {
    if (name === this.nameToFail && !this.failed) {
      this.failed = true;
      throw new Error("simulated temporary attachment removal failure");
    }
    await super.remove(name);
  }
}

Deno.test("purge retains failed cleanup, processes later tasks and retries without new deletions", async () => {
  await using f = await fixture();
  const user = await account(f);
  const first = await f.attachments.save(
    new File([png], "first.png", { type: "image/png" }),
  );
  const second = await f.attachments.save(
    new File([png], "second.png", { type: "image/png" }),
  );
  const rows = await f.database.db.insert(tasks).values([
    {
      userId: user.id,
      title: "Retry me",
      status: "done",
      completedAt: 1,
      attachment: first,
    },
    {
      userId: user.id,
      title: "Do not block me",
      status: "done",
      completedAt: 1,
      attachment: second,
    },
  ]).returning();
  for (const row of rows) {
    assertEquals(
      (await request(f, `/api/tasks/${row.id}`, "GET", undefined, user.token)).status,
      200,
    );
  }
  const files = new FailsOnce(`${f.dir}/uploads`, first);
  assertEquals(
    await purgeOldDone(f.database, 30, { cache: f.cache, attachments: files }),
    2,
  );
  assertEquals(
    await f.database.db.select().from(tasks)
      .where(inArray(tasks.id, rows.map((row) => row.id))),
    [],
  );
  const pending = await f.database.db.select().from(cleanupJobs);
  assertEquals(pending.length, 1);
  assertEquals(pending[0].taskId, rows[0].id);
  assertEquals(pending[0].attachment, first);
  assertEquals(pending[0].cachePending, false);
  assertEquals(pending[0].filePending, true);
  assertEquals(await f.attachments.read(first), png);
  await assertRejects(() => f.attachments.read(second));
  for (const row of rows) {
    assertEquals((await f.kv.get(["task", user.id, row.id])).value, null);
  }

  assertEquals(
    await purgeOldDone(f.database, 30, { cache: f.cache, attachments: files }),
    0,
  );
  assertEquals(await f.database.db.select().from(cleanupJobs), []);
  await assertRejects(() => f.attachments.read(first));
  assertEquals(
    await purgeOldDone(f.database, 30, { cache: f.cache, attachments: files }),
    0,
  );
});

Deno.test("outbox insertion failure rolls back physical deletion and leaves the file intact", async () => {
  await using f = await fixture();
  const user = await account(f);
  const attachment = await f.attachments.save(
    new File([png], "rollback.png", { type: "image/png" }),
  );
  const [row] = await f.database.db.insert(tasks).values({
    userId: user.id,
    title: "Keep if enqueue fails",
    status: "done",
    completedAt: 1,
    attachment,
  }).returning();
  await f.database.client.execute(
    "CREATE TRIGGER reject_cleanup BEFORE INSERT ON cleanup_jobs BEGIN SELECT RAISE(ABORT,'intentional cleanup enqueue failure'); END",
  );
  await assertRejects(() =>
    purgeOldDone(f.database, 30, {
      cache: f.cache,
      attachments: f.attachments,
    })
  );
  assertEquals(
    (await f.database.db.select().from(tasks).where(eq(tasks.id, row.id))).length,
    1,
  );
  assertEquals(await f.database.db.select().from(cleanupJobs), []);
  assertEquals(await f.attachments.read(attachment), png);
});
