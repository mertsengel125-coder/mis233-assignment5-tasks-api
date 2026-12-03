// Arif Mert Şengel — 2024501012
import { and, count, eq, isNull, lte } from "drizzle-orm";
import { configureDb, createDb, migrate } from "../src/db.ts";
import { tasks, users } from "../src/schema.ts";
const dir = await Deno.makeTempDir({ prefix: "tasks-benchmark-" });
const queries: { sql: string; params: unknown[] }[] = [];
const database = createDb(`file:${dir}/benchmark.db`, undefined, {
  logQuery: (sql, params) => queries.push({ sql, params }),
});
try {
  await configureDb(database);
  await migrate(database);
  const owners = await database.db.insert(users).values(
    Array.from({ length: 20 }, (_, i) => ({
      email: `benchmark${i}@example.com`,
      passwordHash: "benchmark accounts cannot log in",
    })),
  ).returning({ id: users.id });
  for (let offset = 0; offset < 20_000; offset += 100) {
    await database.db.insert(tasks).values(
      Array.from({ length: 100 }, (_, j) => {
        const i = offset + j;
        return {
          userId: owners[i % 20].id,
          title: `Benchmark task ${i}`,
          status: (["todo", "in-progress", "done"] as const)[i % 3],
        };
      }),
    );
  }
  const owner = owners[7].id;
  await database.client.execute("DROP INDEX idx_tasks_user_status");
  const query =
    "SELECT * FROM tasks WHERE user_id = ? AND status = ? AND deleted_at IS NULL ORDER BY id LIMIT 20";
  const args = [owner, "done"];
  const measure = async () => {
    const plan = await database.client.execute({
      sql: "EXPLAIN QUERY PLAN " + query,
      args,
    });
    for (let i = 0; i < 5; i++) await database.client.execute({ sql: query, args });
    const times = [];
    for (let i = 0; i < 31; i++) {
      const start = performance.now();
      await database.client.execute({ sql: query, args });
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    return {
      plan: plan.rows,
      medianMs: times[15],
      minMs: times[0],
      maxMs: times[30],
      samples: 31,
    };
  };
  const before = await measure();
  const pagesBefore = Number(
    (await database.client.execute("PRAGMA page_count")).rows[0].page_count,
  );
  const freeBefore = Number(
    (await database.client.execute("PRAGMA freelist_count")).rows[0].freelist_count,
  );
  await database.client.execute(
    "CREATE INDEX idx_tasks_user_status ON tasks(user_id,status)",
  );
  const pagesAfter = Number(
    (await database.client.execute("PRAGMA page_count")).rows[0].page_count,
  );
  const pageSize = Number(
    (await database.client.execute("PRAGMA page_size")).rows[0].page_size,
  );
  const after = await measure();
  queries.length = 0;
  await database.db.select().from(tasks).where(eq(tasks.userId, owner));
  for (const status of ["todo", "in-progress", "done"] as const) {
    await database.db.select({ n: count() }).from(tasks).where(
      and(eq(tasks.userId, owner), eq(tasks.status, status)),
    );
  }
  const fixedStatuses = { count: queries.length, sql: [...queries] };
  const growing = [];
  for (const size of [10, 100]) {
    queries.length = 0;
    const ids = await database.db.select({ id: tasks.id }).from(tasks).where(
      eq(tasks.userId, owner),
    ).orderBy(tasks.id).limit(size);
    const naive = { todo: 0, "in-progress": 0, done: 0 };
    for (const row of ids) {
      const [task] = await database.db.select({ status: tasks.status }).from(tasks)
        .where(and(eq(tasks.userId, owner), eq(tasks.id, row.id)));
      naive[task.status]++;
    }
    const naiveCount = queries.length, naiveSql = queries.slice(0, 3);
    queries.length = 0;
    const grouped = await database.db.select({ status: tasks.status, n: count() }).from(
      tasks,
    )
      .where(
        and(
          eq(tasks.userId, owner),
          isNull(tasks.deletedAt),
          lte(tasks.id, ids.at(-1)!.id),
        ),
      ).groupBy(tasks.status);
    const optimized = { todo: 0, "in-progress": 0, done: 0 };
    for (const row of grouped) optimized[row.status] = row.n;
    if (JSON.stringify(naive) !== JSON.stringify(optimized)) {
      throw new Error("benchmark implementations disagree");
    }
    growing.push({
      tasks: size,
      naiveCount,
      optimizedCount: queries.length,
      naiveSql,
      optimizedSql: [...queries],
      result: optimized,
    });
  }
  const report = {
    capturedAt: new Date().toISOString(),
    runtime: Deno.version,
    platform: Deno.build,
    rows: 20_000,
    users: 20,
    query,
    args,
    warmup: 5,
    before,
    after,
    allocatedDatabaseGrowthBytes: (pagesAfter - pagesBefore) * pageSize,
    indexUsedPageBytesEstimate: (pagesAfter - pagesBefore + freeBefore -
      Number(
        (await database.client.execute("PRAGMA freelist_count")).rows[0].freelist_count,
      )) * pageSize,
    fixedStatuses,
    growing,
  };
  await Deno.mkdir("evidence", { recursive: true });
  await Deno.writeTextFile(
    "evidence/performance.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    JSON.stringify(
      {
        rows: report.rows,
        before: before.medianMs,
        after: after.medianMs,
        fixedStatuses: fixedStatuses.count,
        growing: growing.map((x) => ({
          tasks: x.tasks,
          naive: x.naiveCount,
          optimized: x.optimizedCount,
        })),
      },
      null,
      2,
    ),
  );
} finally {
  database.client.close();
  await Deno.remove(dir, { recursive: true });
}
