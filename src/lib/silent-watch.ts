/**
 * Stille Wache (Stefan, 19.12.2026): die App passt im Hintergrund auf, ohne dass jemand fragt.
 * Läuft mit den Hintergrund-Aufgaben alle 15 Minuten und meldet genau zwei Dinge, je einmal:
 *
 *  1. NICHT ANGETRETEN: Ein Einsatz hat vor 20 bis 90 Minuten begonnen, die Person hat aber
 *     keine Schicht gestartet und ist nicht abwesend. Die Leitung bekommt einen Hinweis, solange
 *     sich noch Ersatz finden lässt.
 *  2. AUSSTEMPELN VERGESSEN: Eine Schicht läuft noch, obwohl das geplante Ende 30 Minuten her
 *     ist (ohne Plan: seit mehr als 10 Stunden). Die Person selbst bekommt eine Frage, nicht
 *     die Leitung, und die Zeit wird nie von selbst beendet: gestempelt wird nur von Menschen.
 *
 * Die Entscheidung ist eine reine Funktion (`watchDecisions`), damit sie sich prüfen lässt.
 */
import { isDemoMail } from "./demo-room";
import type { ScheduleEntry, Shift } from "./types";

export type WatchNow = { today: string; minutes: number; ms: number };
export type WatchHit =
  | { kind: "noshow"; entry: ScheduleEntry; lateMin: number }
  | { kind: "forgot"; shift: Shift; entry?: ScheduleEntry; overMin: number };

const min = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN;
};
const same = (a?: string, b?: string) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
const placeOf = (e: ScheduleEntry) => e.label || e.title || "";

export function berlinNow(date = new Date()): WatchNow {
  const parts = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return { today: `${get("year")}-${get("month")}-${get("day")}`, minutes: (Number(get("hour")) % 24) * 60 + Number(get("minute")), ms: date.getTime() };
}

/** Was fällt bei EINER Person gerade auf? `shifts`: ihre Schichten, `entries`: ihre Einsätze. */
export function watchDecisions(now: WatchNow, entries: ScheduleEntry[], shifts: Shift[]): WatchHit[] {
  const hits: WatchHit[] = [];
  const todays = entries.filter((e) => e.date === now.today && !(e as { swapOffer?: unknown }).swapOffer);
  const active = shifts.find((s) => s.status === "running" || s.status === "paused");
  // Schichten, die heute (ab Mitternacht Berlin, grob: in den letzten 18 Stunden) begonnen haben.
  const recent = shifts.filter((s) => now.ms - new Date(s.startAt).getTime() < 18 * 3600_000);

  for (const e of todays) {
    const start = min(e.startTime);
    if (!Number.isFinite(start)) continue;
    const late = now.minutes - start;
    if (late < 20 || late > 90) continue;
    // Angetreten ist, wer gerade arbeitet oder seit einer Stunde vor Beginn irgendeine Schicht gestartet hat.
    const startedAround = recent.some((s) => (now.ms - new Date(s.startAt).getTime()) / 60_000 <= late + 60);
    if (active || startedAround) continue;
    hits.push({ kind: "noshow", entry: e, lateMin: late });
  }

  if (active) {
    const runMin = (now.ms - new Date(active.startAt).getTime()) / 60_000;
    const plan = todays.find((e) => same(placeOf(e), active.label) && e.endTime) || (todays.length === 1 && todays[0].endTime ? todays[0] : undefined);
    const end = plan?.endTime ? min(plan.endTime) : NaN;
    const startP = plan ? min(plan.startTime) : NaN;
    if (plan && Number.isFinite(end) && Number.isFinite(startP) && end > startP) {
      const over = now.minutes - end;
      // Nur, wenn danach heute kein weiterer Einsatz mehr beginnt (sonst arbeitet die Person einfach weiter).
      const laterWork = todays.some((e) => e.id !== plan.id && min(e.startTime) >= end && min(e.startTime) <= now.minutes + 30);
      if (over >= 30 && over <= 240 && !laterWork) hits.push({ kind: "forgot", shift: active, entry: plan, overMin: over });
    } else if (!plan && runMin >= 600 && runMin <= 960) {
      hits.push({ kind: "forgot", shift: active, overMin: Math.round(runMin - 600) });
    }
  }
  return hits;
}

/** Ein Lauf über alle Personen. Gibt zurück, wie viele Hinweise verschickt wurden. */
export async function silentWatch(date = new Date()): Promise<{ noshow: number; forgot: number }> {
  const [{ listJson, getJson, putJson }, { listEntries, listAbsences }, { notifyUser }, { companyById, companyOfUser }, { leadsOf }] = await Promise.all([
    import("./store"), import("./planning"), import("./notify"), import("./company"), import("./shift-request"),
  ]);
  type U = import("./types").StoredUser;
  const now = berlinNow(date);
  const users = (await listJson<U>("tmax/users/")).filter((u) => !isDemoMail(u.email));
  const out = { noshow: 0, forgot: 0 };
  for (const user of users) {
    const entries = (await listEntries(user.email).catch(() => [])).filter((e) => e.date === now.today);
    const shifts = await listJson<Shift>(`tmax/shifts/${encodeURIComponent(user.email.toLowerCase())}/`).catch(() => []);
    if (!entries.length && !shifts.some((s) => s.status === "running" || s.status === "paused")) continue;
    for (const hit of watchDecisions(now, entries, shifts)) {
      const marker = hit.kind === "noshow" ? `tmax/meta/watch-noshow-${hit.entry.id}.json` : `tmax/meta/watch-forgot-${hit.shift.id}.json`;
      if (await getJson<{ at: string }>(marker).catch(() => null)) continue;
      const companyId = hit.kind === "noshow" ? hit.entry.companyId : hit.shift.companyId || hit.entry?.companyId;
      const company = (companyId ? await companyById(companyId).catch(() => null) : null) || (await companyOfUser(user).catch(() => null));
      // Beispiel-Firmen bleiben still: dort sitzt niemand, den ein Hinweis erreichen soll.
      if (!company || (company as { demo?: boolean }).demo) continue;
      if (hit.kind === "noshow") {
        const away = (await listAbsences(company.id).catch(() => [])).some((a) => a.userEmail.toLowerCase() === user.email.toLowerCase() && a.status !== "abgelehnt" && a.from <= now.today && a.to >= now.today);
        if (away) continue;
        const where = placeOf(hit.entry);
        const leads = (await leadsOf(company)).filter((m) => m !== user.email.toLowerCase());
        for (const lead of leads) {
          await notifyUser({ userEmail: lead, companyId: company.id, kind: "shift.start", title: `${user.name} hat noch nicht begonnen`, body: `${where ? `${where}, ` : ""}geplant ab ${hit.entry.startTime} Uhr. Seit ${hit.lateMin} Minuten ohne Start.` });
        }
        if (leads.length) out.noshow += 1;
      } else {
        await notifyUser({ userEmail: user.email, companyId: company.id, kind: "shift.reminder", title: "Läuft deine Schicht noch?", body: hit.entry?.endTime ? `Geplant war bis ${hit.entry.endTime} Uhr. Wenn du fertig bist, beende die Schicht in der App.` : "Sie läuft seit über 10 Stunden. Wenn du fertig bist, beende sie in der App." });
        out.forgot += 1;
      }
      await putJson(marker, { at: new Date().toISOString() });
    }
  }
  return out;
}
