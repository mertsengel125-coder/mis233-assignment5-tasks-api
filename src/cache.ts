// Arif Mert Şengel — 2024501012
import type { tasks } from "./schema.ts";
export type Task = typeof tasks.$inferSelect;
export class TaskCache {
  // SQL remains authoritative if a cache invalidation fails in this process.
  private dirty = new Map<string, symbol>();
  constructor(
    private kv: Pick<Deno.Kv, "get" | "atomic">,
    private ttl = 60_000,
    private now: () => number = Date.now,
  ) {}
  async get(
    userId: number,
    id: number,
    load: () => Promise<Task | undefined>,
  ): Promise<Task | undefined> {
    const key = ["task", userId, id];
    const localKey = `${userId}:${id}`;
    if (this.dirty.has(localKey)) {
      try {
        await this.invalidate(userId, id);
      } catch {
        return await load();
      }
    }
    let hit: Deno.KvEntryMaybe<{ task: Task; expiresAt: number }>;
    try {
      hit = await this.kv.get(key);
    } catch {
      return await load();
    }
    if (this.dirty.has(localKey)) return await load();
    if (hit.value !== null && hit.value.expiresAt > this.now()) return hit.value.task;
    let revision: Deno.KvEntryMaybe<string>;
    try {
      revision = await this.kv.get<string>(["task-revision", userId, id]);
    } catch {
      return await load();
    }
    const task = await load();
    if (task && !this.dirty.has(localKey)) {
      // A concurrent mutation changes this revision: its stale read cannot refill the cache.
      try {
        await this.kv.atomic().check(revision).set(key, {
          task,
          expiresAt: this.now() + this.ttl,
        }, { expireIn: this.ttl }).commit();
      } catch {
        // A failed cache fill must not hide a successfully loaded SQL row.
      }
    }
    return task;
  }
  async invalidate(userId: number, id: number) {
    const localKey = `${userId}:${id}`;
    const marker = Symbol();
    this.dirty.set(localKey, marker);
    await this.kv.atomic().set(["task-revision", userId, id], crypto.randomUUID())
      .delete(["task", userId, id]).commit();
    // An older success must not erase the marker left by a newer failed invalidation.
    if (this.dirty.get(localKey) === marker) this.dirty.delete(localKey);
  }
}
