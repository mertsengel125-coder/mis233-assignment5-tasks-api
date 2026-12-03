// Arif Mert Şengel — 2024501012
import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import { migrate as applyMigrations } from "drizzle-orm/libsql/migrator";
import type { Logger } from "drizzle-orm/logger";
import * as schema from "./schema.ts";
import { Pool } from "./pool.ts";
import { fileURLToPath } from "node:url";
export type Db = ReturnType<typeof createDb>;
export function createDb(url: string, authToken?: string, logger?: Logger) {
  const client = createClient({ url, authToken });
  return { client, db: drizzle(client, { schema, logger }) };
}
export async function configureDb(database: Db, local = true) {
  await database.client.execute("PRAGMA foreign_keys=ON");
  if (local) {
    await database.client.execute("PRAGMA journal_mode=WAL");
    await database.client.execute("PRAGMA busy_timeout=5000");
  }
}
export async function migrate(database: Db) {
  await applyMigrations(database.db, {
    migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
  });
}
export async function createDbPool(url: string, size = 3, authToken?: string) {
  const connections: Db[] = [];
  try {
    for (let i = 0; i < size; i++) {
      const db = createDb(url, authToken);
      connections.push(db);
      await configureDb(db, url.startsWith("file:"));
    }
    return new Pool(connections, (db) => db.client.close());
  } catch (err) {
    for (const db of connections) db.client.close();
    throw err;
  }
}
