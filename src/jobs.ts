// Arif Mert Şengel — 2024501012
import { and, eq, isNotNull, lt } from "drizzle-orm";
import { tasks } from "./schema.ts";
import type { Db } from "./db.ts";
import type { TaskCache } from "./cache.ts";
import type { Attachments } from "./files.ts";
export async function purgeOldDone(database: Db, days: number, options: {
  now?: number;
  cache?: TaskCache;
  attachments?: Attachments;
} = {}) {
  if (!Number.isFinite(days) || days < 0) throw new Error("days must be non-negative");
  const cutoff = Math.floor((options.now ?? Date.now()) / 1000) - days * 86400;
  const removed = await database.db.delete(tasks)
    .where(
      and(
        eq(tasks.status, "done"),
        isNotNull(tasks.completedAt),
        lt(tasks.completedAt, cutoff),
      ),
    )
    .returning();
  for (const task of removed) {
    await options.cache?.invalidate(task.userId, task.id);
    if (task.attachment) await options.attachments?.remove(task.attachment);
  }
  return removed.length;
}
