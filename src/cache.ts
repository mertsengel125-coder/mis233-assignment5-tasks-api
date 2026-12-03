// Arif Mert Şengel — 2024501012
import type { tasks } from "./schema.ts";
export type Task = typeof tasks.$inferSelect;
export class TaskCache {
  constructor(
    private kv: Deno.Kv,
    private ttl = 60_000,
    private now: () => number = Date.now,
  ) {}
  async get(
    userId: number,
    id: number,
    load: () => Promise<Task | undefined>,
  ): Promise<Task | undefined> {
    const key = ["task", userId, id];
    const hit = await this.kv.get<{ task: Task; expiresAt: number }>(key);
    if (hit.value !== null && hit.value.expiresAt > this.now()) return hit.value.task;
    const revision = await this.kv.get<string>(["task-revision", userId, id]);
    const task = await load();
    if (task) {
      // A concurrent mutation changes this revision: its stale read cannot refill the cache.
      await this.kv.atomic().check(revision).set(key, {
        task,
        expiresAt: this.now() + this.ttl,
      }, { expireIn: this.ttl })
        .commit();
    }
    return task;
  }
  async invalidate(userId: number, id: number) {
    await this.kv.atomic().set(["task-revision", userId, id], crypto.randomUUID())
      .delete(["task", userId, id]).commit();
  }
}
