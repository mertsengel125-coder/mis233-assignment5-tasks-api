// Arif Mert Şengel — 2024501012
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
export class ApiError extends Error {
  constructor(public status: ContentfulStatusCode, message: string) {
    super(message);
  }
}
export function failure(
  c: Context,
  status: ContentfulStatusCode,
  error: string,
  issues: { path: (string | number)[]; message: string }[] = [],
) {
  return c.json({ error, issues, requestId: c.get("requestId") ?? "unassigned" }, status);
}
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  return schema.parse(input);
}
export async function jsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new ApiError(400, "invalid JSON body");
  }
}
