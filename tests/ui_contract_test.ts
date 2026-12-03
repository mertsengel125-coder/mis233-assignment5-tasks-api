// Arif Mert Şengel — 2024501012
import { assertEquals } from "@std/assert";
import { advanceTask, type Task } from "../ui/src/task-update.ts";
import { account, fixture, request } from "./helpers.ts";
Deno.test("UI status advance preserves priority and due date through the real PUT contract", async () => {
  await using f = await fixture();
  const user = await account(f);
  const response = await request(f, "/api/tasks", "POST", {
    title: "Exam",
    priority: "high",
    dueDate: 1796428800,
  }, user.token);
  assertEquals(response.status, 201);
  const task: Task = await response.json();
  const updated = await request(
    f,
    `/api/tasks/${task.id}`,
    "PUT",
    advanceTask(task),
    user.token,
  );
  assertEquals(updated.status, 200);
  const body = await updated.json();
  assertEquals(body.status, "in-progress");
  assertEquals(body.priority, "high");
  assertEquals(body.dueDate, task.dueDate);
});
