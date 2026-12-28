import { findUser } from "./auth";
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
  return {
    lead, me: me.name, site: sheet.siteName, room: room.id, letter: letterOf(at), index: at, focus: room.focus || "",
    done: done ? { name: done.name, at: done.at, mine: done.by === email } : null,
    items: tasks.flatMap((t) => (t.areas || []).filter((a) => a.room?.id === room.id).map((a) => ({ task: t.id, area: a.id, title: a.label, hint: a.hint || "", done: a.done, locked: !lead && t.review?.state === "abgenommen" }))).slice(0, 30),
  };
}
export type TeamView = NonNullable<Awaited<ReturnType<typeof teamView>>>;
