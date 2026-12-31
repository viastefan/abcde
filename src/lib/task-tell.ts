import { notifyUser } from "./notify";
import { dayDe } from "./shift-request";
import type { Task } from "./types";

/**
 * Wer eine Aufgabe bekommt, erfährt es sofort, egal ob sie in der App oder über die eigene KI angelegt wurde. Vorher stand sie nur
 * still in der Liste (Stefan, 31.12.2026, 10:54: „dass die verschickt worden sind"). Eigene Aufgaben melden sich nicht.
 */
export async function tellTask(task: Task, by: { email: string; name: string }): Promise<boolean> {
  if (task.forEmail.toLowerCase() === by.email.toLowerCase()) return false;
  await notifyUser({
    userEmail: task.forEmail,
    companyId: task.companyId,
    kind: "task.new",
    title: `Neue Aufgabe: ${task.title}`,
    body: [task.siteName, dayDe(task.date), task.dueTime ? `bis ${task.dueTime} Uhr` : "", `von ${by.name.trim().split(/\s+/)[0] || by.name}`].filter(Boolean).join(", "),
    ref: { type: "task", id: task.id, email: task.forEmail.toLowerCase() },
  }).catch(() => undefined);
  return true;
}
