/**
 * Plan verteilen (Stefan, 13.12.2026): Hat der Admin einen Zeitraum
 * (Woche/Monat) eingeplant, schickt er ihn mit einem Tipp an die
 * Accounts — In-App + Push über notifyUser, Mail auf Wunsch. Jede
 * Person sieht ihre Einsätze und kann
 *   - zusagen,
 *   - eine Änderung vorschlagen (kann nicht / andere Zeit / Sonstiges),
 *   - sich in einen offenen Platz eintragen (Konflikt-Prüfung zuerst).
 * Der Admin sieht Zusagen und Änderungswünsche und entscheidet. Im Plus
 * hilft die Planung dabei: Ersatz für „kann nicht" und Besetzung offener
 * Plätze werden vorgeschlagen — immer als Vorschlag mit Bestätigung.
 *
 * Alles serverseitig: Rechte, Firmen-Trennung, Konflikte. Der Client
 * schickt nur IDs und Wünsche.
 */
import { randomUUID } from "crypto";
import { addDays, entryConflicts, planningSettings } from "./assignment";
import { draftCandidates, hardBlock, listDrafts, teamPeople } from "./ai/plan-draft";
import { notifyUser } from "./notify";
import { moveEntry, schedulePath } from "./planning";
import { getJson, listJson, putJson, updateJson } from "./store";
import type { Company, ScheduleEntry } from "./types";

export type ReleasePerson = {
  email: string;
  name: string;
  entryIds: string[];
  status: "offen" | "zugesagt" | "aenderung";
  respondedAt?: string;
};

export type ChangeRequest = {
  id: string;
  email: string;
  name: string;
  entryId: string;
  kind: "kann-nicht" | "andere-zeit" | "sonstiges";
  note?: string;
  startTime?: string;
  endTime?: string;
  status: "offen" | "uebernommen" | "abgelehnt";
  /** Vorschlag der Planung (Ersatz-Person) — erst mit Bestätigung wirksam. */
  proposal?: { email: string; name: string; why: string };
  createdAt: string;
  decidedAt?: string;
};

export type OpenSlot = {
  id: string;
  siteName: string;
  date: string;
  startTime: string;
  endTime: string;
  takenBy?: string;
  takenName?: string;
  takenAt?: string;
  proposal?: { email: string; name: string; why: string };
};

export type PlanRelease = {
  id: string;
  companyId: string;
  from: string;
  to: string;
  message?: string;
  mail: boolean;
  sentBy: string;
  sentAt: string;
  people: ReleasePerson[];
  requests: ChangeRequest[];
  openSlots: OpenSlot[];
};

const releasePrefix = (companyId: string) => `tmax/plan-releases/${companyId}/`;
const releasePath = (companyId: string, id: string) => `${releasePrefix(companyId)}${id}.json`;

export async function listReleases(companyId: string): Promise<PlanRelease[]> {
  const all = await listJson<PlanRelease>(releasePrefix(companyId));
  return all.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}
export async function getRelease(companyId: string, id: string) {
  return getJson<PlanRelease>(releasePath(companyId, id));
}
async function mutate(companyId: string, id: string, fn: (r: PlanRelease) => PlanRelease | undefined) {
  return updateJson<PlanRelease>(releasePath(companyId, id), (cur) => (cur ? fn(cur) : undefined));
}

const fmt = (d: string) => {
  const [, m, day] = d.split("-");
  return `${Number(day)}.${Number(m)}.`;
};

