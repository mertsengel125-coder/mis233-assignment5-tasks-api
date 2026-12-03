// Arif Mert Şengel — 2024501012
import { assert, assertEquals, assertRejects } from "@std/assert";
import { checkPassword, hashPassword } from "../src/auth.ts";
import { Attachments } from "../src/files.ts";
import { setup } from "../scripts/setup.ts";
import { account, error, fixture, request, task } from "./helpers.ts";

for (
  const [kind, boundary, overlong] of [
    ["ASCII", "a".repeat(72), "a".repeat(73)],
    ["multibyte UTF-8", "ü".repeat(36), "ü".repeat(37)],
  ] as const
) {
  Deno.test(`${kind} passwords accept exactly 72 bytes and reject longer input`, async () => {
    await using f = await fixture();
    assertEquals(new TextEncoder().encode(boundary).length, 72);
    const email = "boundary@example.com";
    assertEquals(
      (await request(f, "/auth/register", "POST", { email, password: boundary })).status,
      201,
    );
    assertEquals(
      (await request(f, "/auth/login", "POST", { email, password: boundary })).status,
      200,
    );
    await error(
      await request(f, "/auth/register", "POST", {
        email: "too-long@example.com",
        password: overlong,
      }),
      400,
    );
    await error(
      await request(f, "/auth/login", "POST", { email, password: overlong }),
      400,
    );
  });
}

Deno.test("password helpers never authenticate by silently truncating an overlong candidate", async () => {
  const boundary = "x".repeat(72);
  const hash = await hashPassword(boundary);
  assert(await checkPassword(boundary, hash));
  assertEquals(await checkPassword(boundary + "different suffix", hash), false);
  assertEquals(await checkPassword("y" + boundary.slice(1), hash), false);
  await assertRejects(
    async () => await hashPassword(boundary + "extra"),
    Error,
    "byte limit",
  );
});

/** Release two saves together only after both requests have already read the old row. */
class OverlappingAttachments extends Attachments {
  #barrier?: {
    gate: Promise<void>;
    release: () => void;
    arrivals: number;
    timer: ReturnType<typeof setTimeout>;
  };
  beginOverlap() {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => release = resolve);
    // A regression must fail assertions rather than leave an indefinitely blocked test.
    const timer = setTimeout(release, 3000);
    this.#barrier = { gate, release, arrivals: 0, timer };
  }
  endOverlap() {
    if (this.#barrier) {
      clearTimeout(this.#barrier.timer);
      this.#barrier.release();
      this.#barrier = undefined;
    }
  }
  override async save(file: File): Promise<string> {
    const name = await super.save(file);
    const barrier = this.#barrier;
    if (barrier) {
      if (++barrier.arrivals === 2) {
        clearTimeout(barrier.timer);
        barrier.release();
      }
      await barrier.gate;
    }
    return name;
  }
}

Deno.test("overlapping attachment replacements keep one winner and clean the losing file", async () => {
  const dir = await Deno.makeTempDir({ prefix: "tasks-overlapping-uploads-" });
  const storage = new OverlappingAttachments(dir);
  try {
    await using f = await fixture({ attachments: storage });
    const user = await account(f);
    const created = await task(f, user.token);
    const png = Uint8Array.from(
      atob(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII=",
      ),
      (c) => c.charCodeAt(0),
    );
    const upload = () => {
      const form = new FormData();
      form.append("file", new File([png], "replacement.png", { type: "image/png" }));
      return f.app.request(`/api/tasks/${created.id}/attachment`, {
        method: "POST",
        headers: { authorization: `Bearer ${user.token}` },
        body: form,
      });
    };
    const initial = await upload();
    assertEquals(initial.status, 200);
    const initialName = (await initial.json()).attachment;
    storage.beginOverlap();
    const responses = await Promise.all([upload(), upload()]);
    storage.endOverlap();
    assertEquals(responses.map((res) => res.status).sort(), [200, 409]);
    const loser = responses.find((res) => res.status === 409)!;
    await error(loser, 409);
    const winner = await responses.find((res) => res.status === 200)!.json();
    const row = await (await request(
      f,
      `/api/tasks/${created.id}`,
      "GET",
      undefined,
      user.token,
    )).json();
    assertEquals(row.attachment, winner.attachment);
    assert(row.attachment !== initialName);
    const remaining = [];
    for await (const entry of Deno.readDir(dir)) remaining.push(entry.name);
    assertEquals(remaining, [row.attachment]);
    assertEquals(await storage.read(row.attachment), png);
  } finally {
    storage.endOverlap();
    await Deno.remove(dir, { recursive: true });
  }
});

Deno.test("setup creates independent random local credentials and preserves them on a rerun", async () => {
  const dir = await Deno.makeTempDir({ prefix: "tasks-setup-generation-" });
  try {
    const template = `${dir}/template.env`;
    const target = `${dir}/local.env`;
    await Deno.writeTextFile(
      template,
      "PORT=8123\nJWT_SECRET=GENERATE_WITH_DENO_TASK_SETUP\nDEMO_PASSWORD=GENERATE_WITH_DENO_TASK_SETUP\n",
    );
    await setup(target, template);
    const first = await Deno.readTextFile(target);
    const jwt = /^JWT_SECRET=(.+)$/m.exec(first)?.[1];
    const password = /^DEMO_PASSWORD=(.+)$/m.exec(first)?.[1];
    assert(jwt !== undefined && /^[0-9a-f]{64}$/.test(jwt));
    assert(password !== undefined && /^[0-9a-f]{64}$/.test(password));
    assert(jwt !== password, "credential generators should produce independent values");
    assert(first.includes("PORT=8123"));
    await setup(target, template);
    assert(
      first === await Deno.readTextFile(target),
      "rerun replaced generated credentials",
    );
    if (Deno.build.os !== "windows") {
      assertEquals((await Deno.stat(target)).mode! & 0o777, 0o600);
    }
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});

Deno.test("setup preserves independently supplied credentials and unrelated settings", async () => {
  const dir = await Deno.makeTempDir({ prefix: "tasks-setup-preservation-" });
  try {
    const target = `${dir}/local.env`;
    const jwt = crypto.randomUUID().replaceAll("-", "") +
      crypto.randomUUID().replaceAll("-", "");
    const password = crypto.randomUUID();
    const original = `JWT_SECRET=${jwt}\nDEMO_PASSWORD=${password}\nKEEP_ME=unchanged\n`;
    await Deno.writeTextFile(target, original);
    await setup(target, `${dir}/unused-missing-template.env`);
    assert(
      original === await Deno.readTextFile(target),
      "setup changed independently supplied credentials or unrelated settings",
    );
  } finally {
    await Deno.remove(dir, { recursive: true });
  }
});
