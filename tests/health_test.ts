// Arif Mert Şengel — 2024501012
import { assertEquals } from "@std/assert";
import { error, fixture } from "./helpers.ts";
Deno.test("GET /health is public and healthy", async () => {
  await using f = await fixture();
  const res = await f.app.request("/health");
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { ok: true });
});
Deno.test("unknown route uses the common error shape", async () => {
  await using f = await fixture();
  await error(await f.app.request("/missing"), 404);
});
