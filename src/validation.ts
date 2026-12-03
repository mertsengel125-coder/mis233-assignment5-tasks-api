// Arif Mert Şengel — 2024501012
import { z } from "@hono/zod-openapi";
export const Status = z.enum(["todo", "in-progress", "done"]);
export const Priority = z.enum(["low", "medium", "high"]);
// Reject bcrypt's silent truncation, including multibyte UTF-8 passwords.
export const Password = z.string().min(8).max(72).refine(
  (value) => new TextEncoder().encode(value).length <= 72,
  { message: "password must be at most 72 UTF-8 bytes" },
);
export const Credentials = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: Password,
});
export const TaskBody = z.strictObject({
  title: z.string().trim().min(1).max(100),
  status: Status.default("todo"),
  priority: Priority.default("medium"),
  dueDate: z.number().int().nonnegative().max(253402300799).nullable().optional(),
});
export const TaskQuery = z.strictObject({
  page: z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: Status.optional(),
}).refine((q) => Number.isSafeInteger((q.page - 1) * q.limit), {
  message: "pagination offset is too large",
  path: ["page"],
});
export const Id = z.string().regex(/^[1-9]\d*$/).transform(Number)
  .pipe(z.number().int().positive().max(Number.MAX_SAFE_INTEGER));
export const NoQuery = z.strictObject({});

export const WsQuery = z.strictObject({ token: z.string().default("") });
