// Arif Mert Şengel — 2024501012
import { count, eq } from "drizzle-orm";
import type { Db } from "../src/db.ts";
import { configureDb, createDb, migrate } from "../src/db.ts";
import { readConfig } from "../src/config.ts";
import { hashPassword } from "../src/auth.ts";
import { tasks, users } from "../src/schema.ts";
export async function seed(
  database: Db,
  environment: string,
  password: string = crypto.randomUUID(),
) {
  if (environment === "production") throw new Error("Seed refuses APP_ENV=production");
  let added = 0;
  const passwordHash = await hashPassword(password);
  await database.db.transaction(async (tx) => {
    for (
      const [email, role] of [["admin@demo.example", "admin"], [
        "student@demo.example",
        "user",
      ]] as const
    ) {
      await tx.insert(users).values({ email, role, passwordHash }).onConflictDoNothing({
        target: users.email,
      });
      const [user] = await tx.select().from(users).where(eq(users.email, email));
      const [existing] = await tx.select({ n: count() }).from(tasks).where(
        eq(tasks.userId, user.id),
      );
      if (existing.n) continue;
      const rows = Array.from({ length: 10 }, (_, i) => ({
        userId: user.id,
        title: `MIS233 demo task ${i + 1}`,
        status: (["todo", "in-progress", "done"] as const)[i % 3],
        priority: (["low", "medium", "high"] as const)[i % 3],
        completedAt: i % 3 === 2 ? Math.floor(Date.now() / 1000) : null,
      }));
      await tx.insert(tasks).values(rows);
      added += rows.length;
    }
  });
  return added;
}
if (import.meta.main) {
  const config = readConfig(Deno.env.toObject());
  if (config.APP_ENV === "production") throw new Error("Seed refuses APP_ENV=production");
  if (!config.DEMO_PASSWORD) {
    throw new Error("Run deno task setup to create a local DEMO_PASSWORD first");
  }
  const database = createDb(config.DATABASE_URL, config.DATABASE_AUTH_TOKEN);
  try {
    await configureDb(database);
    await migrate(database);
    console.log(
      JSON.stringify({
        addedTasks: await seed(database, config.APP_ENV, config.DEMO_PASSWORD),
      }),
    );
  } finally {
    database.client.close();
  }
}
