// Arif Mert Şengel — 2024501012
import { configureDb, createDb, migrate } from "../src/db.ts";
import { readConfig } from "../src/config.ts";
const config = readConfig(Deno.env.toObject());
const database = createDb(config.DATABASE_URL, config.DATABASE_AUTH_TOKEN);
try {
  await configureDb(database, config.DATABASE_URL.startsWith("file:"));
  await migrate(database);
  console.log("Migrations applied.");
} finally {
  database.client.close();
}
