// Arif Mert Şengel — 2024501012
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at").notNull().default(sql`(strftime('%s','now'))`),
});
export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  expiresAt: integer("expires_at").notNull(),
});
export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id),
  title: text("title").notNull(),
  status: text("status", { enum: ["todo", "in-progress", "done"] }).notNull().default(
    "todo",
  ),
  priority: text("priority", { enum: ["low", "medium", "high"] }).notNull().default(
    "medium",
  ),
  createdAt: integer("created_at").notNull().default(sql`(strftime('%s','now'))`),
}, (t) => [
  check("tasks_status_check", sql`${t.status} in ('todo', 'in-progress', 'done')`),
  check("tasks_priority_check", sql`${t.priority} in ('low', 'medium', 'high')`),
  check("tasks_title_check", sql`length(trim(${t.title})) between 1 and 100`),
]);
