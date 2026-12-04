// Arif Mert Şengel — 2024501012
import { createRoute, OpenAPIHono, type RouteConfig, z } from "@hono/zod-openapi";
import type { Context, Handler } from "hono";
import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { and, asc, count, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Db } from "./db.ts";
import { cleanupJobs, tasks, users } from "./schema.ts";
import { drainCleanup } from "./jobs.ts";
import {
  checkLoginPassword,
  type Env,
  hashPassword,
  requireAuth,
  requireRole,
  tokenService,
} from "./auth.ts";
import { ApiError, failure, jsonBody, parse } from "./errors.ts";
import { Credentials, Id, NoQuery, TaskBody, TaskQuery, WsQuery } from "./validation.ts";
import { Pool } from "./pool.ts";
import type { TaskCache } from "./cache.ts";
import { Attachments } from "./files.ts";
import { LiveUpdates } from "./live.ts";
import { LoginLimit } from "./rate_limit.ts";

export type RequestLog = {
  method: string;
  path: string;
  status: number;
  ms: number;
  requestId: string;
  diagnostic?: { type: string; frames: string[] };
};
export type AppOptions = {
  secret?: string;
  now?: () => number;
  pool?: Pool<Db>;
  cache?: TaskCache;
  attachments?: Attachments;
  live?: LiveUpdates;
  log?: (entry: RequestLog) => void;
};
const ErrorSchema = z.object({
  error: z.string(),
  issues: z.array(z.object({
    path: z.array(z.union([z.string(), z.number()])),
    message: z.string(),
  })),
  requestId: z.string(),
});
const TaskSchema = z.object({
  id: z.number().int(),
  userId: z.number().int(),
  title: z.string(),
  status: z.enum(["todo", "in-progress", "done"]),
  priority: z.enum(["low", "medium", "high"]),
  createdAt: z.number().int(),
  dueDate: z.number().nullable(),
  deletedAt: z.number().nullable(),
  completedAt: z.number().nullable(),
  attachment: z.string().nullable(),
});
const json = (schema: z.ZodType) => ({ "application/json": { schema } });
const issues = (err: z.ZodError) =>
  err.issues.map((i) => ({
    path: i.path.map((p) => typeof p === "symbol" ? String(p) : p),
    message: i.message,
  }));
