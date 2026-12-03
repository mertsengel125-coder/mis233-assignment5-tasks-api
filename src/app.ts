// Arif Mert Şengel — 2024501012
import { Hono } from "hono";
import { and, asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db.ts";
import { tasks, users } from "./schema.ts";
import {
  checkPassword,
  createSession,
  type Env,
  hashPassword,
  requireAuth,
} from "./auth.ts";
import { ApiError, failure, jsonBody, parse } from "./errors.ts";
import { Credentials, Id, NoQuery, TaskBody, TaskQuery } from "./validation.ts";

export function createApp(database: Db) {
  const { db } = database;
  const app = new Hono<Env>();
  const own = (id: number, userId: number) =>
    and(eq(tasks.id, id), eq(tasks.userId, userId));
  app.onError((err, c) => {
    if (err instanceof z.ZodError) {
      return failure(
        c,
        400,
        "validation failed",
        err.issues.map((i) => ({
          path: i.path.map((p) => typeof p === "symbol" ? String(p) : p),
          message: i.message,
        })),
      );
    }
    if (err instanceof ApiError) return failure(c, err.status, err.message);
    console.error(JSON.stringify({ event: "internal_error", name: err.name }));
    return failure(c, 500, "internal error");
  });
  app.get("/health", (c) => c.json({ ok: true }));
  app.post("/auth/register", async (c) => {
    parse(NoQuery, c.req.query());
    const body = parse(Credentials, await jsonBody(c));
    const existing = await db.select({ id: users.id }).from(users).where(
      eq(users.email, body.email),
    );
    if (existing.length) throw new ApiError(409, "email already registered");
    const passwordHash = await hashPassword(body.password);
    const [user] = await db.insert(users).values({ email: body.email, passwordHash })
      .onConflictDoNothing({ target: users.email }).returning({
        id: users.id,
        email: users.email,
      });
    if (!user) throw new ApiError(409, "email already registered");
    return c.json(user, 201);
  });
  app.post("/auth/login", async (c) => {
    parse(NoQuery, c.req.query());
    const body = parse(Credentials, await jsonBody(c));
    const [user] = await db.select().from(users).where(eq(users.email, body.email));
    if (!user || !await checkPassword(body.password, user.passwordHash)) {
      throw new ApiError(401, "invalid email or password");
    }
    return c.json({ token: await createSession(database, user.id) });
  });
  app.use("/api/*", requireAuth(database));
  app.post("/api/tasks", async (c) => {
    parse(NoQuery, c.req.query());
    const body = parse(TaskBody, await jsonBody(c));
    const [task] = await db.insert(tasks).values({ ...body, userId: c.get("userId") })
      .returning();
    return c.json(task, 201);
  });
  app.get("/api/tasks", async (c) => {
    const { page, limit, status } = parse(TaskQuery, c.req.query());
    const where = and(
      eq(tasks.userId, c.get("userId")),
      status ? eq(tasks.status, status) : undefined,
    );
    const items = await db.select().from(tasks).where(where).orderBy(asc(tasks.id))
      .limit(limit).offset((page - 1) * limit);
    const [result] = await db.select({ total: count() }).from(tasks).where(where);
    return c.json({ items, page, limit, total: result.total });
  });
  app.get("/api/tasks/:id", async (c) => {
    parse(NoQuery, c.req.query());
    const id = parse(Id, c.req.param("id"));
    const [task] = await db.select().from(tasks).where(own(id, c.get("userId")));
    if (!task) throw new ApiError(404, "not found");
    return c.json(task);
  });
  app.put("/api/tasks/:id", async (c) => {
    parse(NoQuery, c.req.query());
    const id = parse(Id, c.req.param("id"));
    const body = parse(TaskBody, await jsonBody(c));
    const [task] = await db.update(tasks).set(body).where(own(id, c.get("userId")))
      .returning();
    if (!task) throw new ApiError(404, "not found");
    return c.json(task);
  });
  app.delete("/api/tasks/:id", async (c) => {
    parse(NoQuery, c.req.query());
    const id = parse(Id, c.req.param("id"));
    const deleted = await db.delete(tasks).where(own(id, c.get("userId"))).returning({
      id: tasks.id,
    });
    if (!deleted.length) throw new ApiError(404, "not found");
    return c.json({ ok: true });
  });
  app.notFound((c) => failure(c, 404, "not found"));
  return app;
}
