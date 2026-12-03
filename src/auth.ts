// Arif Mert Şengel — 2024501012
import bcrypt from "bcryptjs";
import type { Db } from "./db.ts";
import type { MiddlewareHandler } from "hono";
import { failure } from "./errors.ts";
export type Env = { Variables: { userId: number } };
export const hashPassword = (plain: string) => bcrypt.hash(plain, 10);
export const checkPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);
export async function createSession(db: Db, userId: number): Promise<string> {
  const token = crypto.randomUUID();
  await db.client.execute({
    sql:
      "INSERT INTO sessions (token,user_id,expires_at) VALUES (?,?,strftime('%s','now')+3600)",
    args: [token, userId],
  });
  return token;
}
export async function userIdFromToken(db: Db, token: string): Promise<number | null> {
  const res = await db.client.execute({
    sql: "SELECT user_id FROM sessions WHERE token=? AND expires_at>strftime('%s','now')",
    args: [token],
  });
  const id = res.rows[0]?.user_id;
  return id === undefined ? null : Number(id);
}
export const requireAuth = (db: Db): MiddlewareHandler<Env> => async (c, next) => {
  const match = /^Bearer ([^\s]+)$/i.exec(c.req.header("authorization") ?? "");
  const userId = match ? await userIdFromToken(db, match[1]) : null;
  if (userId === null) return failure(c, 401, "unauthorized");
  c.set("userId", userId);
  await next();
};