export function createApp(database: Db, options: AppOptions = {}) {
  const now = options.now ?? Date.now,
    tokens = tokenService(
      options.secret ?? (crypto.randomUUID() + crypto.randomUUID()),
      now,
    );
  // SQLite has one writer; do not block its event loop with overlapping upload transactions.
  const uploadWrites = new Pool([{}]);
  const files = options.attachments ?? new Attachments("./uploads");
  const live = options.live ?? new LiveUpdates(), limit = new LoginLimit(now);
  const app = new OpenAPIHono<Env>({
    defaultHook: (result, c) => {
      if (!result.success) {
        return failure(c, 400, "validation failed", issues(result.error));
      }
    },
  });
  app.use("*", async (c, next) => {
    const start = performance.now(), requestId = crypto.randomUUID();
    c.set("requestId", requestId);
    c.set("database", database);
    c.header("x-request-id", requestId);
    await next();
    const entry = {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - start),
      requestId,
      ...(c.get("diagnostic") ? { diagnostic: c.get("diagnostic") } : {}),
    };
    (options.log ?? ((line) => console.log(JSON.stringify(line))))(entry);
  });
  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return failure(
        c,
        err.status,
        err.status === 400 ? "invalid JSON body" : err.message,
      );
    }
    if (err instanceof z.ZodError) {
      return failure(c, 400, "validation failed", issues(err));
    }
    if (err instanceof ApiError) return failure(c, err.status, err.message);
    // Keep stack locations on the server, excluding messages that may contain SQL parameters.
    c.set("diagnostic", {
      type: err.name,
      frames: (err.stack ?? "").split("\n")
        .map((line) => line.trim()).filter((line) => line.startsWith("at ")).slice(0, 5),
    });
    return failure(c, 500, "internal error");
  });
  const add = (
    method: RouteConfig["method"],
    path: string,
    summary: string,
    handler: Handler<Env>,
    request?: RouteConfig["request"],
    success: z.ZodType = z.object({ ok: z.boolean() }),
    code = 200,
    errors: number[] = [400],
    secure = path.startsWith("/api/"),
  ) => {
    const responses: RouteConfig["responses"] = {
      [code]: { description: "Success", content: json(success) },
    };
    for (const status of new Set([...errors, 500, ...(secure ? [401] : [])])) {
      responses[status] = { description: `HTTP ${status}`, content: json(ErrorSchema) };
    }
    app.openapi(
      createRoute({
        method,
        path,
        summary,
        request,
        responses,
        ...(secure ? { security: [{ Bearer: [] }] } : {}),
      }),
      handler,
    );
  };
  const empty = { query: NoQuery };
  const byId = {
    params: z.object({ id: z.string().regex(/^[1-9]\d*$/) }),
    query: NoQuery,
  };
  const body = {
    body: { required: true, content: { "application/json": { schema: TaskBody } } },
  };
  const credentials = {
    query: NoQuery,
    body: { required: true, content: { "application/json": { schema: Credentials } } },
  };
  const own = (id: number, userId: number, deleted = false) =>
    and(
      eq(tasks.id, id),
      eq(tasks.userId, userId),
      deleted ? isNotNull(tasks.deletedAt) : isNull(tasks.deletedAt),
    );
  const changed = async (
    c: Context<Env>,
    userId: number,
    type: string,
    task: typeof tasks.$inferSelect,
  ) => {
    try {
      await options.cache?.invalidate(userId, task.id);
    } catch (err) {
      // TaskCache has marked this key dirty: later reads bypass it until recovery.
      c.set("diagnostic", {
        type: err instanceof Error ? err.name : "CacheError",
        frames: [],
      });
    }
    live.publish(userId, type, task);
  };
  add(
    "get",
    "/health",
    "Required public health check",
    (c) => c.json({ ok: true }),
    empty,
  );
  add("get", "/healthz", "Process liveness", (c) => c.json({ ok: true }), empty);
  add(
    "get",
    "/readyz",
    "Database readiness",
    async (c) => {
      try {
        await database.client.execute("SELECT 1");
        return c.json({ ready: true });
      } catch {
        return failure(c, 503, "database not ready");
      }
    },
    empty,
    z.object({ ready: z.boolean() }),
    200,
    [400, 503],
  );
  add(
    "post",
    "/auth/register",
    "Register a user and welcome task atomically",
    async (c) => {
      const input = parse(Credentials, await jsonBody(c));
      const passwordHash = await hashPassword(input.password);
      const user = await database.db.transaction(async (tx) => {
        const [created] = await tx.insert(users).values({
          email: input.email,
          passwordHash,
        })
          .onConflictDoNothing({ target: users.email }).returning({
            id: users.id,
            email: users.email,
          });
        if (!created) throw new ApiError(409, "email already registered");
        await tx.insert(tasks).values({
          userId: created.id,
          title: "Welcome to MIS233!",
        });
        return created;
      });
      return c.json(user, 201);
    },
    credentials,
    z.object({ id: z.number(), email: z.email() }),
    201,
    [400, 409],
  );
  add(
    "post",
    "/auth/login",
    "Log in with a one-hour JWT",
    async (c) => {
      const input = parse(Credentials, await jsonBody(c));
      const retry = limit.retryAfter(input.email);
      if (retry) {
        c.header("Retry-After", String(retry));
        throw new ApiError(429, "too many login attempts");
      }
      const [user] = await database.db.select().from(users).where(
        eq(users.email, input.email),
      );
      const validPassword = await checkLoginPassword(input.password, user?.passwordHash);
      if (!user || !validPassword) {
        limit.failed(input.email);
        throw new ApiError(401, "invalid email or password");
      }
      limit.clear(input.email);
      return c.json({ token: await tokens.sign(user.id, user.role) });
    },
    credentials,
    z.object({ token: z.string() }),
    200,
    [400, 401, 429],
  );

  app.use("/api/*", requireAuth(tokens));
  // Bound the multipart stream before parsing or taking a pool connection.
  app.use(
    "/api/tasks/:id/attachment",
    bodyLimit({
      maxSize: 1_050_000,
      onError: (c) => failure(c, 413, "multipart body too large"),
    }),
  );
  // Tasks borrow one connection for the entire request and always return it.
  app.use("/api/*", async (c, next) => {
    if (options.pool && /^\/api\/tasks(?:\/|$)/.test(c.req.path)) {
      await options.pool.use(async (db) => {
        c.set("database", db);
        await next();
      });
    } else await next();
  });
  app.use("/api/admin/*", requireRole("admin"));
  add(
    "get",
    "/api/admin/users",
    "List safe user fields (admin only)",
    async (c) => {
      return c.json(
        await database.db.select({ id: users.id, email: users.email, role: users.role })
          .from(users).orderBy(asc(users.id)),
      );
    },
    empty,
    z.array(
      z.object({ id: z.number(), email: z.string(), role: z.enum(["user", "admin"]) }),
    ),
    200,
    [400, 403],
  );
  add(
    "get",
    "/api/me/summary",
    "Count active tasks per status in one query",
    async (c) => {
      const rows = await database.db.select({ status: tasks.status, n: count() }).from(
        tasks,
      )
        .where(and(eq(tasks.userId, c.get("userId")), isNull(tasks.deletedAt))).groupBy(
          tasks.status,
        );
      const summary = { "todo": 0, "in-progress": 0, "done": 0 };
      for (const row of rows) summary[row.status] = row.n;
      return c.json(summary);
    },
    empty,
    z.object({ todo: z.number(), "in-progress": z.number(), done: z.number() }),
  );
  add(
    "post",
    "/api/tasks",
    "Create an owned task",
    async (c) => {
      const input = parse(TaskBody, await jsonBody(c));
      const [task] = await c.get("database").db.insert(tasks).values({
        ...input,
        userId: c.get("userId"),
        completedAt: input.status === "done" ? Math.floor(now() / 1000) : null,
      }).returning();
      await changed(c, c.get("userId"), "created", task);
      return c.json(task, 201);
    },
    { ...empty, ...body },
    TaskSchema,
    201,
  );
  add(
    "get",
    "/api/tasks",
    "List owned active tasks with pagination",
    async (c) => {
      const { page, limit, status } = parse(TaskQuery, c.req.query());
      const db = c.get("database").db;
      const where = and(
        eq(tasks.userId, c.get("userId")),
        isNull(tasks.deletedAt),
        status ? eq(tasks.status, status) : undefined,
      );
      const items = await db.select().from(tasks).where(where).orderBy(asc(tasks.id))
        .limit(limit).offset((page - 1) * limit);
      const [total] = await db.select({ n: count() }).from(tasks).where(where);
      return c.json({ items, page, limit, total: total.n });
    },
    { query: TaskQuery },
    z.object({
      items: z.array(TaskSchema),
      page: z.number(),
      limit: z.number(),
      total: z.number(),
    }),
  );
  add(
    "get",
    "/api/tasks/{id}",
    "Read an owned task (60-second cache)",
    async (c) => {
      const id = parse(Id, c.req.param("id")), userId = c.get("userId");
      const load = async () =>
        (await c.get("database").db.select().from(tasks).where(own(id, userId)))[0];
      const task = options.cache
        ? await options.cache.get(userId, id, load)
        : await load();
      if (!task) throw new ApiError(404, "not found");
      return c.json(task);
    },
    byId,
    TaskSchema,
    200,
    [400, 404],
  );
  add(
    "put",
    "/api/tasks/{id}",
    "Replace an owned task's editable fields",
    async (c) => {
      const id = parse(Id, c.req.param("id")), userId = c.get("userId");
      const input = parse(TaskBody, await jsonBody(c)),
        seconds = Math.floor(now() / 1000);
      const [task] = await c.get("database").db.update(tasks).set({
        ...input,
        dueDate: input.dueDate ?? null,
        completedAt: input.status === "done"
          ? sql`CASE WHEN status='done' THEN coalesce(completed_at,${seconds}) ELSE ${seconds} END`
          : null,
      }).where(own(id, userId)).returning();
      if (!task) throw new ApiError(404, "not found");
      await changed(c, userId, "updated", task);
      return c.json(task);
    },
    { ...byId, ...body },
    TaskSchema,
    200,
    [400, 404],
  );
  add(
    "delete",
    "/api/tasks/{id}",
    "Soft-delete an owned active task",
    async (c) => {
      const id = parse(Id, c.req.param("id")), userId = c.get("userId");
      const [task] = await c.get("database").db.update(tasks).set({
        deletedAt: Math.floor(now() / 1000),
      })
        .where(own(id, userId)).returning();
      if (!task) throw new ApiError(404, "not found");
      await changed(c, userId, "deleted", task);
      return c.json({ ok: true });
    },
    byId,
    z.object({ ok: z.boolean() }),
    200,
    [400, 404],
  );
  add(
    "post",
    "/api/tasks/{id}/restore",
    "Restore an owned deleted task",
    async (c) => {
      const id = parse(Id, c.req.param("id")), userId = c.get("userId");
      const [task] = await c.get("database").db.update(tasks).set({ deletedAt: null })
        .where(own(id, userId, true)).returning();
      if (!task) throw new ApiError(404, "not found");
      await changed(c, userId, "restored", task);
      return c.json(task);
    },
    byId,
    TaskSchema,
    200,
    [400, 404],
  );
  add(
    "post",
    "/api/tasks/{id}/attachment",
    "Upload a PNG/JPEG image up to 1 MB",
    async (c) => {
      const id = parse(Id, c.req.param("id")),
        userId = c.get("userId"),
        db = c.get("database").db;
      const [task] = await db.select().from(tasks).where(own(id, userId));
      if (!task) throw new ApiError(404, "not found");
      let form: Record<string, string | File | (string | File)[]>;
      try {
        form = await c.req.parseBody();
      } catch {
        throw new ApiError(400, "invalid multipart body");
      }
      const file = form.file;
      if (!(file instanceof File)) throw new ApiError(400, "file required");
      const name = await files.save(file);
      let updated: typeof task;
      try {
        updated = await uploadWrites.use(async () =>
          await db.transaction(async (tx) => {
            const [row] = await tx.update(tasks).set({ attachment: name }).where(
              and(
                own(id, userId),
                task.attachment
                  ? eq(tasks.attachment, task.attachment)
                  : isNull(tasks.attachment),
              ),
            ).returning();
            if (!row) {
              const exists = await tx.select({ id: tasks.id }).from(tasks).where(
                own(id, userId),
              );
              throw new ApiError(
                exists.length ? 409 : 404,
                exists.length ? "attachment changed; retry upload" : "not found",
              );
            }
            // Commit both metadata and retry references before touching the previous file.
            await tx.insert(cleanupJobs).values({
              taskId: id,
              userId,
              attachment: task.attachment,
              cachePending: options.cache !== undefined,
              filePending: task.attachment !== null,
            });
            return row;
          })
        );
      } catch (err) {
        await files.remove(name);
        throw err;
      }
      try {
        await changed(c, userId, "updated", updated);
      } finally {
        // Cleanup is best effort here; durable queue records survive failures for a later run.
        // Old-file deletion must not turn a committed replacement into a stale-cache 500.
        try {
          await drainCleanup(c.get("database"), {
            cache: options.cache,
            attachments: files,
          });
        } catch (err) {
          c.set("diagnostic", {
            type: err instanceof Error ? err.name : "CleanupError",
            frames: [],
          });
        }
      }
      return c.json(updated);
    },
    byId,
    TaskSchema,
    200,
    [400, 404, 409, 413, 415],
  );
  // A binary multipart schema is documentation-only: File validation is performed by parseBody + Attachments.
  app.openAPIRegistry.registerPath({
    method: "post",
    path: "/api/tasks/{id}/attachment",
    summary: "Attach a PNG/JPEG",
    security: [{ Bearer: [] }],
    request: {
      params: byId.params,
      body: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: z.object({
              file: z.string().openapi({ type: "string", format: "binary" }),
            }),
          },
        },
      },
    },
    responses: {
      200: { description: "Updated task", content: json(TaskSchema) },
      ...Object.fromEntries(
        [400, 401, 404, 409, 413, 415, 500].map(
          (code) => [code, { description: `HTTP ${code}`, content: json(ErrorSchema) }],
        ),
      ),
    },
  });
  add(
    "get",
    "/api/tasks/{id}/attachment",
    "Download an owned task's image",
    async (c) => {
      const id = parse(Id, c.req.param("id"));
      const [task] = await c.get("database").db.select().from(tasks).where(
        own(id, c.get("userId")),
      );
      if (!task?.attachment) throw new ApiError(404, "attachment not found");
      const bytes = await files.read(task.attachment);
      c.header(
        "content-type",
        task.attachment.endsWith(".png") ? "image/png" : "image/jpeg",
      );
      c.header("x-content-type-options", "nosniff");
      return c.body(bytes);
    },
    byId,
    z.string(),
    200,
    [400, 404],
  );
  app.openAPIRegistry.registerPath({
    method: "get",
    path: "/api/tasks/{id}/attachment",
    summary: "Download owned image bytes",
    security: [{ Bearer: [] }],
    request: byId,
    responses: {
      200: {
        description: "Image bytes",
        content: {
          "image/png": {
            schema: z.string().openapi({ type: "string", format: "binary" }),
          },
          "image/jpeg": {
            schema: z.string().openapi({ type: "string", format: "binary" }),
          },
        },
      },
      ...Object.fromEntries(
        [400, 401, 404, 500].map(
          (code) => [code, { description: `HTTP ${code}`, content: json(ErrorSchema) }],
        ),
      ),
    },
  });
  app.openapi(
    createRoute({
      method: "get",
      path: "/ws",
      summary: "Authenticated WebSocket upgrade",
      request: { query: WsQuery },
      responses: {
        101: {
          description:
            "WebSocket connection upgraded; subsequent JSON events have type and task fields",
        },
        ...Object.fromEntries(
          [400, 401, 500].map(
            (code) => [code, { description: `HTTP ${code}`, content: json(ErrorSchema) }],
          ),
        ),
      },
    }),
    async (c) => {
      const { token } = parse(WsQuery, c.req.query());
      const identity = await tokens.verify(token);
      if (!identity) throw new ApiError(401, "unauthorized");
      if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
        throw new ApiError(
          400,
          "websocket upgrade required",
        );
      }
      const { socket, response } = Deno.upgradeWebSocket(c.req.raw);
      socket.onopen = () => live.add(identity.userId, socket);
      return response;
    },
  );
  app.openAPIRegistry.registerComponent("securitySchemes", "Bearer", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT",
  });
  app.doc("/openapi.json", {
    openapi: "3.0.0",
    info: { title: "MIS233 Tasks API — Arif Mert Şengel", version: "1.0.0" },
  });
  app.get(
    "/docs",
    (c) =>
      c.html(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tasks API docs</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head>
    <body><div id="swagger-ui"></div><script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>SwaggerUIBundle({url:'/openapi.json',dom_id:'#swagger-ui',persistAuthorization:false})</script></body></html>`,
      ),
  );
  app.notFound((c) => failure(c, 404, "not found"));
  return app;
}
