// Arif Mert Şengel — 2024501012
import { and, asc, eq, isNotNull, lt } from "drizzle-orm";
import { cleanupJobs, tasks } from "./schema.ts";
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
  const removed = await database.db.transaction(async (tx) => {
    const rows = await tx.delete(tasks)
      .where(
        and(
          eq(tasks.status, "done"),
          isNotNull(tasks.completedAt),
          lt(tasks.completedAt, cutoff),
        ),
      )
      .returning();
    // Bound SQL parameters while keeping every deletion and its reference atomic.
    for (let offset = 0; offset < rows.length; offset += 100) {
      await tx.insert(cleanupJobs).values(
        rows.slice(offset, offset + 100).map((task) => ({
          taskId: task.id,
          userId: task.userId,
          attachment: task.attachment,
          cachePending: options.cache !== undefined,
          filePending: task.attachment !== null,
        })),
      );
    }
    return rows.length;
  });
  const pending = await database.db.select().from(cleanupJobs)
    .orderBy(asc(cleanupJobs.createdAt), asc(cleanupJobs.taskId));
  for (const job of pending) {
    let cachePending = job.cachePending, filePending = job.filePending;
    if (cachePending && options.cache) {
      try {
        await options.cache.invalidate(job.userId, job.taskId);
        cachePending = false;
      } catch (err) {
        reportCleanupFailure(job.taskId, "cache", err);
      }
    }
    if (filePending && job.attachment && options.attachments) {
      try {
        await options.attachments.remove(job.attachment);
        filePending = false;
      } catch (err) {
        reportCleanupFailure(job.taskId, "attachment", err);
      }
    }
    try {
      if (!cachePending && !filePending) {
        await database.db.delete(cleanupJobs).where(eq(cleanupJobs.taskId, job.taskId));
      } else {
        await database.db.update(cleanupJobs).set({ cachePending, filePending })
          .where(eq(cleanupJobs.taskId, job.taskId));
      }
    } catch (err) {
      // Keep the original record if acknowledgement fails. Effects are idempotent,
      // so a later run can safely repeat them rather than losing the references.
      reportCleanupFailure(job.taskId, "acknowledgement", err);
    }
  }
  // Retries do not count as new task deletions.
  return removed;
}

function reportCleanupFailure(taskId: number, stage: string, err: unknown) {
  // Exception messages may contain paths, credentials or SQL parameters.
  console.error(JSON.stringify({
    job: "purge_cleanup",
    taskId,
    stage,
    errorType: err instanceof Error ? err.name : "UnknownError",
  }));
}