/** Zeitraum an das Team schicken. */
export async function createRelease(opts: {
  company: Company;
  from: string;
  to: string;
  message?: string;
  mail: boolean;
  sentBy: string;
  sentByName: string;
}): Promise<PlanRelease | { error: string }> {
  const people = await teamPeople(opts.company);
  const owner = opts.company.ownerEmail.toLowerCase();
  const list: ReleasePerson[] = [];
  for (const p of people) {
    const email = p.user.email.toLowerCase();
    if (email === owner) continue;
    const entries = p.entries.filter((e) => e.date >= opts.from && e.date <= opts.to);
    if (!entries.length) continue;
    list.push({ email, name: p.user.name, entryIds: entries.map((e) => e.id), status: "offen" });
  }
  // Offene Plätze: Plätze aus übernommenen KI-Entwürfen im Zeitraum, die niemand bekam.
  const openSlots: OpenSlot[] = [];
  for (const d of await listDrafts(opts.company.id)) {
    if (d.status !== "uebernommen" || d.to < opts.from || d.from > opts.to) continue;
    const taken = new Set((d.createdEntries || []).map((c) => c.slotId).filter(Boolean));
    for (const s of d.slots) {
      if (s.date < opts.from || s.date > opts.to || taken.has(s.id)) continue;
      openSlots.push({ id: randomUUID(), siteName: s.siteName, date: s.date, startTime: s.startTime, endTime: s.endTime });
    }
  }
  if (!list.length && !openSlots.length) {
    return { error: "Im Zeitraum ist noch niemand eingeplant — erst planen, dann verteilen." };
  }
  const release: PlanRelease = {
    id: randomUUID(),
    companyId: opts.company.id,
    from: opts.from,
    to: opts.to,
    message: opts.message?.trim().slice(0, 400) || undefined,
    mail: opts.mail,
    sentBy: opts.sentBy.toLowerCase(),
    sentAt: new Date().toISOString(),
    people: list,
    requests: [],
    openSlots: openSlots.slice(0, 80),
  };
  await putJson(releasePath(opts.company.id, release.id), release);
  const recipients = new Set(list.map((p) => p.email));
  // Wer keine Einsätze hat, erfährt von offenen Plätzen (zum Eintragen).
  if (release.openSlots.length) for (const p of people) if (p.user.email.toLowerCase() !== owner) recipients.add(p.user.email.toLowerCase());
  for (const email of recipients) {
    const mine = list.find((p) => p.email === email)?.entryIds.length || 0;
    await notifyUser({
      userEmail: email,
      companyId: opts.company.id,
      kind: "plan.release",
      title: `Dein Plan ${fmt(opts.from)}–${fmt(opts.to)}`,
      body:
        (mine
          ? `${mine} ${mine === 1 ? "Einsatz" : "Einsätze"} für dich. Bitte zusagen oder eine Änderung vorschlagen.`
          : `${release.openSlots.length} offene ${release.openSlots.length === 1 ? "Platz" : "Plätze"} zum Eintragen.`) +
        (release.message ? ` ${opts.sentByName}: „${release.message}"` : ""),
      mail: opts.mail,
    }).catch(() => undefined);
  }
  return release;
}

/** Sicht einer Person auf eine Verteilung: ihre Einsätze + offene Plätze. */
export async function releaseForPerson(rel: PlanRelease, email: string) {
  const me = rel.people.find((p) => p.email === email.toLowerCase());
  const entries = (await listJson<ScheduleEntry>(`tmax/schedule/${encodeURIComponent(email.toLowerCase())}/`))
    .filter((e) => e.date >= rel.from && e.date <= rel.to)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  return {
    id: rel.id,
    from: rel.from,
    to: rel.to,
    message: rel.message,
    sentAt: rel.sentAt,
    status: me?.status || "offen",
    entries,
    requests: rel.requests.filter((r) => r.email === email.toLowerCase()),
    openSlots: rel.openSlots.filter((s) => !s.takenBy).map(({ proposal: _p, ...s }) => s),
  };
}

