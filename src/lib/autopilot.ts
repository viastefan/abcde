/**
 * Autopilot bei Ausfall (Stefan, 15.12.2026): Meldet sich jemand krank, sucht
 * Nello für jeden Einsatz die passende Person. Drei Stufen, von der Leitung
 * ausdrücklich gewählt: aus, vorschlagen (ab Plus), automatisch (Ultra).
 *
 * Sicher, weil: gebucht wird nur, wer an dem Tag frei ist, Ruhezeit und
 * Wochenstunden einhält und nicht selbst fehlt (lib/assignment). Wer
 * einspringen soll, kann mit einem Tipp ablehnen, dann rückt der Nächste nach.
 * Die Leitung nimmt alles mit einem Tipp zurück. Der Grund „krank" steht nie in
 * Nachrichten an das Team.
 */
import { MARKET_ON } from "@/lib/market-switch";
import { randomUUID } from "crypto";
import { addDays, autoApplyRun, createRun, loadPeople, planningSettings, scoreCandidates, type PersonData } from "./assignment";
import { recordAudit } from "./audit";
import { notifyUser } from "./notify";
import { absencePath, moveEntry } from "./planning";
import { berlinDateStr } from "./planist";
import { companyTasks, planTaskPath } from "./plans";
import { dayDe, leadsOf, timeRange } from "./shift-request";
import { getJson, listJson, putJson, updateJson } from "./store";
import { tarifIdOf } from "./tarif";
import { companyAutomations, type Absence, type Company, type ScheduleEntry, type SickMode, type Task } from "./types";
import { entriesAt } from "./workdata";

export type Move = {
  id: string;
  entry: ScheduleEntry;
  fromName: string;
  /** markt = jemand aus dem Marktplatz übernimmt (toName, ohne toEmail: kein Teammitglied). */
  state: "vorschlag" | "offen" | "gebucht" | "zurueck" | "markt";
  /** Auftrag im Marktplatz für diesen Einsatz. */
  gigId?: string;
  toEmail?: string;
  toName?: string;
  reasons?: string[];
  /** Weitere, die könnten (ohne den Gewählten). */
  others: { email: string; name: string; reasons: string[] }[];
  /** Hat abgelehnt, wird nicht mehr gefragt. */
  declined: string[];
  taskIds?: string[];
};
export type AutopilotEvent = {
  id: string;
  companyId: string;
  absenceId: string;
  personEmail: string;
  personName: string;
  from: string;
  to: string;
  mode: SickMode;
  moves: Move[];
  createdAt: string;
  undoneAt?: string;
};

const prefix = (c: string) => `tmax/autopilot/${c}/`;
const path = (c: string, id: string) => `${prefix(c)}${id}.json`;
const first = (n: string) => n.trim().split(/\s+/)[0] || n;
const low = (s?: string) => (s || "").trim().toLowerCase();
const place = (e: ScheduleEntry) => e.label || e.title;
const today = () => berlinDateStr(new Date());

/** Was der Tarif hergibt: Free nichts, Plus Vorschläge, Ultra auch automatisch. */
export function sickModeOf(company: Company): SickMode {
  const want = companyAutomations(company).sickMode;
  const tarif = tarifIdOf(company);
  if (tarif === "free") return "aus";
  return want === "auto" && tarif !== "ultra" ? "vorschlag" : want;
}

