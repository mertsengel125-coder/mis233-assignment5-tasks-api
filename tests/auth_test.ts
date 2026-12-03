// Arif Mert Şengel — 2024501012
import { assert, assertEquals, assertNotEquals } from "@std/assert";
import { account, error, fixture, request } from "./helpers.ts";
import { checkPassword, tokenService } from "../src/auth.ts";

Deno.test("registration normalizes email, returns safe fields and stores bcrypt", async () => {
  await using f = await fixture();
  const res = await request(f, "/auth/register", "POST", {
    email: " A@Example.com ",
    password: "secret123",
  });
  assertEquals(res.status, 201);
  const body = await res.json();
  assertEquals(Object.keys(body).sort(), ["email", "id"]);
  assertEquals(body.email, "a@example.com");
  const rows = await f.database.client.execute("SELECT password_hash FROM users");
  const hash = String(rows.rows[0].password_hash);
  assertNotEquals(hash, "secret123");
  assert(await checkPassword("secret123", hash));
});
Deno.test("duplicate registration is 409 including normalized email", async () => {
  await using f = await fixture();
  await account(f);
  await error(
    await request(f, "/auth/register", "POST", {
      email: "A@example.com",
      password: "secret123",
    }),
    409,
  );
});
for (
  const body of [
    { email: "bad", password: "secret123" },
    { email: "a@example.com", password: "short" },
    { email: "a@example.com" },
    { email: "a@example.com", password: "secret123", role: "admin" },
  ]
) {
  Deno.test(`invalid registration is 400: ${JSON.stringify(body)}`, async () => {
    await using f = await fixture();
    await error(await request(f, "/auth/register", "POST", body), 400);
  });
}
Deno.test("login returns a usable token", async () => {
  await using f = await fixture();
  const user = await account(f);
  assert(user.token.length > 20);
  assertEquals(
    (await request(f, "/api/tasks", "GET", undefined, user.token)).status,
    200,
  );
});
Deno.test("wrong password and unknown email have identical 401 errors", async () => {
  await using f = await fixture();
  await account(f);
  const a = await error(
    await request(f, "/auth/login", "POST", {
      email: "a@example.com",
      password: "wrong123",
    }),
    401,
  );
  const b = await error(
    await request(f, "/auth/login", "POST", {
      email: "missing@example.com",
      password: "wrong123",
    }),
    401,
  );
  assertEquals(a.error, b.error);
  assertEquals(a.issues, b.issues);
});
Deno.test("malformed JSON returns a common 400 error", async () => {
  await using f = await fixture();
  await error(
    await f.app.request("/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    }),
    400,
  );
});
for (const authorization of ["", "Bearer unknown", "Basic abc", "Bearer a b"]) {
  Deno.test(`bad authorization is 401: ${authorization || "missing"}`, async () => {
    await using f = await fixture();
    await error(await f.app.request("/api/tasks", { headers: { authorization } }), 401);
  });
}
Deno.test("expired JWT cannot authorize a request", async () => {
  await using f = await fixture();
  const user = await account(f);
  const expired = await tokenService(
    "development-only-secret-not-for-production-2024501012",
  ).sign(user.id, "user", -1);
  await error(await request(f, "/api/tasks", "GET", undefined, expired), 401);
});
