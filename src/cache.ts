// Arif Mert Şengel — 2024501012
import type { tasks } from "./schema.ts";
export type Task = typeof tasks.$inferSelect;
export class TaskCache {
  constructor(private kv: Deno.Kv, private ttl = 60_000) {}
  async get(
    userId: number,
    id: number,
    load: () => Promise<Task | undefined>,
  ): Promise<Task | undefined> {
    const key = ["task", userId, id];
    const hit = await this.kv.get<Task>(key);
    if (hit.value !== null) return hit.value;
    const revision = await this.kv.get<string>(["task-revision", userId, id]);
    const task = await load();
    if (task) {
      // A concurrent mutation changes this revision: its stale read cannot refill the cache.
      await this.kv.atomic().check(revision).set(key, task, { expireIn: this.ttl })
        .commit();
    }
    return task;
  }
  async invalidate(userId: number, id: number) {
    await this.kv.atomic().set(["task-revision", userId, id], crypto.randomUUID())
      .delete(["task", userId, id]).commit();
  }
}