export async function respond(opts: {
  company: Company;
  releaseId: string;
  email: string;
  name: string;
  action: "zusagen" | "aenderung" | "eintragen";
  entryId?: string;
  kind?: ChangeRequest["kind"];
  note?: string;
  startTime?: string;
  endTime?: string;
  slotId?: string;
}): Promise<{ ok: true; message: string } | { error: string }> {
  const rel = await getRelease(opts.company.id, opts.releaseId);
  if (!rel) return { error: "Plan nicht gefunden." };
  const email = opts.email.toLowerCase();
  const now = new Date().toISOString();

  if (opts.action === "zusagen") {
    if (!rel.people.some((p) => p.email === email)) return { error: "In diesem Plan hast du keine Einsätze." };
    await mutate(rel.companyId, rel.id, (r) => {
      const p = r.people.find((x) => x.email === email);
      if (p) {
        p.status = r.requests.some((q) => q.email === email && q.status === "offen") ? "aenderung" : "zugesagt";
        p.respondedAt = now;
      }
      return r;
    });
    await notifyUser({
      userEmail: rel.sentBy,
      companyId: rel.companyId,
      kind: "plan.response",
      title: `${opts.name} hat zugesagt`,
      body: `Plan ${fmt(rel.from)}–${fmt(rel.to)}.`,
    }).catch(() => undefined);
    return { ok: true, message: "Zugesagt — danke!" };
  }

  if (opts.action === "aenderung") {
    const mine = rel.people.find((p) => p.email === email);
    if (!mine || !opts.entryId || !mine.entryIds.includes(opts.entryId)) return { error: "Dieser Einsatz gehört nicht zu dir." };
    const kind = opts.kind === "andere-zeit" || opts.kind === "sonstiges" ? opts.kind : "kann-nicht";
    const time = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (kind === "andere-zeit" && (!time.test(opts.startTime || "") || !time.test(opts.endTime || "") || opts.endTime! <= opts.startTime!)) {
      return { error: "Bitte eine gültige Wunsch-Zeit angeben." };
    }
    const req: ChangeRequest = {
      id: randomUUID(),
      email,
      name: opts.name,
      entryId: opts.entryId,
      kind,
      note: opts.note?.trim().slice(0, 300) || undefined,
      startTime: kind === "andere-zeit" ? opts.startTime : undefined,
      endTime: kind === "andere-zeit" ? opts.endTime : undefined,
      status: "offen",
      createdAt: now,
    };
    await mutate(rel.companyId, rel.id, (r) => {
      r.requests = [...r.requests.filter((q) => !(q.entryId === req.entryId && q.status === "offen")), req];
      const p = r.people.find((x) => x.email === email);
      if (p) {
        p.status = "aenderung";
        p.respondedAt = now;
      }
      return r;
    });
    await notifyUser({
      userEmail: rel.sentBy,
      companyId: rel.companyId,
      kind: "plan.response",
      title: `${opts.name} wünscht eine Änderung`,
      body: `${kind === "kann-nicht" ? "Kann diesen Einsatz nicht" : kind === "andere-zeit" ? `Lieber ${req.startTime}–${req.endTime} Uhr` : "Hinweis"}${req.note ? `: „${req.note}"` : ""}.`,
    }).catch(() => undefined);
    return { ok: true, message: "Dein Wunsch ist beim Admin." };
  }

  // eintragen
  const slot = rel.openSlots.find((s) => s.id === opts.slotId);
  if (!slot || slot.takenBy) return { error: "Dieser Platz ist schon vergeben." };
  const result = await bookSlot(opts.company, rel, slot.id, email, email);
  if ("error" in result) return { error: result.error };
  await notifyUser({
    userEmail: rel.sentBy,
    companyId: rel.companyId,
    kind: "plan.response",
    title: `${opts.name} hat sich eingetragen`,
    body: `${slot.siteName} am ${fmt(slot.date)} ${slot.startTime}–${slot.endTime} Uhr.`,
  }).catch(() => undefined);
  return { ok: true, message: `Eingetragen: ${slot.siteName}, ${fmt(slot.date)} ${slot.startTime} Uhr.` };
}

/** Offenen Platz an eine Person vergeben (mit Konflikt-Prüfung). */
async function bookSlot(company: Company, rel: PlanRelease, slotId: string, email: string, by: string): Promise<{ error: string } | { ok: true; entry: ScheduleEntry }> {
  const people = await teamPeople(company);
  const person = people.find((p) => p.user.email.toLowerCase() === email);
  if (!person) return { error: "Die Person gehört nicht zum Team." };
  const slot = rel.openSlots.find((s) => s.id === slotId);
  if (!slot) return { error: "Platz nicht gefunden." };
  const block = hardBlock(entryConflicts(person, slot, planningSettings(company)));
  if (block) return { error: block.message };
  let ok = false;
  const entry: ScheduleEntry = {
    id: randomUUID(),
    userEmail: email,
    companyId: rel.companyId,
    date: slot.date,
    startTime: slot.startTime,
    endTime: slot.endTime,
    title: slot.siteName,
    label: slot.siteName,
    assignedBy: by,
    createdAt: new Date().toISOString(),
  };
  await mutate(rel.companyId, rel.id, (r) => {
    const s = r.openSlots.find((x) => x.id === slotId);
    if (!s || s.takenBy) return undefined;
    s.takenBy = email;
    s.takenName = person.user.name;
    s.takenAt = entry.createdAt;
    s.proposal = undefined;
    const p = r.people.find((x) => x.email === email);
    if (p) p.entryIds.push(entry.id);
    else r.people.push({ email, name: person.user.name, entryIds: [entry.id], status: "zugesagt", respondedAt: entry.createdAt });
    ok = true;
    return r;
  });
  if (!ok) return { error: "Dieser Platz ist schon vergeben." };
  await putJson(schedulePath(email, entry.id), entry);
  return { ok: true as const, entry };
}

