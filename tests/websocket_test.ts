// Arif Mert Şengel — 2024501012
import { assert, assertEquals } from "@std/assert";
import { tokenService } from "../src/auth.ts";
import { account, error, fixture, request, task } from "./helpers.ts";
function opened(socket: WebSocket) {
  return new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve(), { once: true });
    socket.addEventListener(
      "error",
      () => reject(new Error("websocket connection failed")),
      { once: true },
    );
  });
}
function nextMessage(socket: WebSocket) {
  return new Promise<{ type: string; task: { id: number; title: string } }>(
    (resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("websocket message timeout")),
        3000,
      );
      socket.addEventListener("message", (event) => {
        clearTimeout(timer);
        resolve(JSON.parse(event.data));
      }, { once: true });
    },
  );
}
async function closed(socket: WebSocket) {
  if (socket.readyState === WebSocket.CLOSED) return;
  const done = new Promise<void>((resolve) =>
    socket.addEventListener("close", () => resolve(), { once: true })
  );
  socket.close();
  await done;
}
Deno.test("WebSocket rejects missing, bad and expired tokens with the common 401", async () => {
  await using f = await fixture();
  await error(await request(f, "/ws"), 401);
  await error(await request(f, "/ws?token=bad"), 401);
  const expired = await tokenService(f.secret).sign(1, "user", -1);
  await error(await request(f, `/ws?token=${expired}`), 401);
  const spec = await (await request(f, "/openapi.json")).json();
  assert(
    spec.paths["/ws"].get.parameters.some((p: { name: string; in: string }) =>
      p.name === "token" && p.in === "query"
    ),
  );
  assertEquals(spec.paths["/ws"].get.responses["101"].content, undefined);
});
Deno.test("two live clients of one user receive a change; another user's socket receives none", async () => {
  await using f = await fixture();
  const a = await account(f), b = await account(f, "b@example.com");
  const server = Deno.serve(
    { hostname: "127.0.0.1", port: 0, onListen: () => {} },
    f.app.fetch,
  );
  const base = `ws://127.0.0.1:${server.addr.port}/ws?token=`;
  const a1 = new WebSocket(base + a.token),
    a2 = new WebSocket(base + a.token),
    other = new WebSocket(base + b.token);
  try {
    await Promise.all([opened(a1), opened(a2), opened(other)]);
    let leaked = 0;
    other.addEventListener("message", () => leaked++);
    const first = nextMessage(a1), second = nextMessage(a2);
    const created = await task(f, a.token, "Live MIS233 task");
    const [one, two] = await Promise.all([first, second]);
    assertEquals(one, two);
    assertEquals(one.type, "created");
    assertEquals(one.task.id, created.id);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assertEquals(leaked, 0);
    assertEquals(f.live.count, 3);
  } finally {
    await Promise.all([closed(a1), closed(a2), closed(other)]);
    await server.shutdown();
  }
  assertEquals(f.live.count, 0);
});
