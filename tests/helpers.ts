// Arif Mert Şengel — 2024501012
import { assert, assertEquals } from "@std/assert";
import { type AppOptions, createApp } from "../src/app.ts";
import { configureDb, createDb, createDbPool, migrate } from "../src/db.ts";
import { Attachments } from "../src/files.ts";
import { TaskCache } from "../src/cache.ts";
import { LiveUpdates } from "../src/live.ts";
import type { RequestLog } from "../src/app.ts";
export async function fixture(options: AppOptions = {}) {
  const dir = await Deno.makeTempDir({ prefix: "tasks-test-" });
  const database = createDb(`file:${dir}/test.db`);
  await configureDb(database);
  await migrate(database);
  const pool = await createDbPool(`file:${dir}/test.db`, 3);
  const kv = await Deno.openKv(":memory:");
  const cache = new TaskCache(kv),
    attachments = new Attachments(`${dir}/uploads`),
    live = new LiveUpdates();
  const secret = options.secret ?? (crypto.randomUUID() + crypto.randomUUID());
  const logs: RequestLog[] = [];
  const app = createApp(database, {
    pool,
    cache,
    attachments,
    live,
    log: (line) => logs.push(line),
    ...options,
    secret,
  });
  return {
    app,
    secret,
    pool,
    kv,
    cache,
    attachments,
    live,
    logs,
    database,
    dir,
    async [Symbol.asyncDispose]() {
      live.close();
      await pool.close();
      kv.close();
      database.client.close();
      await Deno.remove(dir, { recursive: true });
    },
  };
}
export type Fixture = Awaited<ReturnType<typeof fixture>>;
export function request(
  f: Fixture,
  path: string,
  method = "GET",
  body?: unknown,
  token?: string,
) {
  return f.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
export async function account(f: Fixture, email = "a@example.com") {
  const registered = await request(f, "/auth/register", "POST", {
    email,
    password: "secret123",
  });
  assertEquals(registered.status, 201);
  const user: { id: number; email: string } = await registered.json();
  const logged = await request(f, "/auth/login", "POST", {
    email,
    password: "secret123",
  });
  assertEquals(logged.status, 200);
  const { token }: { token: string } = await logged.json();
  return { ...user, token };
}
export async function error(res: Response, status: number) {
  assertEquals(res.status, status);
  const body = await res.json();
  assertEquals(typeof body.error, "string");
  assert(body.error.length > 0);
  assert(Array.isArray(body.issues));
  assertEquals(typeof body.requestId, "string");
  assert(body.requestId.length > 0);
  assertEquals(body.requestId, res.headers.get("x-request-id"));
  for (const issue of body.issues) {
    assert(Array.isArray(issue.path));
    assertEquals(typeof issue.message, "string");
  }
  return body;
}
export async function task(f: Fixture, token: string, title = "Study MIS233") {
  const res = await request(f, "/api/tasks", "POST", { title }, token);
  assertEquals(res.status, 201);
  return await res.json() as {
    id: number;
    userId: number;
    title: string;
    status: string;
    priority: string;
    createdAt: number;
  };
}
