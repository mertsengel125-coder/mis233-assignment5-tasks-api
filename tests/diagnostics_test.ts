// Arif Mert Şengel — 2024501012
import { assert, assertEquals } from "@std/assert";
import { account, error, fixture, request } from "./helpers.ts";
Deno.test("unexpected 500 has safe server diagnostics in exactly one correlated access log", async () => {
  await using f = await fixture();
  await f.database.client.execute(
    "CREATE TRIGGER fail_registration BEFORE INSERT ON users BEGIN SELECT RAISE(ABORT,'SENSITIVE_MESSAGE_SENTINEL'); END",
  );
  const res = await request(f, "/auth/register", "POST", {
    email: "fail@example.com",
    password: crypto.randomUUID(),
  });
  const body = await error(res, 500);
  assertEquals(f.logs.length, 1);
  assertEquals(f.logs[0].requestId, body.requestId);
  assert(f.logs[0].diagnostic?.type);
  assert(f.logs[0].diagnostic?.frames.every((frame) => frame.startsWith("at ")));
  assert(!JSON.stringify(f.logs).includes("SENSITIVE_MESSAGE_SENTINEL"));
  assertEquals(body.diagnostic, undefined);
});
Deno.test("oversized multipart stream is rejected before attachment parsing", async () => {
  await using f = await fixture();
  const user = await account(f);
  const res = await f.app.request("/api/tasks/1/attachment", {
    method: "POST",
    headers: {
      authorization: `Bearer ${user.token}`,
      "content-type": "multipart/form-data; boundary=limit",
    },
    body: new Uint8Array(1_050_001),
  });
  await error(res, 413);
  assertEquals(f.pool.stats.active, 0);
});
