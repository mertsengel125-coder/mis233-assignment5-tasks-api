// Arif Mert Şengel — 2024501012
import bcrypt from "bcryptjs";
import { jwtVerify, SignJWT } from "jose";
import type { MiddlewareHandler } from "hono";
import type { Db } from "./db.ts";
import { failure } from "./errors.ts";
export type Role = "user" | "admin";
export type Identity = { userId: number; role: Role };
export type Diagnostic = { type: string; frames: string[] };
export type Env = {
  Variables: Identity & { requestId: string; database: Db; diagnostic?: Diagnostic };
};
export const hashPassword = (plain: string) => {
  if (new TextEncoder().encode(plain).length > 72) {
    throw new Error("password exceeds bcrypt byte limit");
  }
  return bcrypt.hash(plain, 10);
};
export const checkPassword = (plain: string, hash: string) =>
  new TextEncoder().encode(plain).length > 72
    ? Promise.resolve(false)
    : bcrypt.compare(plain, hash);
// Unknown emails still perform cost-10 bcrypt work; a fast missing-user branch leaks accounts.
const dummyPasswordHash = bcrypt.hash(crypto.randomUUID(), 10);
export async function checkLoginPassword(
  plain: string,
  hash: string | undefined,
  compare: typeof checkPassword = checkPassword,
) {
  const matches = await compare(plain, hash ?? await dummyPasswordHash);
  return hash !== undefined && matches;
}
export function tokenService(secret: string, now: () => number = Date.now) {
  const key = new TextEncoder().encode(secret);
  return {
    sign(userId: number, role: Role = "user", lifetime = 3600) {
      const seconds = Math.floor(now() / 1000);
      return new SignJWT({ role }).setProtectedHeader({ alg: "HS256", typ: "JWT" })
        .setSubject(String(userId)).setIssuedAt(seconds).setExpirationTime(
          seconds + lifetime,
        ).sign(key);
    },
    async verify(token: string): Promise<Identity | null> {
      try {
        const { payload } = await jwtVerify(token, key, {
          algorithms: ["HS256"],
          currentDate: new Date(now()),
        });
        if (
          !payload.sub || !/^[1-9]\d*$/.test(payload.sub) ||
          !Number.isSafeInteger(Number(payload.sub))
        ) return null;
        if (payload.role !== "user" && payload.role !== "admin") return null;
        if (typeof payload.exp !== "number" || typeof payload.iat !== "number") {
          return null;
        }
        return { userId: Number(payload.sub), role: payload.role };
      } catch {
        return null;
      }
    },
  };
}
export type Tokens = ReturnType<typeof tokenService>;
export const requireAuth =
  (tokens: Tokens): MiddlewareHandler<Env> => async (c, next) => {
    const match = /^Bearer ([^\s]+)$/i.exec(c.req.header("authorization") ?? "");
    const identity = match ? await tokens.verify(match[1]) : null;
    if (!identity) return failure(c, 401, "unauthorized");
    c.set("userId", identity.userId);
    c.set("role", identity.role);
    await next();
  };
export const requireRole =
  (...roles: Role[]): MiddlewareHandler<Env> => async (c, next) => {
    if (!c.get("userId")) return failure(c, 401, "unauthorized");
    if (!roles.includes(c.get("role"))) return failure(c, 403, "forbidden");
    await next();
  };