export async function listEvents(companyId: string): Promise<AutopilotEvent[]> {
  return (await listJson<AutopilotEvent>(prefix(companyId))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Wer kann? Schon verteilte Einsätze dieses Laufs zählen mit. */
function candidates(company: Company, people: PersonData[], entry: ScheduleEntry, not: string[], extra: Map<string, ScheduleEntry[]>) {
  const pool = people.filter((p) => !not.includes(low(p.user.email)));
  return scoreCandidates({ date: entry.date, startTime: entry.startTime, endTime: entry.endTime, siteName: place(entry) }, pool, planningSettings(company), extra, {
    allowUnknown: true,
    lastResort: company.ownerEmail,
    knows: true,
    limit: 4,
  });
}

async function moveTasks(companyId: string, from: string, to: string, entry: ScheduleEntry, only?: string[]): Promise<string[]> {
  const list = (await companyTasks(companyId)).filter(
    (t) => low(t.forEmail) === low(from) && t.date === entry.date && !t.completedAt && (only ? only.includes(t.id) : (entry.planId && t.planId === entry.planId) || low(t.siteName) === low(place(entry))),
  );
  for (const t of list) await updateJson<Task>(planTaskPath(t.id), (cur) => (cur ? { ...cur, forEmail: low(to) } : undefined));
  return list.map((t) => t.id);
}

async function book(company: Company, event: AutopilotEvent, move: Move, who: { email: string; name: string; reasons: string[] }): Promise<Move> {
  const owner = move.state === "gebucht" && move.toEmail ? move.toEmail : event.personEmail;
  const live = (await entriesAt(company.id, owner)).find((e) => e.id === move.entry.id);
  const entry = await moveEntry({ ...(live || move.entry), userEmail: low(owner), companyId: company.id, autopilot: { event: event.id, move: move.id } }, who.email, move.fromName);
  const taskIds = await moveTasks(company.id, owner, who.email, entry);
  await notifyUser({
    userEmail: who.email,
    companyId: company.id,
    kind: "cover.assigned",
    title: `Du springst ein: ${place(entry)}`,
    body: `${dayDe(entry.date)}, ${timeRange(entry)}, für ${first(move.fromName)}. Geht es nicht, öffne den Einsatz und sag kurz Bescheid.`,
    ref: { type: "shift", id: entry.id, email: low(who.email) },
  }).catch(() => undefined);
  return { ...move, entry, state: "gebucht", toEmail: low(who.email), toName: who.name, reasons: who.reasons, others: move.others.filter((o) => low(o.email) !== low(who.email)), taskIds: [...new Set([...(move.taskIds || []), ...taskIds])] };
}

const line = (m: Move) => `${dayDe(m.entry.date)} ${place(m.entry)}: ${m.toName ? first(m.toName) : "offen"}`;

/** Krankmeldung ist da: Einsätze sammeln, Ersatz suchen, je nach Stufe buchen. */
export async function handleSick(company: Company, absence: Absence): Promise<AutopilotEvent | null> {
  const mode = sickModeOf(company);
  if (mode === "aus" || absence.kind !== "krank" || absence.status === "abgelehnt") return null;
  if ((await listEvents(company.id)).some((e) => e.absenceId === absence.id && !e.undoneAt)) return null;
  const from = absence.from < today() ? today() : absence.from;
  const sick = low(absence.userEmail);
  const now = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  const entries = (await entriesAt(company.id, sick))
    // Was schon vorbei ist, braucht keinen Ersatz mehr.
    .filter((e) => e.date >= from && e.date <= absence.to && !(e.date === today() && (e.endTime || e.startTime) <= now))
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  if (mode === "auto" && absence.status === "beantragt") {
    // Ausdrücklich so eingestellt: die Meldung gilt, ohne dass jemand tippen muss.
    await updateJson<Absence>(absencePath(company.id, absence.id), (a) => (a?.status === "beantragt" ? { ...a, status: "genehmigt", decidedBy: "autopilot", decidedAt: new Date().toISOString() } : undefined));
  }
  if (!entries.length) return null;

  const people = await loadPeople(company);
  const event: AutopilotEvent = { id: randomUUID(), companyId: company.id, absenceId: absence.id, personEmail: sick, personName: absence.userName, from, to: absence.to, mode, moves: [], createdAt: new Date().toISOString() };
  const extra = new Map<string, ScheduleEntry[]>();
  for (const entry of entries) {
    const list = candidates(company, people, entry, [sick], extra);
    const top = list[0];
    let move: Move = { id: randomUUID(), entry, fromName: absence.userName, state: top ? "vorschlag" : "offen", others: list, declined: [] };
    if (top) {
      extra.set(low(top.email), [...(extra.get(low(top.email)) || []), { ...entry, userEmail: low(top.email) }]);
      move = mode === "auto" ? await book(company, event, move, top) : { ...move, toEmail: low(top.email), toName: top.name, reasons: top.reasons, others: list.slice(1) };
    }
    event.moves.push(move);
  }
  await putJson(path(company.id, event.id), event);

  const open = event.moves.filter((m) => m.state === "offen").length;
  const none = open === event.moves.length;
  const n = event.moves.length;
  const what = n === 1 ? "1 Einsatz" : `${n} Einsätze`;
  for (const email of await leadsOf(company)) {
    if (email === sick) continue;
    await notifyUser({
      userEmail: email,
      companyId: company.id,
      kind: "assignment",
      title: none ? `${first(absence.userName)} fällt aus, im Team ist niemand frei` : mode === "auto" ? `${first(absence.userName)} fällt aus, Nello hat umgeplant` : `${first(absence.userName)} fällt aus, Ersatz steht bereit`,
      body: none ? `${what} offen. ${MARKET_ON ? "Du kannst die Reinigung auch als Auftrag im Marktplatz vergeben." : "Frag dein Team direkt oder verschieb den Einsatz."}` : `${what}${open ? `, ${open} noch offen` : mode === "auto" ? ", alle besetzt" : ", ein Tipp genügt"}. ${event.moves.slice(0, 4).map(line).join(". ")}`,
      ref: { type: "autopilot", id: event.id, email },
    }).catch(() => undefined);
  }
  await recordAudit({ actorEmail: mode === "auto" ? "autopilot" : sick, actorName: mode === "auto" ? "Nello" : absence.userName, targetEmail: sick, action: "autopilot.run", summary: `Ausfall ${absence.userName}: ${what}, ${event.moves.filter((m) => m.state === "gebucht").length} automatisch neu besetzt, ${open} offen` });
  return event;
}

/** Leitung bestätigt einen Vorschlag oder wählt jemand anderen. Ohne move: alle Vorschläge. */
export async function confirmMoves(company: Company, eventId: string, by: { email: string; name: string }, moveId?: string, email?: string): Promise<AutopilotEvent | null> {
  const event = await getJson<AutopilotEvent>(path(company.id, eventId));
  if (!event || event.undoneAt) return event;
  const people = email ? await loadPeople(company) : [];
  for (const m of event.moves) {
    if (moveId ? m.id !== moveId : m.state !== "vorschlag") continue;
    const person = email ? people.find((p) => low(p.user.email) === low(email))?.user : m.toEmail ? { email: m.toEmail, name: m.toName || "" } : undefined;
    if (!person) continue;
    const prev = m.state === "gebucht" ? m.toEmail : undefined;
    if (prev === low(person.email)) continue;
    Object.assign(m, await book(company, event, m, { email: person.email, name: person.name, reasons: email ? m.others.find((o) => low(o.email) === low(email))?.reasons || ["Von dir gewählt"] : m.reasons || [] }));
    if (prev) await notifyUser({ userEmail: prev, companyId: company.id, kind: "assignment", title: "Einsatz hat sich erledigt", body: `${place(m.entry)} am ${dayDe(m.entry.date)} übernimmt jetzt jemand anderes.` }).catch(() => undefined);
  }
  await putJson(path(company.id, event.id), event);
  await recordAudit({ actorEmail: by.email, actorName: by.name, targetEmail: event.personEmail, action: "autopilot.confirm", summary: `Ersatz für ${event.personName} bestätigt` });
  return event;
}

/** Wer könnte einen einzelnen Einsatz übernehmen, den jemand nicht angetreten hat (lib/ausfall)? */
export async function coverChoices(company: Company, entry: ScheduleEntry, notEmail: string) {
  return candidates(company, await loadPeople(company), entry, [low(notEmail)], new Map());
}

/** Einen einzelnen Einsatz gleich umbuchen. Er steht danach wie jeder andere Ausfall im Verlauf und lässt sich zurücknehmen. */
export async function coverOne(company: Company, from: { email: string; name: string }, entry: ScheduleEntry, to: { email: string; name: string }, by: { email: string; name: string }): Promise<AutopilotEvent> {
  const others = await coverChoices(company, entry, from.email);
  const reasons = others.find((o) => low(o.email) === low(to.email))?.reasons || ["Von dir gewählt"];
  const event: AutopilotEvent = { id: randomUUID(), companyId: company.id, absenceId: `ausfall-${entry.id}`, personEmail: low(from.email), personName: from.name, from: entry.date, to: entry.date, mode: "vorschlag", moves: [], createdAt: new Date().toISOString() };
  const move: Move = { id: randomUUID(), entry, fromName: from.name, state: "offen", others, declined: [] };
  event.moves.push(await book(company, event, move, { ...to, reasons }));
  await putJson(path(company.id, event.id), event);
  await recordAudit({ actorEmail: by.email, actorName: by.name, targetEmail: low(from.email), action: "autopilot.confirm", summary: `${first(to.name)} springt ein für ${from.name}: „${place(entry)}" am ${entry.date}` }).catch(() => undefined);
  return event;
}

/** „Geht nicht" der einspringenden Person: der Nächste rückt nach, sonst ist es offen. */
export async function declineMove(company: Company, me: { email: string; name: string }, eventId: string, moveId: string): Promise<{ next?: string } | null> {
  const event = await getJson<AutopilotEvent>(path(company.id, eventId));
  const i = event ? event.moves.findIndex((m) => m.id === moveId && m.state === "gebucht" && m.toEmail === low(me.email)) : -1;
  if (!event || i < 0 || event.moves[i].entry.date < today()) return null;
  const m = event.moves[i];
  const declined = [...m.declined, low(me.email)];
  const people = await loadPeople(company);
  const next = candidates(company, people, m.entry, [event.personEmail, ...declined], new Map())[0];
  if (next && event.mode === "auto") event.moves[i] = { ...(await book(company, event, m, next)), declined };
  else {
    const back = await moveEntry({ ...m.entry, userEmail: low(me.email) }, event.personEmail);
    await moveTasks(company.id, me.email, event.personEmail, back, m.taskIds);
    event.moves[i] = { ...m, entry: back, state: next ? "vorschlag" : "offen", toEmail: next && low(next.email), toName: next?.name, reasons: next?.reasons, declined };
  }
  await putJson(path(company.id, event.id), event);
  for (const email of await leadsOf(company))
    if (email !== low(me.email))
      await notifyUser({ userEmail: email, companyId: company.id, kind: "assignment", title: next && event.mode === "auto" ? `${first(next.name)} übernimmt für ${first(me.name)}` : `${place(m.entry)} ist wieder offen`, body: `${first(me.name)} kann am ${dayDe(m.entry.date)} nicht einspringen.${next && event.mode !== "auto" ? ` ${first(next.name)} könnte.` : ""}`, ref: { type: "autopilot", id: event.id, email } }).catch(() => undefined);
  return { next: next && event.mode === "auto" ? next.name : undefined };
}

/** Auftrag im Marktplatz und Einsatz im Plan bleiben im Gleichschritt: gesucht, übernommen, wieder offen. */
export async function coverState(g: { id: string; companyId: string; cancelled?: boolean; cover?: { event: string; move: string }; bookings: { name: string; status: string }[] }): Promise<void> {
  if (!g.cover || !/^[\w-]{8,64}$/.test(g.cover.event)) return;
  const { event, move } = g.cover;
  const who = g.bookings.find((b) => b.status === "bestaetigt");
  await updateJson<AutopilotEvent>(path(g.companyId, event), (e) => {
    const m = e?.moves.find((x) => x.id === move);
    // Hat inzwischen jemand aus dem Team übernommen, bleibt das so.
    if (!e || !m || m.state === "gebucht" || m.state === "zurueck" || (m.gigId && m.gigId !== g.id && m.state === "markt")) return undefined;
    const { toEmail, toName, gigId: _g, ...rest } = m;
    void _g;
    const keep = m.state === "vorschlag" ? { toEmail, toName } : {};
    const next: Move = g.cancelled ? { ...rest, ...keep, state: m.state === "markt" ? "offen" : m.state } : who ? { ...rest, state: "markt", toName: who.name, gigId: g.id } : { ...rest, ...keep, state: m.state === "markt" ? "offen" : m.state, gigId: g.id };
    return { ...e, moves: e.moves.map((x) => (x.id === move ? next : x)) };
  });
}

/** Zurück auf den Stand davor, ab einem Tag (Standard: ab heute). */
export async function undoEvent(company: Company, eventId: string, by: { email: string; name: string }, after?: string): Promise<AutopilotEvent | null> {
  const event = await getJson<AutopilotEvent>(path(company.id, eventId));
  if (!event) return null;
  for (const m of event.moves) {
    if (m.state !== "gebucht" || !m.toEmail || m.entry.date < today() || (after && m.entry.date <= after)) continue;
    const live = (await entriesAt(company.id, m.toEmail)).find((e) => e.id === m.entry.id);
    if (!live) continue;
    const { autopilot: _a, coverFrom: _c, coverAt: _t, ...rest } = live;
    void _a;
    void _c;
    m.entry = await moveEntry(rest, event.personEmail);
    await moveTasks(company.id, m.toEmail, event.personEmail, m.entry, m.taskIds);
    await notifyUser({ userEmail: m.toEmail, companyId: company.id, kind: "assignment", title: "Du musst nicht einspringen", body: `${place(m.entry)} am ${dayDe(m.entry.date)} hat sich erledigt. Danke, dass du bereit warst.` }).catch(() => undefined);
    m.state = "zurueck";
  }
  if (!after) event.undoneAt = new Date().toISOString();
  await putJson(path(company.id, event.id), event);
  await recordAudit({ actorEmail: by.email, actorName: by.name, targetEmail: event.personEmail, action: "autopilot.undo", summary: `Umplanung für ${event.personName} zurückgenommen${after ? ` ab ${dayDe(addDays(after, 1))}` : ""}` });
  return event;
}

/** Früher wieder fit: Krankmeldung endet, die Einsätze danach kommen zurück. */
export async function backToWork(company: Company, absence: Absence, lastDay: string, me: { email: string; name: string }): Promise<Absence> {
  const updated: Absence = { ...absence, to: lastDay < absence.from ? absence.from : lastDay };
  await putJson(absencePath(company.id, absence.id), updated);
  const event = (await listEvents(company.id)).find((e) => e.absenceId === absence.id && !e.undoneAt);
  if (event) await undoEvent(company, event.id, me, lastDay);
  for (const email of await leadsOf(company))
    if (email !== low(me.email)) await notifyUser({ userEmail: email, companyId: company.id, kind: "absence.request", title: `${first(me.name)} ist wieder da`, body: `Ab ${dayDe(addDays(lastDay, 1))} gilt wieder der normale Plan.` }).catch(() => undefined);
  return updated;
}

/** Nächste Woche von selbst planen: donnerstags ab 10 Uhr, einmal je Woche (Ultra). */
export async function autoWeek(company: Company): Promise<boolean> {
  if (tarifIdOf(company) !== "ultra" || !companyAutomations(company).weekPlan) return false;
  const now = new Date();
  const wd = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short" }).format(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hour12: false }).format(now));
  if (wd !== "Thu" || hour < 10) return false;
  const monday = addDays(today(), 4);
  const mark = `tmax/meta/autoweek-${company.id}-${monday}.json`;
  if (await getJson(mark).catch(() => null)) return false;
  await putJson(mark, { at: now.toISOString() });
  const run = await createRun({ company, from: monday, to: addDays(monday, 6), trigger: "manual", createdBy: "autopilot" });
  if (run.proposals.length) await autoApplyRun({ company, runId: run.id, decidedBy: "autopilot" });
  return run.proposals.length > 0;
}
