// Arif Mert Şengel — 2024501012
import { assert, assertEquals, assertRejects } from "@std/assert";
import { account, error, fixture, request, task } from "./helpers.ts";
import { readConfig } from "../src/config.ts";
import { tokenService } from "../src/auth.ts";
import { seed } from "../scripts/seed.ts";
import { tasks, users } from "../src/schema.ts";
import { eq } from "drizzle-orm";
import { migrate } from "../src/db.ts";
import { purgeOldDone } from "../src/jobs.ts";

Deno.test("migrations rerun without losing an existing row", async () => {
  await using f = await fixture();
  const user = await account(f);
  await migrate(f.database);
  assertEquals((await f.database.db.select().from(users))[0].id, user.id);
});
Deno.test("registration's welcome insert failure rolls back the inserted user", async () => {
  await using f = await fixture();
  await f.database.client.execute(
    "CREATE TRIGGER reject_welcome BEFORE INSERT ON tasks BEGIN SELECT RAISE(ABORT,'welcome insertion intentionally rejected'); END",
  );
  await error(
    await request(f, "/auth/register", "POST", {
      email: "rollback@example.com",
      password: "secret123",
    }),
    500,
  );
  assertEquals(
    (await f.database.client.execute("SELECT count(*) AS n FROM users")).rows[0].n,
    0,
  );
  assertEquals(
    (await f.database.client.execute("SELECT count(*) AS n FROM tasks")).rows[0].n,
    0,
  );
});
Deno.test("soft delete hides tasks, restore works once and respects ownership", async () => {
  await using f = await fixture();
  const a = await account(f), b = await account(f, "b@example.com");
  const t = await task(f, a.token);
  await request(f, `/api/tasks/${t.id}`, "DELETE", undefined, a.token);
  const stored = (await f.database.db.select().from(tasks).where(eq(tasks.id, t.id)))[0];
  assert(stored.deletedAt !== null);
  await error(
    await request(f, `/api/tasks/${t.id}/restore`, "POST", undefined, b.token),
    404,
  );
  assertEquals(
    (await request(f, `/api/tasks/${t.id}/restore`, "POST", undefined, a.token)).status,
    200,
  );
  await error(
    await request(f, `/api/tasks/${t.id}/restore`, "POST", undefined, a.token),
    404,
  );
});
Deno.test("summary reports zeros and excludes other users and deleted rows", async () => {
  await using f = await fixture();
  const a = await account(f), b = await account(f, "b@example.com");
  const t = await task(f, a.token);
  await request(
    f,
    `/api/tasks/${t.id}`,
    "PUT",
    { title: "Done", status: "done" },
    a.token,
  );
  await task(f, b.token);
  let summary = await (await request(f, "/api/me/summary", "GET", undefined, a.token))
    .json();
  assertEquals(summary, { todo: 1, "in-progress": 0, done: 1 });
  await request(f, `/api/tasks/${t.id}`, "DELETE", undefined, a.token);
  summary = await (await request(f, "/api/me/summary", "GET", undefined, a.token)).json();
  assertEquals(summary, { todo: 1, "in-progress": 0, done: 0 });
});
Deno.test("seed is idempotent and refuses production", async () => {
  await using f = await fixture();
  assertEquals(await seed(f.database, "test"), 20);
  assertEquals(await seed(f.database, "test"), 0);
  assertEquals(
    (await f.database.client.execute("SELECT count(*) AS n FROM tasks")).rows[0].n,
    20,
  );
  await assertRejects(() => seed(f.database, "production"), Error, "production");
});
Deno.test("JWT rejects tampered signatures, other secrets and missing claims", async () => {
  await using f = await fixture();
  const user = await account(f);
  const parts = user.token.split(".");
  parts[2] = (parts[2][0] === "a" ? "b" : "a") + parts[2].slice(1);
  await error(await request(f, "/api/tasks", "GET", undefined, parts.join(".")), 401);
  const other = await tokenService("independent-secret-of-at-least-thirty-two-characters")
    .sign(user.id);
  await error(await request(f, "/api/tasks", "GET", undefined, other), 401);
  const { SignJWT } = await import("jose");
  const missing = await new SignJWT({}).setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(f.secret));
  await error(await request(f, "/api/tasks", "GET", undefined, missing), 401);
});
Deno.test("admin route returns 401,403,200 and never returns password hashes", async () => {
  await using f = await fixture();
  const user = await account(f);
  await error(await request(f, "/api/admin/users"), 401);
  await error(await request(f, "/api/admin/users", "GET", undefined, user.token), 403);
  await f.database.db.update(users).set({ role: "admin" }).where(eq(users.id, user.id));
  const res = await request(f, "/auth/login", "POST", {
    email: user.email,
    password: "secret123",
  });
  const { token } = await res.json();
  const admin = await request(f, "/api/admin/users", "GET", undefined, token);
  assertEquals(admin.status, 200);
  const body = await admin.json();
  assertEquals(Object.keys(body[0]).sort(), ["email", "id", "role"]);
});
Deno.test("each request has one safe JSON log and a matching request id", async () => {
  await using f = await fixture();
  const res = await request(f, "/auth/login", "POST", {
    email: "missing@example.com",
    password: "secret123",
  });
  const body = await res.json();
  assertEquals(body.requestId, res.headers.get("x-request-id"));
  assertEquals(f.logs.length, 1);
  assertEquals(f.logs[0].requestId, body.requestId);
  assertEquals(f.logs[0].status, 401);
  assert(!JSON.stringify(f.logs).includes("secret123"));
  await f.app.request("/ws?token=sensitive-query-token");
  assert(!JSON.stringify(f.logs).includes("sensitive-query-token"));
});
Deno.test("healthz and readyz are public; failed database returns common 503", async () => {
  await using f = await fixture();
  assertEquals((await request(f, "/healthz")).status, 200);
  assertEquals((await request(f, "/readyz")).status, 200);
  f.database.client.close();
  await error(await request(f, "/readyz"), 503);
});
Deno.test("configuration refuses missing values, bad port and production development secret", () => {
  const base = {
    DATABASE_URL: "file:test.db",
    JWT_SECRET: crypto.randomUUID() + crypto.randomUUID(),
    APP_ENV: "test",
  };
  assertEquals(readConfig(base).POOL_SIZE, 3);
  for (
    const input of [{}, { ...base, PORT: "oops" }, {
      ...base,
      APP_ENV: "production",
      JWT_SECRET: "development-placeholder-is-deliberately-rejected",
    }, {
      ...base,
      DATABASE_URL: "libsql://test",
    }]
  ) {
    let failed = false;
    try {
      readConfig(input);
    } catch {
      failed = true;
    }
    assert(failed);
  }
});
Deno.test("login blocks the sixth attempt including correct credentials; window expires", async () => {
  let now = Date.now();
  await using f = await fixture({ now: () => now });
  const user = await account(f);
  for (let i = 0; i < 5; i++) {
    await error(
      await request(f, "/auth/login", "POST", {
        email: user.email,
        password: "wrong123",
      }),
      401,
    );
  }
  const blocked = await request(f, "/auth/login", "POST", {
    email: user.email,
    password: "secret123",
  });
  assertEquals(blocked.headers.get("retry-after"), "60");
  await error(blocked, 429);
  now += 60_000;
  assertEquals(
    (await request(f, "/auth/login", "POST", {
      email: user.email,
      password: "secret123",
    })).status,
    200,
  );
});
Deno.test("successful login clears earlier failures and other emails have independent limits", async () => {
  await using f = await fixture();
  const user = await account(f);
  for (let i = 0; i < 4; i++) {
    await request(f, "/auth/login", "POST", { email: user.email, password: "wrong123" });
  }
  assertEquals(
    (await request(f, "/auth/login", "POST", {
      email: user.email,
      password: "secret123",
    })).status,
    200,
  );
  for (let i = 0; i < 5; i++) {
    await request(f, "/auth/login", "POST", {
      email: "other@example.com",
      password: "wrong123",
    });
  }
  assertEquals(
    (await request(f, "/auth/login", "POST", {
      email: user.email,
      password: "secret123",
    })).status,
    200,
  );
});
Deno.test("cron purges old completion dates, preserves boundary/new/reopened tasks, reruns safely", async () => {
  await using f = await fixture();
  const user = await account(f);
  const now = Date.now(), cutoff = Math.floor(now / 1000) - 30 * 86400;
  await f.database.db.insert(tasks).values([
    { userId: user.id, title: "Old done", status: "done", completedAt: cutoff - 1 },
    { userId: user.id, title: "Boundary done", status: "done", completedAt: cutoff },
    { userId: user.id, title: "New done", status: "done", completedAt: cutoff + 1 },
    { userId: user.id, title: "Reopened", status: "todo", completedAt: cutoff - 10 },
  ]);
  assertEquals(
    await purgeOldDone(f.database, 30, {
      now,
      cache: f.cache,
      attachments: f.attachments,
    }),
    1,
  );
  assertEquals(await purgeOldDone(f.database, 30, { now }), 0);
  const titles = (await f.database.db.select().from(tasks)).map((t) => t.title);
  assert(!titles.includes("Old done"));
  assert(titles.includes("Boundary done"));
  assert(titles.includes("Reopened"));
});
Deno.test("completion time persists within done and clears on reopening", async () => {
  let now = Date.now();
  await using f = await fixture({ now: () => now });
  const user = await account(f);
  const t = await task(f, user.token);
  const put = async (
    status: string,
  ) => (await (await request(
    f,
    `/api/tasks/${t.id}`,
    "PUT",
    { title: "Timed", status },
    user.token,
  )).json());
  const first = await put("done");
  now += 5000;
  assertEquals((await put("done")).completedAt, first.completedAt);
  assertEquals((await put("todo")).completedAt, null);
  assert((await put("done")).completedAt > first.completedAt);
});
Deno.test("OpenAPI describes all HTTP endpoints, Bearer auth, failures and upload", async () => {
  await using f = await fixture();
  const res = await request(f, "/openapi.json");
  assertEquals(res.status, 200);
  const spec = await res.json();
  for (
    const path of [
      "/health",
      "/healthz",
      "/readyz",
      "/auth/register",
      "/auth/login",
      "/api/tasks",
      "/api/tasks/{id}",
      "/api/tasks/{id}/restore",
      "/api/tasks/{id}/attachment",
      "/api/me/summary",
      "/api/admin/users",
      "/ws",
    ]
  ) {
    assert(spec.paths[path], path);
  }
  assertEquals(spec.components.securitySchemes.Bearer.scheme, "bearer");
  assert(spec.paths["/api/tasks"].get.responses["401"]);
  assert(
    spec.paths["/api/tasks/{id}/attachment"].post.requestBody
      .content["multipart/form-data"],
  );
  assertEquals((await request(f, "/docs")).status, 200);
});
