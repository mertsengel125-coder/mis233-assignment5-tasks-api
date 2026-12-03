// Arif Mert Şengel — 2024501012
import { assert, assertEquals } from "@std/assert";
import { createApp } from "../src/app.ts";
import { createDb, migrate } from "../src/db.ts";
export async function fixture() {
  const dir = await Deno.makeTempDir({ prefix: "tasks-test-" });
  const database = createDb(`file:${dir}/test.db`);
  await migrate(database);
  const app = createApp(database);
  return {
    app,
    database,
    dir,
    async [Symbol.asyncDispose]() {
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
