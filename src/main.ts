// Arif Mert Şengel — 2024501012
import { createApp } from "./app.ts";
import { configureDb, createDb, createDbPool, migrate } from "./db.ts";
import { readConfig } from "./config.ts";
import { TaskCache } from "./cache.ts";
import { Attachments } from "./files.ts";
import { LiveUpdates } from "./live.ts";
import { purgeOldDone } from "./jobs.ts";
const config = readConfig(Deno.env.toObject());
const database = createDb(config.DATABASE_URL, config.DATABASE_AUTH_TOKEN);
await configureDb(database, config.DATABASE_URL.startsWith("file:"));
await migrate(database);
const pool = await createDbPool(
  config.DATABASE_URL,
  config.POOL_SIZE,
  config.DATABASE_AUTH_TOKEN,
);
const kv = await Deno.openKv(config.KV_PATH);
const cache = new TaskCache(kv),
  attachments = new Attachments(
    config.UPLOAD_DIR,
    config.DATABASE_URL.startsWith("file:") ? undefined : database,
  ),
  live = new LiveUpdates();
const app = createApp(database, {
  secret: config.JWT_SECRET,
  pool,
  cache,
  attachments,
  live,
});
const controller = new AbortController();
if (config.CRON_ENABLED === "true") {
  Deno.cron(
    "purge old done tasks",
    config.CRON_SCHEDULE,
    { signal: controller.signal },
    async () => {
      const removed = await pool.use((db) =>
        purgeOldDone(db, 30, { cache, attachments })
      );
      console.log(JSON.stringify({ job: "purge", removed }));
    },
  );
}
const server = Deno.serve({ port: config.PORT, signal: controller.signal }, app.fetch);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  Deno.addSignalListener(signal, () => {
    live.close();
    controller.abort();
  });
}
await server.finished;
await pool.close();
kv.close();
database.client.close();