/**
 * Hilfe der Planung (Plus): Ersatz für „kann nicht" und Besetzung
 * offener Plätze — nur Vorschläge, gespeichert am Plan.
 */
export async function suggest(company: Company, releaseId: string): Promise<PlanRelease | null> {
  const rel = await getRelease(company.id, releaseId);
  if (!rel) return null;
  const people = await teamPeople(company);
  const settings = planningSettings(company);
  const assigned = new Map<string, ScheduleEntry[]>();
  const owner = company.ownerEmail.toLowerCase();
  const pool = people.filter((p) => p.user.email.toLowerCase() !== owner);
  const entryOf = (id: string) => people.flatMap((p) => p.entries).find((e) => e.id === id);
  const pick = (slot: { date: string; startTime: string; endTime?: string; siteName?: string }, exclude?: string) => {
    const workdays = company.workdays?.length ? company.workdays : [0, 1, 2, 3, 4];
    const c = draftCandidates(slot, pool.filter((p) => p.user.email.toLowerCase() !== exclude), settings, assigned, workdays, owner)[0];
    if (!c) return undefined;
    const key = c.email.toLowerCase();
    assigned.set(key, [...(assigned.get(key) || []), { id: `s-${slot.date}-${slot.startTime}`, userEmail: key, date: slot.date, startTime: slot.startTime, endTime: slot.endTime, title: slot.siteName || "", createdAt: "" }]);
    return { email: key, name: c.name, why: c.reasons.join(", ") || "Frei und ohne Konflikt" };
  };
  await mutate(company.id, releaseId, (r) => {
    for (const q of r.requests) {
      if (q.status !== "offen" || q.kind !== "kann-nicht") continue;
      const e = entryOf(q.entryId);
      if (!e) continue;
      q.proposal = pick({ date: e.date, startTime: e.startTime, endTime: e.endTime, siteName: e.label || e.title }, q.email);
    }
    for (const s of r.openSlots) {
      if (s.takenBy) continue;
      s.proposal = pick(s);
    }
    return r;
  });
  return getRelease(company.id, releaseId);
}

