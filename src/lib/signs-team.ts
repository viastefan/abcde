import { findUser } from "./auth";
import { listComplaints } from "./complaints";
import { adminCompanyOf, companyOfUser } from "./company";
import { isClientOf } from "./client-gate";
import { berlinDateStr } from "./planist";
import { letterOf } from "./rooms-data";
import { currentUser } from "./session";
import type { SignHit } from "./signs";
import { linkTask } from "./task-rooms";
import { tasksFor } from "./task-index";

/** Zusatz fürs eigene Team: Priorität, Hinweis und die Aufgaben von heute, die in genau diesem Raum liegen. */
export async function teamView({ company, sheet, room, at }: SignHit) {
  const session = await currentUser(), me = session ? await findUser(session.email) : null;
  if (!me) return null;
  const mine = (await companyOfUser(me))?.id === company.id || (me.memberships || []).some((m) => m.companyId === company.id);
  if (!mine || isClientOf(me, company)) return null;
  const lead = (await adminCompanyOf(me))?.id === company.id, email = me.email.toLowerCase(), today = berlinDateStr(new Date());
  const site = sheet.siteName.trim().toLowerCase();
  const tasks = (await tasksFor(lead ? { companyIds: [company.id] } : { email }))
    .filter((t) => t.companyId === company.id && (t.siteName || "").trim().toLowerCase() === site && (t.date === today || (t.date < today && !t.completedAt)) && (lead || t.forEmail === email))
    .map((t) => linkTask(t, sheet.rooms));
  const done = room.done?.[today];
  // Was Leute über dieses Schild gemeldet haben und noch offen ist: wer davorsteht, erledigt es gleich.
  const reports = (await listComplaints(company.id)).filter((c) => c.source === "schild" && c.status !== "erledigt" && (c.siteName || "").trim().toLowerCase() === site && c.room === room.name).slice(0, 6);
  // Weiter mit dem wichtigsten Raum, der heute noch offen ist.
  const next = sheet.rooms.findIndex((r) => r.id !== room.id && !r.done?.[today]);
  return {
    lead, me: me.name, site: sheet.siteName, room: room.id, letter: letterOf(at), index: at, focus: room.focus || "",
    done: done ? { name: done.name, at: done.at, mine: done.by === email } : null,
    note: room.note ? { text: room.note.text, name: room.note.name.split(" ")[0], at: room.note.at } : null,
    reports: reports.map((c) => ({ id: c.id, text: c.text, again: c.again || 0, at: c.createdAt })),
    next: next >= 0 ? { name: sheet.rooms[next].name, letter: letterOf(next), left: sheet.rooms.filter((r) => !r.done?.[today]).length - (done ? 0 : 1) } : null,
    items: tasks.flatMap((t) => (t.areas || []).filter((a) => a.room?.id === room.id).map((a) => ({ task: t.id, area: a.id, title: a.label, hint: a.hint || "", done: a.done, locked: !lead && t.review?.state === "abgenommen" }))).slice(0, 30),
  };
}
export type TeamView = NonNullable<Awaited<ReturnType<typeof teamView>>>;
