// Arif Mert Şengel — 2024501012
import { z } from "zod";
import { Password } from "./validation.ts";
const Schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(8000),
  DATABASE_URL: z.string().min(1).regex(/^(file:|libsql:\/\/|https?:\/\/)/),
  DATABASE_AUTH_TOKEN: z.string().optional(),
  JWT_SECRET: z.string().min(32),
  DEMO_PASSWORD: Password.optional(),
  APP_ENV: z.enum(["development", "test", "production"]).default("development"),
  POOL_SIZE: z.coerce.number().int().min(1).max(10).default(3),
  UPLOAD_DIR: z.string().min(1).default("./uploads"),
  KV_PATH: z.string().min(1).default("./cache.sqlite"),
  CRON_ENABLED: z.enum(["true", "false"]).default("true"),
  CRON_SCHEDULE: z.string().default("0 3 * * *"),
}).superRefine((v, ctx) => {
  if (
    v.APP_ENV === "production" &&
    /development|change-me|dev-secret|replace|generate|set_in_environment/i.test(
      v.JWT_SECRET,
    )
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["JWT_SECRET"],
      message: "production requires an independent random secret",
    });
  }
  if (!v.DATABASE_URL.startsWith("file:") && !v.DATABASE_AUTH_TOKEN) {
    ctx.addIssue({
      code: "custom",
      path: ["DATABASE_AUTH_TOKEN"],
      message: "remote database token is required",
    });
  }
});
export type Config = z.infer<typeof Schema>;
export function readConfig(env: Record<string, string | undefined>): Config {
  const result = Schema.safeParse(env);
  if (!result.success) {
    throw new Error(
      "Invalid configuration: " +
        result.error.issues.map((i) => i.path.join(".") + ": " + i.message).join("; "),
    );
  }
  return result.data;
}
