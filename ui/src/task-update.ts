// Arif Mert Şengel — 2024501012
export type Status = "todo" | "in-progress" | "done";
export type Task = {
  id: number;
  title: string;
  status: Status;
  priority: "low" | "medium" | "high";
  dueDate: number | null;
};
const next: Record<Status, Status> = {
  todo: "in-progress",
  "in-progress": "done",
  done: "todo",
};
/** PUT replaces editable fields, so advancing must preserve priority and due date. */
export const advanceTask = (task: Task) => ({
  title: task.title,
  status: next[task.status],
  priority: task.priority,
  dueDate: task.dueDate,
});