/** Admin entscheidet einen Änderungswunsch oder bestätigt einen Platz-Vorschlag. */
export async function decide(opts: {
  company: Company;
  releaseId: string;
  by: string;
  requestId?: string;
  slotId?: string;
  accept: boolean;
  /** Ersatz-Person für „kann nicht" (sonst der Vorschlag). */
  email?: string;
}): Promise<{ ok: true; message: string } | { error: string }> {
  const rel = await getRelease(opts.company.id, opts.releaseId);
  if (!rel) return { error: "Plan nicht gefunden." };

  if (opts.slotId) {
    const slot = rel.openSlots.find((s) => s.id === opts.slotId);
    if (!slot || slot.takenBy) return { error: "Platz ist schon vergeben." };
    const email = (opts.email || slot.proposal?.email || "").toLowerCase();
    if (!email) return { error: "Bitte eine Person wählen." };
    const r = await bookSlot(opts.company, rel, slot.id, email, opts.by);
    if ("error" in r) return { error: r.error };
    await notifyUser({
      userEmail: email,
      companyId: rel.companyId,
      kind: "assignment",
      title: "Neuer Einsatz für dich",
      body: `${slot.siteName} am ${fmt(slot.date)} ${slot.startTime}–${slot.endTime} Uhr.`,
    }).catch(() => undefined);
    return { ok: true, message: `Besetzt: ${slot.siteName}, ${fmt(slot.date)}.` };
  }

  const q = rel.requests.find((x) => x.id === opts.requestId);
  if (!q || q.status !== "offen") return { error: "Dieser Wunsch ist schon entschieden." };
  const entry = (await getJson<ScheduleEntry>(schedulePath(q.email, q.entryId))) || null;
  let message = "Abgelehnt.";
  let takenBy: { email: string; name: string } | null = null;
  if (opts.accept) {
    if (!entry) return { error: "Der Einsatz existiert nicht mehr." };
    const people = await teamPeople(opts.company);
    const settings = planningSettings(opts.company);
    if (q.kind === "andere-zeit" && q.startTime && q.endTime) {
      const person = people.find((p) => p.user.email.toLowerCase() === q.email);
      const others = person ? { ...person, entries: person.entries.filter((e) => e.id !== entry.id) } : null;
      const block = others ? hardBlock(entryConflicts(others, { date: entry.date, startTime: q.startTime, endTime: q.endTime }, settings)) : null;
      if (block) return { error: block.message };
      await putJson(schedulePath(q.email, entry.id), { ...entry, startTime: q.startTime, endTime: q.endTime });
      message = `Zeit geändert: ${q.startTime}–${q.endTime} Uhr.`;
    } else if (q.kind === "kann-nicht") {
      const email = (opts.email || q.proposal?.email || "").toLowerCase();
      if (email) {
        const person = people.find((p) => p.user.email.toLowerCase() === email);
        if (!person) return { error: "Die Person gehört nicht zum Team." };
        const block = hardBlock(entryConflicts(person, entry, settings));
        if (block) return { error: block.message };
        await moveEntry({ ...entry, assignedBy: opts.by }, email);
        await notifyUser({
          userEmail: email,
          companyId: rel.companyId,
          kind: "assignment",
          title: "Neuer Einsatz für dich",
          body: `${entry.label || entry.title} am ${fmt(entry.date)} ${entry.startTime} Uhr (Vertretung).`,
        }).catch(() => undefined);
        takenBy = { email, name: person.user.name };
        message = `Übernommen von ${person.user.name}.`;
      } else {
        // Ohne Ersatz: Einsatz wird zum offenen Platz.
        const { deleteJson } = await import("./store");
        await deleteJson(schedulePath(q.email, entry.id));
        await mutate(rel.companyId, rel.id, (r) => {
          r.openSlots.push({ id: randomUUID(), siteName: entry.label || entry.title, date: entry.date, startTime: entry.startTime, endTime: entry.endTime || entry.startTime });
          return r;
        });
        message = "Einsatz freigegeben — er steht jetzt als offener Platz.";
      }
    } else {
      message = "Zur Kenntnis genommen.";
    }
  }
  await mutate(rel.companyId, rel.id, (r) => {
    const x = r.requests.find((y) => y.id === q.id);
    if (x) {
      x.status = opts.accept ? "uebernommen" : "abgelehnt";
      x.decidedAt = new Date().toISOString();
    }
    const p = r.people.find((y) => y.email === q.email);
    if (p && !r.requests.some((y) => y.email === q.email && y.status === "offen")) p.status = "zugesagt";
    if (p && opts.accept && q.kind === "kann-nicht") p.entryIds = p.entryIds.filter((id) => id !== q.entryId);
    if (takenBy) {
      const t = r.people.find((y) => y.email === takenBy!.email);
      if (t && !t.entryIds.includes(q.entryId)) t.entryIds.push(q.entryId);
      else if (!t) r.people.push({ email: takenBy.email, name: takenBy.name, entryIds: [q.entryId], status: "offen" });
    }
    return r;
  });
  await notifyUser({
    userEmail: q.email,
    companyId: rel.companyId,
    kind: "assignment",
    title: opts.accept ? "Dein Wunsch wurde übernommen" : "Dein Wunsch wurde nicht übernommen",
    body: entry ? `${entry.label || entry.title} am ${fmt(entry.date)} — ${opts.accept ? message : "Der Einsatz bleibt wie geplant."}` : message,
  }).catch(() => undefined);
  return { ok: true, message };
}

/** Standard-Zeitraum für „Verteilen": die nächste Woche ab heute. */
export function nextWeek(today: string) {
  return { from: today, to: addDays(today, 6) };
}
