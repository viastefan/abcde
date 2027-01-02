/**
 * Was in einer Schicht passiert ist und was sie kostet (Stefan, 15.12.2026).
 * Ereignisse kommen aus echten Daten: Beginn, Pausen, Fotos, Aufgaben, Räume,
 * Unterschriften, Ende, Freigabe. „Aufrunden" ist Kulanz der Leitung: die
 * Arbeitszeit bleibt, wie sie war, nur bezahlt wird mehr.
 */
import { rateOn } from "./wage-terms";
import { farReasonLabel, farText } from "./startgate";
import { companyMembers } from "./company";
import { fixSpan } from "./time-fix";
import { findUser } from "./auth";
import { berlinDateStr } from "./planist";
import { companyTasks } from "./plans";
import { getRooms } from "./rooms";
import { breakMsTotal, netMs, taskProgress, type Company, type Shift, type StoredUser } from "./types";
import { entriesAt, shiftsAt } from "./workdata";
import { employmentActive, getEmployment } from "./wages";

export const shiftPath = (email: string, id: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const same = (a?: string, b?: string) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
const hm = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Bezahlte Minuten: gearbeitet plus Kulanz. */
export const paidMinutes = (s: Shift) => Math.round(netMs(s) / 60000) + (s.goodwill?.minutes || 0);

export type DayRow = {
  id: string; day: string; email: string; name: string; avatarUrl?: string; label?: string; status: Shift["status"];
  startAt: string; endAt?: string; minutes: number; breakMinutes: number; breaks?: [string, string | undefined][];
  goodwill?: { minutes: number; byName: string };
  plannedEnd?: string; early?: number; tasksDone?: number; tasksAll?: number;
  rate?: number; wage?: number; locked: boolean;
  /** Fürs Blatt des Tages (02.01.2027): Plan gegen Wirklichkeit, Stand der Freigabe, was an der Zeit geändert wurde. */
  plannedStart?: string; plannedMinutes?: number;
  /** So viele Minuten weniger gearbeitet als geplant (ab 10 Minuten), Pausen schon abgezogen. */
  short?: number;
  approval?: { status: "freigegeben" | "zurueck"; at: string; byName?: string; comment?: string };
  fixes?: number; lateEntry?: boolean; offline?: boolean;
};

/** Geplante Dauer eines Einsatzes in Minuten, über Mitternacht hinweg. */
export function plannedSpan(startTime?: string, endTime?: string): number | undefined {
  if (!startTime || !endTime || !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) return undefined;
  const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const d = at(endTime) - at(startTime);
  return d < 0 ? d + 1440 : d;
}

async function rateOf(company: Company, user: StoredUser): Promise<number | undefined> {
  const r = rateOn(user.payroll);
  if (r) return r;
  const e = await getEmployment(company.id, user.email).catch(() => null);
  return employmentActive(e) && e!.hourlyRate > 0 ? e!.hourlyRate : undefined;
}

export const dayRows = (company: Company, day: string, only?: string) => rangeRows(company, day, day, only);

/** Alle Schichten eines Zeitraums, mit Plan, Lohn und „früher fertig". */
export async function rangeRows(company: Company, from: string, to: string, only?: string): Promise<DayRow[]> {
  const owner = await findUser(company.ownerEmail);
  const people = [...(owner ? [owner] : []), ...(await companyMembers(company.id)).filter((m) => m.memberRole !== "client" && !same(m.email, company.ownerEmail))].filter((p) => !only || same(p.email, only));
  const tasks = (await companyTasks(company.id)).filter((t) => t.date >= from && t.date <= to);
  const out: DayRow[] = [];
  for (const p of people) {
    const shifts = (await shiftsAt(company.id, p.email)).filter((s) => !s.correctsShiftId && berlinDateStr(s.startAt) >= from && berlinDateStr(s.startAt) <= to);
    if (!shifts.length) continue;
    const [base, plan] = await Promise.all([rateOf(company, p), entriesAt(company.id, p.email)]);
    for (const s of shifts) {
      const day = berlinDateStr(s.startAt);
      const rate = rateOn(p.payroll, day) ?? base;
      const minutes = Math.round(netMs(s) / 60000);
      // Zwei Einsätze am selben Ort: es zählt der, dessen Beginn am nächsten liegt.
      const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
      const began = at(hm(s.startAt));
      const entry = plan.filter((e) => e.date === day && same(e.label || e.title, s.label)).sort((a, b) => Math.abs(at(a.startTime) - began) - Math.abs(at(b.startTime) - began))[0];
      const mine = tasks.filter((t) => t.date === day && same(t.forEmail, p.email) && same(t.siteName, s.label));
      const ready = mine.filter((t) => taskProgress(t).complete).length;
      const planned = plannedSpan(entry?.startTime, entry?.endTime);
      let early: number | undefined;
      if (s.status === "done" && s.endAt && entry?.endTime && ready === mine.length) {
        const [h, m] = entry.endTime.split(":").map(Number);
        const [eh, em] = hm(s.endAt).split(":").map(Number);
        const diff = h * 60 + m - (eh * 60 + em);
        // Nur wer wirklich gearbeitet hat: mindestens die halbe geplante Zeit.
        const [sh, sm] = entry.startTime.split(":").map(Number);
        if (diff >= 5 && minutes >= (h * 60 + m - sh * 60 - sm) / 2) early = diff;
      }
      out.push({
        id: s.id, day, email: p.email.toLowerCase(), name: p.name, avatarUrl: p.avatarUrl, label: s.label, status: s.status,
        startAt: s.startAt, endAt: s.endAt, minutes, breakMinutes: Math.round(breakMsTotal(s) / 60000), ...(s.breaks?.length ? { breaks: s.breaks.map((b): [string, string | undefined] => [b.startAt, b.endAt]) } : {}),
        ...(s.goodwill ? { goodwill: { minutes: s.goodwill.minutes, byName: s.goodwill.byName } } : {}),
        ...(entry?.endTime ? { plannedEnd: entry.endTime } : {}), ...(early ? { early } : {}),
        ...(entry?.startTime ? { plannedStart: entry.startTime } : {}), ...(planned !== undefined ? { plannedMinutes: planned } : {}),
        ...(s.status === "done" && planned !== undefined && planned - minutes >= 10 ? { short: planned - minutes } : {}),
        ...(s.approval ? { approval: { status: s.approval.status, at: s.approval.at, ...(s.approval.byName ? { byName: s.approval.byName } : {}), ...(s.approval.comment ? { comment: s.approval.comment } : {}) } } : {}),
        ...(s.timeFixes?.length ? { fixes: s.timeFixes.length } : {}), ...(s.lateEntry ? { lateEntry: true } : {}), ...(s.offline ? { offline: true } : {}),
        ...(mine.length ? { tasksDone: ready, tasksAll: mine.length } : {}),
        ...(rate ? { rate, wage: round2((paidMinutes(s) / 60) * rate) } : {}),
        locked: s.approval?.status === "freigegeben",
      });
    }
  }
  return out.sort((a, b) => a.startAt.localeCompare(b.startAt));
}

export type ShiftEvent = { at: string; kind: "start" | "pause" | "weiter" | "fahrt" | "foto" | "aufgabe" | "raum" | "unterschrift" | "ende" | "freigabe" | "zurueck" | "kulanz" | "hinweis"; title: string; text?: string; photo?: string };

/** Der Verlauf einer Schicht, der Reihe nach. */
export async function shiftEvents(company: Company | null, s: Shift): Promise<ShiftEvent[]> {
  const ev: ShiftEvent[] = [{ at: s.startAt, kind: "start", title: "Angefangen", text: s.offline ? "Ohne Netz erfasst" : s.lateEntry ? "Nachgetragen" : undefined }];
  // Start weiter weg als erlaubt (lib/startgate): Grund und wer freigegeben hat.
  if (s.farStart) ev.push({ at: s.startAt, kind: "hinweis", title: `Mit Freigabe gestartet${s.farStart.distanceM ? `, ${farText(s.farStart.distanceM)} vom Objekt` : ""}`, text: `${farReasonLabel(s.farStart.why)}${s.farStart.note ? `: ${s.farStart.note}` : ""}. ${s.farStart.self ? "Selbst freigegeben" : `Freigegeben von ${s.farStart.byName || "der Leitung"}`}` });
  if (s.geoFlag && !(s.farStart && s.geoFlag.at === "start")) ev.push({ at: s.geoFlag.at === "start" ? s.startAt : s.endAt || s.startAt, kind: "hinweis", title: `${s.geoFlag.distanceM} m vom Objekt entfernt`, text: s.geoFlag.at === "start" ? "Beim Anfangen" : "Beim Beenden" });
  for (const b of s.breaks || []) {
    ev.push({ at: b.startAt, kind: "pause", title: "Pause", text: b.endAt ? `${Math.max(1, Math.round((Date.parse(b.endAt) - Date.parse(b.startAt)) / 60000))} min` : "läuft" });
    if (b.endAt && b.endAt !== s.endAt) ev.push({ at: b.endAt, kind: "weiter", title: "Weiter" });
  }
  for (const d of s.drives || []) ev.push({ at: d.startAt, kind: "fahrt", title: "Fahrt", text: d.endAt ? `bis ${hm(d.endAt)} Uhr` : "unterwegs" });
  for (const m of s.story || []) ev.push({ at: m.at, kind: "foto", title: m.note || "Foto", photo: m.photoUrl });
  const end = s.endAt || new Date().toISOString();
  // Etwas Luft, weil der Haken oft kurz nach dem Beenden kommt.
  const inside = (iso?: string): iso is string => Boolean(iso) && iso! >= s.startAt && Date.parse(iso!) <= Date.parse(end) + 10 * 60_000;
  if (company && s.label) {
    for (const t of (await companyTasks(company.id)).filter((x) => same(x.forEmail, s.userEmail) && same(x.siteName, s.label))) {
      const areas = t.areas.filter((a) => a.done && inside(a.doneAt));
      for (const a of areas) ev.push({ at: a.doneAt!, kind: "aufgabe", title: a.label === t.title ? t.title : `${a.label} fertig`, text: a.label === t.title ? undefined : t.title, photo: a.photoUrl });
    }
    const site = company.sites?.find((x) => same(x.name, s.label));
    if (site) for (const r of (await getRooms(company, site)).rooms) for (const d of Object.values(r.done)) if (same(d.by, s.userEmail) && inside(d.at)) ev.push({ at: d.at, kind: "raum", title: `${r.name} erledigt`, photo: d.photo });
  }
  if (s.endAt) ev.push({ at: s.endAt, kind: "ende", title: "Fertig", text: s.closeout?.note });
  if (s.employeeSignature) ev.push({ at: s.employeeSignature.signedAt, kind: "unterschrift", title: "Selbst unterschrieben" });
  if (s.signature) ev.push({ at: s.signature.signedAt, kind: "unterschrift", title: "Vom Kunden unterschrieben" });
  if (s.goodwill) ev.push({ at: s.goodwill.at, kind: "kulanz", title: `${s.goodwill.minutes} min aufgerundet`, text: `von ${s.goodwill.byName}` });
  // Zurückgeschickt und korrigiert: beide Schritte bleiben im Verlauf (lib/time-fix.ts).
  for (const f of s.timeFixes || []) ev.push({ at: f.at, kind: "hinweis", title: f.changed ? `Zeit korrigiert, vorher ${fixSpan(f)}` : "Zeit bestätigt", text: f.reason });
  if (s.approval) ev.push({ at: s.approval.at, kind: s.approval.status === "freigegeben" ? "freigabe" : "zurueck", title: s.approval.status === "freigegeben" ? "Freigegeben" : "Zurückgeschickt", text: s.approval.comment || (s.approval.byName ? `von ${s.approval.byName}` : undefined) });
  const order = ["start", "hinweis"];
  return ev.sort((a, b) => a.at.localeCompare(b.at) || order.indexOf(b.kind) - order.indexOf(a.kind));
}
