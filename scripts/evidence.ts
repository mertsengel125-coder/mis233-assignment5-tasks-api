// Arif Mert Şengel — 2024501012
/** Real curl traffic against an isolated temporary HTTP server; never touches the user's DB. */
import { fixture } from "../tests/helpers.ts";
import { seed } from "./seed.ts";
import { assertEquals } from "@std/assert";
await using f = await fixture();
const demoPassword = crypto.randomUUID();
const evidencePassword = crypto.randomUUID();
await seed(f.database, "test", demoPassword);
const server = Deno.serve(
  { hostname: "127.0.0.1", port: 0, onListen: () => {} },
  f.app.fetch,
);
const base = `http://127.0.0.1:${server.addr.port}`;
const sanitize = (text: string) =>
  text
    .replace(/("password"\s*:\s*")[^"]+("\s*)/g, "$1[REDACTED_DEMO_PASSWORD]$2")
    .replace(/("token"\s*:\s*")[^"]+("\s*)/g, "$1[REDACTED_TEMPORARY_TOKEN]$2");
const blocks = [
  "# Final API: real curl evidence",
  "Arif Mert Şengel — 2024501012",
  "",
  `Captured: ${
    new Date().toISOString()
  }. Disposable test database. Token and password values are deliberately redacted; statuses and non-secret output are unchanged.`,
];
const shell = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
async function curl(
  path: string,
  method = "GET",
  body?: unknown,
  token?: string,
  expected = 200,
  extra: string[] = [],
) {
  const args = ["--silent", "--show-error", "-i", "-X", method, base + path];
  if (body !== undefined) {
    args.push("-H", "content-type: application/json", "-d", JSON.stringify(body));
  }
  if (token) args.push("-H", `Authorization: Bearer ${token}`);
  args.push(...extra);
  const result = await new Deno.Command("curl", { args }).output();
  if (!result.success) throw new Error(new TextDecoder().decode(result.stderr));
  const output = new TextDecoder().decode(result.stdout);
  const split = output.indexOf("\r\n\r\n"),
    headers = output.slice(0, split),
    text = output.slice(split + 4);
  const status = Number(headers.split(" ")[1]);
  assertEquals(status, expected);
  const shown = args.map((x) => sanitize(token ? x.replace(token, "$TOKEN") : x)).map((
    x,
  ) => x.includes("$TOKEN") ? `"${x}"` : shell(x)).join(
    " ",
  );
  blocks.push(
    "",
    `## ${method} ${path}`,
    "",
    "```sh",
    `curl ${shown}`,
    "```",
    "",
    "```text",
    sanitize(output.trim()),
    "```",
  );
  return JSON.parse(text);
}
try {
  await curl("/health");
  await curl("/healthz");
  await curl("/readyz");
  await curl(
    "/auth/register",
    "POST",
    { email: "evidence@example.com", password: evidencePassword },
    undefined,
    201,
  );
  const login = await curl("/auth/login", "POST", {
    email: "evidence@example.com",
    password: evidencePassword,
  });
  const token = login.token as string;
  const created = await curl(
    "/api/tasks",
    "POST",
    { title: "Finish MIS233 evidence", dueDate: 1796428800 },
    token,
    201,
  );
  const id = Number(created.id);
  await curl("/api/tasks?page=1&limit=2", "GET", undefined, token);
  await curl(`/api/tasks/${id}`, "GET", undefined, token);
  await curl(`/api/tasks/${id}`, "PUT", {
    title: "Finish MIS233 evidence",
    status: "done",
    priority: "high",
  }, token);
  await curl("/api/me/summary", "GET", undefined, token);
  await curl(`/api/tasks/${id}`, "DELETE", undefined, token);
  await curl(`/api/tasks/${id}`, "GET", undefined, token, 404);
  await curl(`/api/tasks/${id}/restore`, "POST", undefined, token);
  const png = Uint8Array.from(
    atob(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0ioAAAAASUVORK5CYII=",
    ),
    (c) => c.charCodeAt(0),
  );
  const source = `${f.dir}/sample.png`;
  await Deno.writeFile(source, png);
  await curl(`/api/tasks/${id}/attachment`, "POST", undefined, token, 200, [
    "-F",
    `file=@${source};type=image/png`,
  ]);
  const target = `${f.dir}/download.png`;
  const download = await new Deno.Command("curl", {
    args: [
      "-sS",
      "-o",
      target,
      "-w",
      "%{http_code} %{size_download}",
      base + `/api/tasks/${id}/attachment`,
      "-H",
      `Authorization: Bearer ${token}`,
    ],
  }).output();
  const bytes = await Deno.readFile(target);
  assertEquals(bytes, png);
  blocks.push(
    "",
    "## GET attachment: exact binary round-trip",
    "",
    "```sh",
    `curl -sS -o download.png -w '%{http_code} %{size_download}' '${base}/api/tasks/${id}/attachment' -H "Authorization: Bearer $TOKEN"`,
    "```",
    "```text",
    new TextDecoder().decode(download.stdout),
    "bytes identical to uploaded PNG: true",
    "```",
  );
  const admin = await curl("/auth/login", "POST", {
    email: "admin@demo.example",
    password: demoPassword,
  });
  await curl("/api/admin/users", "GET", undefined, admin.token);
  await curl("/api/tasks?limit=101", "GET", undefined, token, 400);
  await curl("/api/admin/users", "GET", undefined, token, 403);
  await curl("/missing", "GET", undefined, undefined, 404);
  const openapi = await fetch(base + "/openapi.json");
  assertEquals(openapi.status, 200);
  await Deno.mkdir("evidence", { recursive: true });
  await Deno.writeTextFile(
    "evidence/openapi.json",
    JSON.stringify(await openapi.json(), null, 2) + "\n",
  );
  await Deno.writeTextFile("evidence/curl.md", blocks.join("\n") + "\n");
  await Deno.writeTextFile(
    "evidence/requests.jsonl",
    f.logs.map((x) => JSON.stringify(x)).join("\n") + "\n",
  );
  console.log(
    `Captured ${f.logs.length} real HTTP requests; upload/download bytes matched.`,
  );
} finally {
  await server.shutdown();
}
