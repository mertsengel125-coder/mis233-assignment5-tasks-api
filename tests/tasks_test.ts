// Arif Mert Şengel — 2024501012
import { assertEquals } from "@std/assert";
import { account, error, fixture, request, task } from "./helpers.ts";
Deno.test("create, read, update and delete a task", async () => {
  await using f = await fixture();
  const user = await account(f);
  const created = await task(f, user.token);
  assertEquals(created.userId, user.id);
  assertEquals(created.status, "todo");
  assertEquals(created.priority, "medium");
  assertEquals(typeof created.createdAt, "number");
  assertEquals(
    (await request(f, `/api/tasks/${created.id}`, "GET", undefined, user.token)).status,
    200,
  );
  const updated = await request(f, `/api/tasks/${created.id}`, "PUT", {
    title: "Revised",
    status: "done",
    priority: "high",
  }, user.token);
  assertEquals(updated.status, 200);
  assertEquals((await updated.json()).status, "done");
  const deleted = await request(
    f,
    `/api/tasks/${created.id}`,
    "DELETE",
    undefined,
    user.token,
  );
  assertEquals(await deleted.json(), { ok: true });
  await error(
    await request(f, `/api/tasks/${created.id}`, "GET", undefined, user.token),
    404,
  );
});
Deno.test("another user cannot read, change, delete or list the owner's task", async () => {
  await using f = await fixture();
  const a = await account(f);
  const b = await account(f, "b@example.com");
  const created = await task(f, a.token, "Private");
  for (const method of ["GET", "PUT", "DELETE"]) {
    await error(
      await request(
        f,
        `/api/tasks/${created.id}`,
        method,
        method === "PUT" ? { title: "Stolen" } : undefined,
        b.token,
      ),
      404,
    );
  }
  const original = await request(
    f,
    `/api/tasks/${created.id}`,
    "GET",
    undefined,
    a.token,
  );
  assertEquals((await original.json()).title, "Private");
  const list = await request(f, "/api/tasks", "GET", undefined, b.token);
  assertEquals((await list.json()).total, 1);
});
for (
  const body of [
    {},
    { title: "" },
    { title: "   " },
    { title: "x".repeat(101) },
    { title: "Valid", status: "closed" },
    { title: "Valid", priority: "urgent" },
    { title: "Valid", userId: 999 },
  ]
) {
  Deno.test(`bad task body is 400: ${JSON.stringify(body)}`, async () => {
    await using f = await fixture();
    const user = await account(f);
    await error(await request(f, "/api/tasks", "POST", body, user.token), 400);
  });
}
Deno.test("pagination is ordered and status-filtered totals use the same owner filter", async () => {
  await using f = await fixture();
  const user = await account(f);
  // Keep the account's welcome task and add two: exactly three rows.
  const created =
    (await (await request(f, "/api/tasks", "GET", undefined, user.token)).json())
      .items as { id: number }[];
  for (const title of ["Second", "Third"]) {
    created.push(await task(f, user.token, title));
  }
  const page =
    await (await request(f, "/api/tasks?page=2&limit=2", "GET", undefined, user.token))
      .json();
  assertEquals(page.items.map((t: { id: number }) => t.id), [created[2].id]);
  assertEquals({ page: page.page, limit: page.limit, total: page.total }, {
    page: 2,
    limit: 2,
    total: 3,
  });
  await request(f, `/api/tasks/${created[0].id}`, "PUT", {
    title: "First",
    status: "done",
  }, user.token);
  const done =
    await (await request(f, "/api/tasks?status=done", "GET", undefined, user.token))
      .json();
  assertEquals(done.total, 1);
  assertEquals(done.items.length, 1);
  const empty =
    await (await request(f, "/api/tasks?page=99", "GET", undefined, user.token)).json();
  assertEquals(empty.items, []);
});
for (
  const query of [
    "page=0",
    "page=-1",
    "page=1.5",
    "page=abc",
    "limit=0",
    "limit=101",
    "limit=",
    "status=nope",
    "surprise=1",
  ]
) {
  Deno.test(`bad task query is 400: ${query}`, async () => {
    await using f = await fixture();
    const user = await account(f);
    await error(
      await request(f, `/api/tasks?${query}`, "GET", undefined, user.token),
      400,
    );
  });
}
Deno.test("SQL-like titles stay data and do not modify the schema", async () => {
  await using f = await fixture();
  const user = await account(f);
  const title = "'); DROP TABLE tasks; --";
  const created = await task(f, user.token, title);
  assertEquals(created.title, title);
  assertEquals((await task(f, user.token, "Still works")).title, "Still works");
});
Deno.test("invalid ids are 400 and missing positive ids are 404", async () => {
  await using f = await fixture();
  const user = await account(f);
  for (const id of ["abc", "-1", "0", "1.2"]) {
    await error(await request(f, `/api/tasks/${id}`, "GET", undefined, user.token), 400);
  }
  await error(await request(f, "/api/tasks/999999", "GET", undefined, user.token), 404);
});
Deno.test("new account lists its welcome task with documented defaults", async () => {
  await using f = await fixture();
  const user = await account(f);
  const res = await request(f, "/api/tasks", "GET", undefined, user.token);
  const body = await res.json();
  assertEquals(body.items.length, 1);
  assertEquals(body.items[0].title, "Welcome to MIS233!");
  assertEquals({ page: body.page, limit: body.limit, total: body.total }, {
    page: 1,
    limit: 20,
    total: 1,
  });
});
