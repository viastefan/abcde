/**
 * Alles, was die App kann, auch für Nello und jede verbundene KI (Stefan, 01.01.2027, 13:42: „Der hat vollen Zugriff auf alle
 * Funktionen … schau mal auf den nächsten Termin, sag den ab"). Jedes Werkzeug ruft genau den Weg auf, den auch die App nimmt:
 * gleiche Rechte, gleiche Prüfungen, gleiche Mitteilungen an Team und Leitung. Hier steht keine zweite Fachlogik.
 * Bewusst nicht dabei: Schicht starten und beenden, Krankheit, Unfall, Lohn, Personen entfernen, Rollen, Objekte löschen, Zahlungen, Passwörter.
 */
import { actAs } from "../acting";
import { healthTalk } from "../ai/health";
import { companyMembers, companyOfUser, leadsCompany } from "../company";
import { findUser } from "../auth";
import { findAddresses } from "../geocode";
import { dayDe } from "../shift-request";
import { entriesAt } from "../workdata";
import { weather } from "../wetter";
import type { Company, ScheduleEntry, StoredUser } from "../types";
import type { McpContext, ToolDef, ToolResult } from "./tools";

type Args = Record<string, unknown>;
type Json = Record<string, unknown>;
type Mod = Record<string, unknown>;
type Who = { name: string; email: string };
type Firm = { user: StoredUser; company: Company };

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const low = (v: unknown) => str(v, 200).toLowerCase();
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const fail = (error: string, extra: Json = {}): ToolResult => ({ ok: false, data: { error, ...extra }, summary: error });
const good = (data: Json, summary: string, targetEmail?: string): ToolResult => ({ ok: true, data, summary, ...(targetEmail ? { targetEmail } : {}) });
const berlin = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
};
const isLead = (c: Firm) => leadsCompany(c.user, c.company);

/** Einen Weg der App im Namen der Person gehen. */
export async function app(ctx: Firm, load: () => Promise<Mod>, method: "GET" | "POST" | "PATCH", input: Json = {}): Promise<{ ok: boolean; d: Json }> {
  // Ein Konto kann bei mehreren Betrieben sein: Die Verbindung gilt für ihren Betrieb, nie für den zufällig gerade gewählten.
  const now = await findUser(ctx.user.email);
  if (!now || (await companyOfUser(now))?.id !== ctx.company.id) return { ok: false, d: { error: `In der App ist gerade ein anderer Betrieb gewählt. Wechsle dort zu ${ctx.company.name}.` } };
  const go = (await load())[method] as ((r: Request) => Promise<Response>) | undefined;
  if (!go) return { ok: false, d: { error: "Das geht hier nicht." } };
  const q = new URLSearchParams(Object.entries(input).flatMap(([k, v]) => (v === undefined || v === "" ? [] : [[k, String(v)]]))).toString();
  const req = method === "GET" ? new Request(`http://stundello.local/${q ? `?${q}` : ""}`) : new Request("http://stundello.local/", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
  const res = await actAs({ id: now.id, email: now.email, name: now.name, role: now.role }, () => go(req));
  return { ok: res.ok, d: ((await res.json().catch(() => ({}))) || {}) as Json };
}
const why = (d: Json) => str(d.error) || "Das hat nicht geklappt.";

/* ── Bilder, Dateien und interne Wege bleiben hier ───────────────────── */
const HIDE = /photo|avatar|url$|link|^code$|inviteCode|^history$|signature|token|password|^geo|lat$|lng$|iban|account/i;
const slim = (v: unknown, deep = 0): unknown => {
  if (typeof v === "string") return v.startsWith("data:") ? undefined : v.slice(0, 1200);
  if (Array.isArray(v)) return v.slice(0, 120).map((x) => slim(x, deep + 1));
  if (v && typeof v === "object") return deep > 5 ? undefined : Object.fromEntries(Object.entries(v).flatMap(([k, x]) => { const y = HIDE.test(k) ? undefined : slim(x, deep + 1); return y === undefined || y === null || y === "" ? [] : [[k, y]]; }));
  return v;
};
const list = (v: unknown) => (Array.isArray(v) ? (v as Json[]) : []);
const pick = (o: Json, ...keys: string[]) => slim(Object.fromEntries(keys.map((k) => [k, o[k]]))) as Json;

/* ── Personen, Objekte und Einsätze finden ───────────────────────────── */
async function staff(c: Firm): Promise<Who[]> {
  const owner = await findUser(c.company.ownerEmail);
  const all = [...(owner ? [owner] : []), ...(await companyMembers(c.company.id)).filter((m) => m.memberRole !== "client")];
  return [...new Map(all.map((m) => [m.email.toLowerCase(), { name: m.name, email: m.email.toLowerCase() }])).values()];
}
/** E-Mail oder Name. Mehrdeutig heißt: nachfragen, nie raten. */
export function matchPerson(people: Who[], wanted: unknown): Who | { error: string } {
  const w = low(wanted), part = (n: string) => n.toLowerCase().split(/\s+/);
  const hit = people.find((p) => p.email === w) || people.find((p) => p.name.toLowerCase() === w);
  if (hit) return hit;
  const some = people.filter((p) => part(p.name).includes(w) || p.name.toLowerCase().startsWith(w));
  if (some.length === 1) return some[0];
  return { error: some.length ? `Wen meinst du: ${some.map((p) => p.name).join(", ")}?` : `${str(wanted, 80)} gehört nicht zu dieser Firma.` };
}
async function person(c: Firm, wanted: unknown): Promise<Who | { error: string }> {
  const mine = c.user.email.toLowerCase();
  if (!str(wanted)) return { name: c.user.name, email: mine };
  const p = matchPerson(await staff(c), wanted);
  return "error" in p || p.email === mine || isLead(c) ? p : { error: "Für andere Personen darf das nur die Leitung." };
}
function site(c: Firm, wanted: unknown) {
  const w = low(wanted), all = c.company.sites || [];
  const some = all.filter((s) => s.name.toLowerCase().includes(w));
  return w ? all.find((s) => s.name.trim().toLowerCase() === w) || (some.length === 1 ? some[0] : undefined) : undefined;
}
type Found = { e: ScheduleEntry; who: Who };
const words = ({ e, who }: Found, mine: string) => `${who.email === mine ? "" : `${who.name}, `}${e.label || e.title}, ${dayDe(e.date)}, ${[e.startTime, e.endTime].filter(Boolean).join("–")} Uhr`;
const brief = ({ e, who }: Found) => ({ entryId: e.id, person: who.name, email: who.email, tag: e.date, von: e.startTime, bis: e.endTime, objekt: e.label || e.title, ...(e.request ? { anfrage: pick(e.request as unknown as Json, "kind", "status", "note", "date", "startTime", "endTime") } : {}) });
async function coming(c: Firm, people: Who[]): Promise<Found[]> {
  const now = berlin();
  const all = (await Promise.all(people.map(async (who) => (await entriesAt(c.company.id, who.email)).map((e) => ({ e, who }))))).flat();
  return all.filter(({ e }) => e.date > now.date || (e.date === now.date && (e.endTime && e.endTime > e.startTime ? e.endTime : e.startTime) > now.time)).sort((a, b) => `${a.e.date}${a.e.startTime}`.localeCompare(`${b.e.date}${b.e.startTime}`));
}
/** Ein Einsatz aus entryId oder aus Person, Tag, Uhrzeit, Objekt. Ohne Angaben: der nächste. Passen mehrere, kommt die Liste zurück. */
async function findShift(c: Firm, a: Args): Promise<Found | { error: string; auswahl?: unknown }> {
  const lead = isLead(c), everyone = await staff(c), mine = c.user.email.toLowerCase();
  if (str(a.entryId)) {
    for (const who of lead ? everyone : everyone.filter((p) => p.email === mine)) {
      const e = (await entriesAt(c.company.id, who.email)).find((x) => x.id === str(a.entryId));
      if (e) return { e, who };
    }
    return { error: "Diesen Einsatz gibt es nicht mehr." };
  }
  const who = await person(c, a.forEmail);
  if ("error" in who) return who;
  const detailed = Boolean(str(a.date) || str(a.startTime) || str(a.siteName));
  // Die Leitung meint ohne Namen oft jemanden aus dem Team: dann im ganzen Plan suchen, aber nur ein eindeutiger Treffer zählt.
  let hits = await coming(c, [who]);
  if (!str(a.forEmail) && lead && (detailed || !hits.length)) hits = await coming(c, everyone);
  const fits = hits.filter(({ e }) => (!str(a.date) || e.date === a.date) && (!str(a.startTime) || e.startTime === a.startTime) && (!str(a.siteName) || `${e.label || ""} ${e.title}`.toLowerCase().includes(low(a.siteName))));
  if (!fits.length) return { error: detailed ? "So einen Einsatz finde ich nicht." : "Es ist kein Einsatz geplant.", auswahl: hits.slice(0, 6).map(brief) };
  const clear = fits.length === 1 || (!detailed && new Set(fits.map((f) => f.who.email)).size === 1);
  return clear ? fits[0] : { error: `Welcher davon: ${fits.slice(0, 5).map((f) => words(f, mine)).join(" · ")}?`, auswahl: fits.slice(0, 6).map(brief) };
}
/** Krankheit geht nie in eine Notiz, die eine KI schreibt. */
const reason = (c: Firm, v: unknown) => { const t = str(v, 300); return t && !healthTalk(t, (c.company.sites || []).map((s) => s.name)) ? t : undefined; };

/* ── Die Wege ────────────────────────────────────────────────────────── */
const R = {
  assign: () => import("@/app/api/admin/assign/route") as Promise<Mod>,
  request: () => import("@/app/api/schedule/request/route") as Promise<Mod>,
  tasks: () => import("@/app/api/tasks/route") as Promise<Mod>,
  devices: () => import("@/app/api/devices/route") as Promise<Mod>,
  keys: () => import("@/app/api/keys/route") as Promise<Mod>,
  complaints: () => import("@/app/api/complaints/route") as Promise<Mod>,
  materials: () => import("@/app/api/materials/route") as Promise<Mod>,
  absences: () => import("@/app/api/absences/route") as Promise<Mod>,
  company: () => import("@/app/api/company/route") as Promise<Mod>,
  contracts: () => import("@/app/api/contracts/route") as Promise<Mod>,
  invoices: () => import("@/app/api/invoices/route") as Promise<Mod>,
  inspections: () => import("@/app/api/inspections/route") as Promise<Mod>,
  ratings: () => import("@/app/api/ratings/route") as Promise<Mod>,
  documents: () => import("@/app/api/documents/route") as Promise<Mod>,
  notes: () => import("@/app/api/notes/route") as Promise<Mod>,
  chat: () => import("@/app/api/chat/route") as Promise<Mod>,
  invitations: () => import("@/app/api/admin/invitations/route") as Promise<Mod>,
  aiPlan: () => import("@/app/api/ai/plan/route") as Promise<Mod>,
  cancel: () => import("@/app/api/schedule/cancel/route") as Promise<Mod>,
};

const t = (description: string, more: Json = {}) => ({ type: "string", description, ...more });
const one = (values: string[], description: string) => t(description, { enum: values });
const PERSON = { forEmail: t("E-Mail oder Name der Person. Leer: die handelnde Person. Andere nur als Leitung.") };
const SHIFT = {
  entryId: t("Kennung aus stundello_schedule_list. Ist sie bekannt, immer diese nehmen."), ...PERSON,
  date: t("Tag YYYY-MM-DD (statt entryId)"), startTime: t("Beginn HH:MM (statt entryId)"), siteName: t("Objekt (statt entryId)"),
};
const tool = (name: string, description: string, properties: Json, required: string[], run: ToolDef["run"]): ToolDef => ({
  name: `schifta_${name}`, description, inputSchema: { type: "object", ...(required.length ? { required } : {}), properties }, run,
});
const onlyLead = (c: Firm) => (isLead(c) ? null : fail("Das darf nur die Leitung."));
/** Ein Datensatz aus einer Liste der App: über die Kennung oder einen eindeutigen Namen. */
function record(all: Json[], id: unknown, name: unknown, ...fields: string[]): Json | { error: string } {
  const hit = all.find((x) => str(id) && x.id === str(id));
  if (hit) return hit;
  const w = low(name), some = w ? all.filter((x) => fields.some((f) => low(x[f]).includes(w))) : [];
  const exact = some.filter((x) => fields.some((f) => low(x[f]) === w));
  if (exact.length === 1 || some.length === 1) return exact[0] || some[0];
  return { error: some.length ? `Welches davon: ${some.slice(0, 6).map((x) => str(x[fields[0]], 60)).join(", ")}?` : "Das finde ich nicht." };
}

export const MORE_TOOLS: ToolDef[] = [
  tool("weather", "Das Wetter: jetzt und die nächsten sieben Tage, für ein Objekt der Firma oder irgendeinen Ort. Auch für Fragen wie „Scheint heute die Sonne in Simbach?“.", { ort: t("Stadt oder Adresse, wie die Person sie sagt"), siteName: t("Objekt der Firma (statt ort)") }, [], async (c, a) => {
    const s = site(c, a.siteName || a.ort) || (!str(a.ort) ? (c.company.sites || []).find((x) => x.lat && x.lng) : undefined);
    const w = await weather(s?.lat && s.lng ? { place: s.name, lat: s.lat, lng: s.lng } : { place: str(a.ort || a.siteName, 120) });
    return "error" in w ? fail(w.error) : good(w, `Wetter für ${w.ort} gelesen`);
  }),

  /* Plan */
  tool("schedule_cancel", "Einen Einsatz absagen, zum Beispiel „sag den nächsten Termin ab“. Ohne Angaben ist es der nächste Einsatz der Person. Die Leitung streicht ihn sofort, die Person bekommt Bescheid. Hat die Leitung den Einsatz geplant und sagt eine Arbeitskraft ab, geht eine Anfrage an die Leitung; bis dahin gilt der Einsatz.", { ...SHIFT, note: t("Kurzer Grund für die Leitung, nie Krankheit (optional)") }, [], async (c, a) => {
    const f = await findShift(c, a);
    if ("error" in f) return fail(f.error, { auswahl: f.auswahl });
    const mine = c.user.email.toLowerCase(), say = words(f, mine);
    const r = isLead(c) ? await app(c, R.assign, "POST", { kind: "schedule.delete", forEmail: f.who.email, entryId: f.e.id }) : await app(c, R.request, "POST", { id: f.e.id, kind: "absage", note: reason(c, a.note) });
    if (!r.ok) return fail(why(r.d));
    const gone = r.d.deleted === true;
    return good({ einsatz: brief(f), stand: gone ? "abgesagt" : "angefragt", hinweis: gone ? (f.who.email === mine ? "Aus dem Plan genommen." : `${f.who.name} hat Bescheid bekommen.`) : "Die Leitung entscheidet, bis dahin gilt der Einsatz." }, gone ? `Abgesagt: ${say}` : `Absage angefragt: ${say}`, f.who.email);
  }),
  tool("schedule_update", "Uhrzeit, Titel oder Objekt eines Einsatzes ändern (gleicher Tag, gleiche Person). Anderer Tag oder andere Person: stundello_schedule_move. Nur Leitung.", { ...SHIFT, newStart: t("Neuer Beginn HH:MM"), newEnd: t("Neues Ende HH:MM"), newTitle: t("Neuer Titel"), newSite: t("Neues Objekt") }, [], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const f = await findShift(c, a);
    if ("error" in f) return fail(f.error, { auswahl: f.auswahl });
    const s = str(a.newSite) ? site(c, a.newSite) : undefined;
    if (str(a.newSite) && !s) return fail("Dieses Objekt gibt es nicht.");
    const next = { startTime: str(a.newStart) || f.e.startTime, endTime: str(a.newEnd) || f.e.endTime, title: str(a.newTitle, 120) || (s && f.e.title === f.e.label ? s.name : f.e.title), label: s?.name ?? f.e.label ?? "" };
    const r = await app(c, R.assign, "POST", { kind: "schedule.update", forEmail: f.who.email, entryId: f.e.id, ...next });
    return r.ok ? good({ einsatz: brief({ who: f.who, e: { ...f.e, ...next } }) }, `Geändert: ${words({ who: f.who, e: { ...f.e, ...next } }, c.user.email.toLowerCase())}`, f.who.email) : fail(why(r.d));
  }),
  tool("schedule_request", "Als Arbeitskraft zum eigenen Einsatz etwas wünschen: andere Zeit anfragen, der Leitung eine Frage stellen oder die offene Anfrage zurückziehen. Absagen: stundello_schedule_cancel.", { ...SHIFT, art: one(["verschieben", "frage", "zurueckziehen"], "Was gewünscht ist"), newDate: t("Neuer Tag YYYY-MM-DD"), newStart: t("Neuer Beginn HH:MM"), newEnd: t("Neues Ende HH:MM"), note: t("Grund oder Frage, nie Krankheit") }, ["art"], async (c, a) => {
    const f = await findShift(c, { ...a, forEmail: undefined });
    if ("error" in f) return fail(f.error, { auswahl: f.auswahl });
    if (f.who.email !== c.user.email.toLowerCase()) return fail("Einsätze anderer verschiebst du mit stundello_schedule_move.");
    const r = await app(c, R.request, "POST", { id: f.e.id, kind: a.art, note: reason(c, a.note), date: str(a.newDate) || f.e.date, startTime: str(a.newStart) || f.e.startTime, endTime: str(a.newEnd) || undefined });
    return r.ok ? good({ einsatz: brief(f), antwort: r.d.message }, `${a.art === "frage" ? "Frage gesendet" : a.art === "verschieben" ? "Neue Zeit gewünscht" : "Anfrage zurückgezogen"}: ${words(f, f.who.email)}`) : fail(why(r.d));
  }),
  tool("requests_list", "Offene Absagen und Wünsche zu Einsätzen: die Leitung sieht alle, sonst nur die eigenen.", {}, [], async (c) => {
    const mine = c.user.email.toLowerCase(), people = isLead(c) ? await staff(c) : [{ name: c.user.name, email: mine }];
    const open = (await coming(c, people)).filter((f) => f.e.request?.status === "offen").map(brief);
    return good({ offen: open }, `Anfragen gelesen (${open.length})`);
  }),
  tool("schedule_request_decide", "Über eine Absage oder einen Zeitwunsch entscheiden. Die Person bekommt Bescheid. Nur Leitung.", { ...SHIFT, decision: one(["genehmigt", "abgelehnt"], "Entscheidung"), answer: t("Kurze Antwort an die Person (optional)") }, ["decision"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const f = await findShift(c, a);
    if ("error" in f) return fail(f.error, { auswahl: f.auswahl });
    const r = await app(c, R.request, "PATCH", { id: f.e.id, email: f.who.email, decision: a.decision, answer: reason(c, a.answer) });
    return r.ok ? good({ einsatz: brief(f), entscheidung: a.decision }, `${f.e.request?.kind === "absage" ? "Absage" : "Zeitwunsch"} ${a.decision}: ${words(f, "")}`, f.who.email) : fail(why(r.d));
  }),

  /* Aufgaben */
  tool("task_update", "Eine Aufgabe ändern: Titel, Tag, Uhrzeit, Notiz, Dringlichkeit, Foto-Pflicht.", { taskId: t("Kennung aus stundello_tasks_list"), taskTitle: t("oder der Titel der Aufgabe"), title: t("Neuer Titel"), date: t("Neuer Tag YYYY-MM-DD"), dueTime: t("Bis HH:MM"), note: t("Neue Notiz"), priority: one(["hoch", "normal"], "Dringlichkeit"), needsPhoto: { type: "boolean", description: "Foto verlangen" } }, [], async (c, a) => {
    const x = record(list((await app(c, R.tasks, "GET")).d.tasks), a.taskId, a.taskTitle, "title");
    if ("error" in x) return fail(String(x.error));
    const r = await app(c, R.tasks, "PATCH", { id: x.id, action: "update", title: a.title, date: a.date, dueTime: a.dueTime, note: a.note, priority: a.priority, needsPhoto: a.needsPhoto });
    return r.ok ? good({ task: pick((r.d.task || {}) as Json, "id", "title", "date", "dueTime", "note", "priority", "forEmail") }, `Aufgabe geändert: ${str(a.title) || str(x.title)}`, str(x.forEmail)) : fail(why(r.d));
  }),
  tool("task_done", "Bereiche einer Aufgabe abhaken und die Aufgabe abgeben, wenn die Person sagt, dass sie fertig ist. Verlangt die Aufgabe ein Foto, geht das nur in der App.", { taskId: t("Kennung der Aufgabe"), taskTitle: t("oder der Titel"), area: t("Nur diesen Bereich abhaken. Leer: alles und abgeben.") }, [], async (c, a) => {
    const x = record(list((await app(c, R.tasks, "GET")).d.tasks), a.taskId, a.taskTitle, "title");
    if ("error" in x) return fail(String(x.error));
    const areas = list(x.areas), one = str(a.area) ? record(areas, "", a.area, "label") : null;
    if (one && "error" in one) return fail(String(one.error));
    for (const r of one ? [one as Json] : areas.filter((y) => !y.done)) {
      const go = await app(c, R.tasks, "PATCH", { id: x.id, action: "toggle", areaId: r.id, done: true });
      if (!go.ok) return fail(why(go.d));
    }
    if (one) return good({ aufgabe: x.title, erledigt: (one as Json).label }, `Abgehakt: ${str((one as Json).label)} (${str(x.title)})`);
    const end = await app(c, R.tasks, "PATCH", { id: x.id, action: "finish" });
    return end.ok ? good({ aufgabe: x.title, stand: "abgegeben" }, `Aufgabe abgegeben: ${str(x.title)}`) : fail(why(end.d));
  }),
  tool("task_delete", "Eine Aufgabe löschen. Die Leitung jede, sonst nur selbst angelegte.", { taskId: t("Kennung der Aufgabe"), taskTitle: t("oder der Titel") }, [], async (c, a) => {
    const x = record(list((await app(c, R.tasks, "GET")).d.tasks), a.taskId, a.taskTitle, "title");
    if ("error" in x) return fail(String(x.error));
    const r = await app(c, R.tasks, "PATCH", { id: x.id, action: "delete" });
    return r.ok ? good({ geloescht: x.title }, `Aufgabe gelöscht: ${str(x.title)}`, str(x.forEmail)) : fail(why(r.d));
  }),

  /* Geräte und Schlüssel */
  tool("devices_list", "Geräte: Art, Objekt, Wartung, Defekte, wer sie gerade hat.", {}, [], async (c) => {
    const r = await app(c, R.devices, "GET");
    return r.ok ? good({ geraete: list(r.d.devices).map((d) => pick(d, "id", "name", "kind", "siteName", "count", "maintenanceDate", "due", "note", "defects", "loan")), arten: r.d.kinds }, `Geräte gelesen (${list(r.d.devices).length})`) : fail(why(r.d));
  }),
  tool("device_save", "Gerät anlegen, ändern, löschen, ausleihen, zurückgeben oder einen Defekt als behoben melden. Anlegen, ändern, löschen und Defekt beheben nur Leitung.", { art: one(["anlegen", "aendern", "loeschen", "ausleihen", "zurueck", "defekt_behoben"], "Was geschieht"), deviceId: t("Kennung aus stundello_devices_list"), name: t("Name des Geräts"), kind: t("Art, z. B. Staubsauger"), siteName: t("Objekt, beim Ausleihen das Ziel"), maintenanceDate: t("Nächste Wartung YYYY-MM-DD"), until: t("Ausgeliehen bis YYYY-MM-DD"), note: t("Notiz"), count: { type: "integer", description: "Anzahl" } }, ["art"], async (c, a) => {
    const s = str(a.siteName) ? site(c, a.siteName) : undefined;
    if (str(a.siteName) && !s) return fail("Dieses Objekt gibt es nicht.");
    if (a.art === "anlegen") {
      const r = await app(c, R.devices, "POST", { name: a.name, kind: str(a.kind) || "Sonstiges", siteId: s?.id, maintenanceDate: a.maintenanceDate, note: a.note, count: a.count });
      return r.ok ? good({ geraet: pick((r.d.device || {}) as Json, "id", "name", "kind", "siteName") }, `Gerät angelegt: ${str(a.name)}`) : fail(why(r.d));
    }
    const x = record(list((await app(c, R.devices, "GET")).d.devices), a.deviceId, a.name, "name");
    if ("error" in x) return fail(String(x.error));
    const open = list(x.defects).find((d) => !d.doneAt);
    const does: Record<string, Json> = {
      aendern: { action: "update", name: str(a.name) || x.name, kind: str(a.kind) || x.kind, siteId: s?.id ?? x.siteId, maintenanceDate: a.maintenanceDate ?? x.maintenanceDate, note: a.note ?? x.note, ...(a.count ? { count: a.count } : {}) },
      loeschen: { action: "delete" }, ausleihen: { action: "loan", siteId: s?.id, until: a.until }, zurueck: { action: "loanReturn" }, defekt_behoben: { action: "defectDone", defectId: open?.id },
    };
    const does1 = does[str(a.art)];
    if (!does1) return fail("Das geht hier nicht.");
    if (a.art === "defekt_behoben" && !open) return fail("An diesem Gerät ist kein Defekt offen.");
    const r = await app(c, R.devices, "PATCH", { id: x.id, ...does1 });
    return r.ok ? good({ geraet: str(a.name) || x.name, stand: a.art }, `Gerät ${{ aendern: "geändert", loeschen: "gelöscht", ausleihen: "ausgeliehen", zurueck: "zurückgegeben", defekt_behoben: "wieder in Ordnung" }[str(a.art)]}: ${str(x.name)}`) : fail(why(r.d));
  }),
  tool("device_defect", "Ein Gerät ist kaputt: melden. Die Leitung erfährt es sofort. Fotos gehen in der App.", { deviceId: t("Kennung des Geräts"), name: t("oder der Name"), text: t("Was ist kaputt"), siteName: t("Objekt (optional)") }, ["text"], async (c, a) => {
    const x = record(list((await app(c, R.devices, "GET")).d.devices), a.deviceId, a.name, "name", "kind");
    const r = "error" in x ? await app(c, R.devices, "POST", { action: "defectNew", name: str(a.name) || "Gerät", siteName: a.siteName, text: a.text }) : await app(c, R.devices, "PATCH", { id: x.id, action: "defect", text: a.text });
    return r.ok ? good({ gemeldet: true }, `Defekt gemeldet: ${"error" in x ? str(a.name) || "Gerät" : str(x.name)}`) : fail(why(r.d));
  }),
  tool("keys_list", "Schlüssel: welcher zu welchem Objekt gehört und wer ihn hat. Sonst nur die eigenen.", {}, [], async (c) => {
    const r = await app(c, R.keys, "GET");
    return r.ok ? good({ schluessel: list(r.d.keys).map((k) => pick(k, "id", "siteName", "label", "holderName", "issuedAt", "note")) }, `Schlüssel gelesen (${list(r.d.keys).length})`) : fail(why(r.d));
  }),
  tool("key", "Schlüssel anlegen, ausgeben, zurücknehmen oder löschen. Nur Leitung.", { art: one(["anlegen", "ausgeben", "zurueck", "loeschen"], "Was geschieht"), keyId: t("Kennung aus stundello_keys_list"), siteName: t("Objekt"), label: t("Name des Schlüssels"), forEmail: t("Ausgeben an: E-Mail oder Name"), count: { type: "integer", description: "Wie viele anlegen" } }, ["art"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const s = str(a.siteName) ? site(c, a.siteName) : undefined;
    if (a.art === "anlegen") {
      if (!s) return fail("Zu welchem Objekt gehört der Schlüssel?");
      const r = await app(c, R.keys, "POST", { action: "add", siteName: s.name, label: a.label, count: a.count });
      return r.ok ? good({ angelegt: list(r.d.keys).map((k) => pick(k, "id", "siteName", "label")) }, `Schlüssel angelegt: ${s.name}`) : fail(why(r.d));
    }
    const all = list((await app(c, R.keys, "GET")).d.keys).filter((k) => !s || k.siteName === s.name);
    const use = str(a.keyId) ? all : all.filter((k) => (a.art === "ausgeben" ? !k.holderEmail : a.art === "zurueck" ? Boolean(k.holderEmail) : true));
    const x = use.length === 1 && !str(a.label) ? use[0] : record(use, a.keyId, a.label || a.siteName, "label", "siteName");
    if ("error" in x) return fail(String(x.error));
    const who = a.art === "ausgeben" ? matchPerson(await staff(c), a.forEmail) : null;
    if (who && "error" in who) return fail(who.error);
    const r = await app(c, R.keys, "POST", { action: { ausgeben: "issue", zurueck: "return", loeschen: "remove" }[str(a.art)] || "", id: x.id, email: who && !("error" in who) ? who.email : undefined });
    return r.ok ? good({ schluessel: x.label, objekt: x.siteName, stand: a.art }, `Schlüssel ${{ ausgeben: `an ${who && !("error" in who) ? who.name : ""} ausgegeben`, zurueck: "zurückgenommen", loeschen: "gelöscht" }[str(a.art)]}: ${str(x.siteName)}, ${str(x.label)}`) : fail(why(r.d));
  }),

  /* Qualität */
  tool("complaints_list", "Beanstandungen mit Stand und wer zuständig ist.", { offen: { type: "boolean", description: "Nur was noch nicht erledigt ist" } }, [], async (c, a) => {
    const r = await app(c, R.complaints, "GET");
    const all = list(r.d.complaints).filter((x) => a.offen !== true || x.status !== "erledigt");
    return r.ok ? good({ beanstandungen: all.map((x) => pick(x, "id", "siteName", "room", "text", "status", "note", "assigneeName", "fromName", "createdAt")) }, `Beanstandungen gelesen (${all.length})`) : fail(why(r.d));
  }),
  tool("complaint_update", "Eine Beanstandung bearbeiten: Stand setzen, Rückmeldung schreiben, jemandem zuteilen (Zuteilen nur Leitung).", { complaintId: t("Kennung aus stundello_complaints_list"), siteName: t("oder das Objekt, wenn es dort nur eine gibt"), status: one(["offen", "in_arbeit", "erledigt"], "Neuer Stand"), note: t("Rückmeldung"), assigneeEmail: t("Zuteilen an: E-Mail oder Name") }, [], async (c, a) => {
    const x = record(list((await app(c, R.complaints, "GET")).d.complaints), a.complaintId, a.siteName, "siteName", "text");
    if ("error" in x) return fail(String(x.error));
    const who = str(a.assigneeEmail) ? matchPerson(await staff(c), a.assigneeEmail) : null;
    if (who && "error" in who) return fail(who.error);
    const r = await app(c, R.complaints, "PATCH", { id: x.id, status: a.status, note: a.note, ...(who && !("error" in who) ? { assigneeEmail: who.email } : {}) });
    return r.ok ? good({ beanstandung: pick((r.d.complaint || {}) as Json, "id", "siteName", "status", "note", "assigneeName") }, `Beanstandung ${str(x.siteName)}: ${[str(a.status).replace("_", " "), who && !("error" in who) ? `an ${who.name}` : ""].filter(Boolean).join(", ") || "Rückmeldung"}`) : fail(why(r.d));
  }),
  tool("inspections_list", "Kontrollen und Rundgänge: Objekt, Bereiche, Zustand, Hinweise. Nur Leitung.", { siteName: t("Nur dieses Objekt (optional)") }, [], async (c, a) => {
    const r = await app(c, R.inspections, "GET");
    const all = list(r.d.inspections).filter((x) => !str(a.siteName) || low(x.site).includes(low(a.siteName))).slice(0, 30);
    return r.ok ? good({ kontrollen: all.map((x) => pick(x, "id", "site", "at", "byName", "areas", "note", "rating")) }, `Kontrollen gelesen (${all.length})`) : fail(why(r.d));
  }),
  tool("ratings_list", "Bewertungen der Kunden: Schnitt je Objekt und die letzten Stimmen. Nur Leitung.", {}, [], async (c) => {
    const no = onlyLead(c); if (no) return no;
    const r = await app(c, R.ratings, "GET");
    return r.ok ? good({ bewertungen: slim({ ...r.d, items: list(r.d.items).slice(0, 30) }) }, "Bewertungen gelesen") : fail(why(r.d));
  }),
  tool("rating_act", "Auf eine Bewertung reagieren: Lob an das Team weitergeben oder aus einer schwachen Bewertung eine Beanstandung machen. Nur Leitung.", { ratingId: t("Kennung aus stundello_ratings_list"), art: one(["lob_weitergeben", "beanstandung"], "Was geschieht") }, ["ratingId", "art"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const r = await app(c, R.ratings, "POST", a.art === "beanstandung" ? { follow: a.ratingId } : { praise: a.ratingId });
    return r.ok ? good(slim(r.d) as Json, a.art === "beanstandung" ? "Aus der Bewertung wurde eine Beanstandung" : "Lob an das Team weitergegeben") : fail(why(r.d));
  }),
  tool("notes_list", "Notizen, Schäden und Übergaben zu den Objekten.", { siteName: t("Nur dieses Objekt"), offen: { type: "boolean", description: "Nur offene Schäden" }, suche: t("Suchwort") }, [], async (c, a) => {
    const r = await app(c, R.notes, "GET", { site: a.siteName ? site(c, a.siteName)?.name : undefined, open: a.offen === true ? "1" : undefined, q: a.suche });
    const all = list(r.d.notes).slice(0, 40);
    return r.ok ? good({ notizen: all.map((x) => pick(x, "id", "kind", "text", "siteName", "ref", "authorName", "createdAt", "resolvedAt")) }, `Notizen gelesen (${all.length})`) : fail(why(r.d));
  }),
  tool("note_resolve", "Einen gemeldeten Schaden als erledigt eintragen. Nur Leitung.", { noteId: t("Kennung aus stundello_notes_list"), note: t("Was gemacht wurde (optional)") }, ["noteId"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const r = await app(c, R.notes, "PATCH", { action: "resolve", id: a.noteId, note: a.note });
    return r.ok ? good({ erledigt: true }, "Schaden erledigt") : fail(why(r.d));
  }),

  /* Material, Urlaub */
  tool("materials_list", "Material-Bestellungen mit Stand: die Leitung alle, sonst die eigenen.", {}, [], async (c) => {
    const r = await app(c, R.materials, "GET");
    return r.ok ? good({ bestellungen: list(r.d.orders).slice(0, 40).map((o) => pick(o, "id", "userName", "siteName", "items", "status", "note", "createdAt")) }, `Material gelesen (${list(r.d.orders).length})`) : fail(why(r.d));
  }),
  tool("material_status", "Eine Material-Bestellung auf bestellt oder erledigt setzen (Leitung) oder die eigene offene zurückziehen.", { orderId: t("Kennung aus stundello_materials_list"), status: one(["offen", "bestellt", "erledigt", "zurueckziehen"], "Neuer Stand") }, ["orderId", "status"], async (c, a) => {
    const r = await app(c, R.materials, "PATCH", a.status === "zurueckziehen" ? { id: a.orderId, action: "cancel" } : { id: a.orderId, action: "status", status: a.status });
    return r.ok ? good({ stand: a.status }, `Material: ${a.status === "zurueckziehen" ? "Bestellung zurückgezogen" : str(a.status)}`) : fail(why(r.d));
  }),
  tool("vacation", "Urlaubskonto: Anspruch, genommen, offen, Rest. Die Leitung sieht es für alle.", {}, [], async (c) => {
    const r = await app(c, R.absences, "GET");
    return r.ok ? good({ eigenes: slim(r.d.vacation), ...(isLead(c) ? { team: list(r.d.balances).map((b) => pick(b, "name", "entitlement", "approvedDays", "pendingDays", "remaining")) } : {}) }, "Urlaubskonto gelesen") : fail(why(r.d));
  }),
  tool("absence_cancel", "Den eigenen, noch offenen Urlaubsantrag zurückziehen.", { from: t("Beginn des Antrags YYYY-MM-DD (leer: der einzige offene)") }, [], async (c, a) => {
    const mine = c.user.email.toLowerCase();
    const open = list((await app(c, R.absences, "GET")).d.absences).filter((x) => low(x.userEmail) === mine && x.status === "beantragt" && x.kind !== "krank" && (!DATE.test(str(a.from)) || x.from === a.from));
    if (open.length !== 1) return fail(open.length ? `Welchen: ${open.map((x) => `${dayDe(str(x.from))} bis ${dayDe(str(x.to))}`).join(" · ")}?` : "Es gibt keinen offenen Antrag.");
    const r = await app(c, R.absences, "PATCH", { id: open[0].id, action: "cancel" });
    return r.ok ? good({ zurueckgezogen: true }, `Antrag zurückgezogen: ${dayDe(str(open[0].from))} bis ${dayDe(str(open[0].to))}`) : fail(why(r.d));
  }),

  /* Objekte, Kunden, Geld */
  tool("site_update", "Name, Adresse oder Umkreis eines Objekts ändern oder es einem Auftraggeber zuordnen. Nur Leitung.", { siteName: t("Objekt, wie es jetzt heißt"), newName: t("Neuer Name"), address: t("Neue Adresse: Straße, PLZ Ort"), radiusM: { type: "integer", description: "Umkreis in Metern" }, clientEmail: t("E-Mail des Auftraggebers, leer lässt es") }, ["siteName"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const s = site(c, a.siteName);
    if (!s) return fail("Dieses Objekt gibt es nicht.");
    const at = str(a.address) ? (await findAddresses(str(a.address, 160), null, 1).catch(() => []))[0] : undefined;
    if (str(a.address) && !at) return fail("Diese Adresse finde ich nicht.");
    if (str(a.newName) || at || a.radiusM) {
      const r = await app(c, R.company, "POST", { action: "site.update", siteId: s.id, name: str(a.newName, 80) || s.name, lat: at?.lat ?? s.lat, lng: at?.lng ?? s.lng, street: at ? at.street : s.street, zip: at ? at.zip : s.zip, city: at ? at.city : s.city, address: at ? at.label : s.address, radiusM: a.radiusM ?? s.radiusM });
      if (!r.ok) return fail(why(r.d));
    }
    if (str(a.clientEmail)) {
      const r = await app(c, R.company, "POST", { action: "site.client", siteId: s.id, clientEmail: a.clientEmail });
      if (!r.ok) return fail(why(r.d));
    }
    return good({ objekt: str(a.newName) || s.name, adresse: at?.label ?? s.address }, `Objekt geändert: ${str(a.newName) || s.name}`);
  }),
  tool("contracts_list", "Kundenverträge: Kunde, Objekt, Leistung, Preis, Laufzeit. Nur Leitung.", {}, [], async (c) => {
    const no = onlyLead(c); if (no) return no;
    const r = await app(c, R.contracts, "GET");
    return r.ok ? good({ vertraege: slim(list(r.d.contracts)) }, `Verträge gelesen (${list(r.d.contracts).length})`) : fail(why(r.d));
  }),
  tool("contract_save", "Kundenvertrag anlegen, ändern, kündigen oder wieder aktivieren. Nur Leitung.", { art: one(["anlegen", "aendern", "kuendigen", "aktivieren"], "Was geschieht"), contractId: t("Kennung aus stundello_contracts_list"), client: t("Kunde"), site: t("Objekt"), service: one(["unterhalt", "glas", "grund", "bau", "treppenhaus", "sonder"], "Leistung"), billing: one(["stunden", "pauschal"], "Abrechnung"), hourlyRate: { type: "number", description: "Euro je Stunde" }, monthlyFee: { type: "number", description: "Euro im Monat" }, hoursPerMonth: { type: "number", description: "Stunden im Monat" }, startDate: t("Beginn YYYY-MM-DD"), endDate: t("Ende YYYY-MM-DD"), rhythm: t("Turnus"), note: t("Notiz") }, ["art"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const { art, contractId, ...rest } = a;
    if (art === "anlegen") {
      const r = await app(c, R.contracts, "POST", rest);
      return r.ok ? good({ vertrag: slim(r.d.contract) }, `Vertrag angelegt: ${str(a.client)}`) : fail(why(r.d));
    }
    const x = record(list((await app(c, R.contracts, "GET")).d.contracts), contractId, a.client || a.site, "client", "site");
    if ("error" in x) return fail(String(x.error));
    const r = await app(c, R.contracts, "PATCH", { ...rest, id: x.id, action: { aendern: "update", kuendigen: "cancel", aktivieren: "activate" }[str(art)] || "" });
    return r.ok ? good({ vertrag: slim(r.d.contract) }, `Vertrag ${{ aendern: "geändert", kuendigen: "gekündigt", aktivieren: "aktiviert" }[str(art)]}: ${str(x.client)}`) : fail(why(r.d));
  }),
  tool("invoices_list", "Rechnungen an Kunden: Nummer, Betrag, Stand, Zahlungsziel. Nur Leitung.", {}, [], async (c) => {
    const no = onlyLead(c); if (no) return no;
    const r = await app(c, R.invoices, "GET");
    return r.ok ? good({ rechnungen: list(r.d.invoices).slice(0, 60).map((x) => slim(Object.fromEntries(Object.entries(x).filter(([k]) => !["items", "userEmail"].includes(k))))) }, `Rechnungen gelesen (${list(r.d.invoices).length})`) : fail(why(r.d));
  }),
  tool("invoice_create", "Rechnung aus einem Vertrag und einem Zeitraum schreiben. Sie bleibt ein Entwurf, verschickt wird sie in der App. Nur Leitung.", { contractId: t("Kennung des Vertrags"), client: t("oder der Kunde"), from: t("Von YYYY-MM-DD"), to: t("Bis YYYY-MM-DD") }, ["from", "to"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const x = record(list((await app(c, R.contracts, "GET")).d.contracts), a.contractId, a.client, "client", "site");
    if ("error" in x) return fail(String(x.error));
    const r = await app(c, R.invoices, "POST", { contractId: x.id, from: a.from, to: a.to });
    const inv = (r.d.invoice || {}) as Json;
    return r.ok ? good({ rechnung: slim(inv) }, `Rechnung ${str(inv.number)} geschrieben: ${str(x.client)}`) : fail(why(r.d));
  }),
  tool("invoice_status", "Eine Rechnung als offen oder bezahlt eintragen oder ihr Zahlungsziel setzen. Nur Leitung.", { number: t("Rechnungsnummer"), status: one(["open", "paid"], "open = offen, paid = bezahlt"), dueDate: t("Zahlungsziel YYYY-MM-DD") }, ["number"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const x = record(list((await app(c, R.invoices, "GET")).d.invoices), "", a.number, "number");
    if ("error" in x) return fail(String(x.error));
    for (const b of [str(a.status) ? { action: "status", status: a.status } : null, str(a.dueDate) ? { action: "dueDate", dueDate: a.dueDate } : null]) {
      const r = b ? await app(c, R.invoices, "PATCH", { id: x.id, ...b }) : null;
      if (r && !r.ok) return fail(why(r.d));
    }
    return good({ rechnung: x.number }, `Rechnung ${str(x.number)}: ${[a.status === "paid" ? "bezahlt" : a.status === "open" ? "offen" : "", str(a.dueDate) ? `fällig ${dayDe(str(a.dueDate))}` : ""].filter(Boolean).join(", ")}`);
  }),
  tool("documents_list", "Dokumente, die die Person sehen darf: Titel, Objekt, Datum. Öffnen geht in der App.", { suche: t("Suchwort (optional)") }, [], async (c, a) => {
    const r = await app(c, R.documents, "GET");
    const all = list(r.d.documents).filter((x) => !str(a.suche) || low(`${x.title} ${x.siteName || ""}`).includes(low(a.suche))).slice(0, 60);
    return r.ok ? good({ dokumente: all.map((x) => pick(x, "id", "title", "siteName", "visibility", "createdAt")) }, `Dokumente gelesen (${all.length})`) : fail(why(r.d));
  }),

  /* Nachrichten und Einladungen */
  tool("chat_read", "Eigene Chats lesen: ohne Person die Übersicht mit ungelesenen, mit Person die letzten Nachrichten.", { person: t("E-Mail oder Name (optional)") }, [], async (c, a) => {
    if (!str(a.person)) {
      const r = await app(c, R.chat, "GET");
      return r.ok ? good({ ungelesen: r.d.totalUnread, chats: list(r.d.conversations).filter((x) => x.lastMessage).slice(0, 25).map((x) => ({ person: (x.person as Json)?.name, email: (x.person as Json)?.email, ungelesen: x.unread, letzte: pick((x.lastMessage || {}) as Json, "body", "createdAt", "fromEmail") })) }, "Chats angesehen") : fail(why(r.d));
    }
    const who = matchPerson(await staff(c), a.person);
    if ("error" in who) return fail(who.error);
    const r = await app(c, R.chat, "GET", { with: who.email });
    return r.ok ? good({ mit: who.name, nachrichten: list(r.d.messages).slice(-25).map((m) => pick(m, "fromName", "body", "createdAt")) }, `Chat mit ${who.name} gelesen`) : fail(why(r.d));
  }),
  tool("invites_list", "Offene Einladungen. Nur Leitung.", {}, [], async (c) => {
    const no = onlyLead(c); if (no) return no;
    const r = await app(c, R.invitations, "GET");
    return r.ok ? good({ einladungen: slim(r.d.invitations ?? r.d.invites ?? []) }, "Einladungen gelesen") : fail(why(r.d));
  }),

  /* Wochenplan per Satz und Absagen mit Grund (02.01.2027, lib/ai/week-plan und lib/plan-cancel): gerechnet wird mit festen Regeln. */
  tool("week_plan", "Eine ganze Woche planen, zum Beispiel „Plane diese Woche die Schichten für Injoy“. Lernt aus dem bisherigen Plan (Wochentage, Uhrzeiten, wer dort meist arbeitet), beachtet Abwesenheiten, Verfügbarkeit, Ruhezeit, Höchststunden, Vertragsstunden und Feiertage. Es wird NICHTS eingetragen: zurück kommt ein Vorschlag mit draftId, Zeilen und offenen Lücken. Zeig ihn der Person; eingetragen wird mit stundello_week_plan_confirm. Nur Leitung.", {
    satz: t("Der Wunsch in den Worten der Person (optional, wird mitgelesen)"), woche: t("diese, naechste oder ein Tag der Woche YYYY-MM-DD"),
    objekte: { type: "array", items: { type: "string" }, description: "Namen der Objekte. Leer: alle." },
    ohne: { type: "array", items: { type: "string" }, description: "Personen, die nicht eingeplant werden (Name oder E-Mail)" },
    nur: { type: "array", description: "Grenzen je Person, z. B. Lena nur vormittags", items: { type: "object", properties: { person: { type: "string" }, von: { type: "string", description: "HH:MM" }, bis: { type: "string", description: "HH:MM" }, tage: { type: "array", items: { type: "number" }, description: "0 = Montag … 6 = Sonntag" } } } },
    lieber: { type: "array", description: "Wünsche, z. B. Dienstag lieber Anna", items: { type: "object", properties: { person: { type: "string" }, tag: { type: "number", description: "0 = Montag … 6 = Sonntag, leer: alle Tage" } } } },
    wieLetzteWoche: { type: "boolean", description: "Den Plan der Vorwoche übernehmen" },
  }, [], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const { planTeam, proposeWeek } = await import("../ai/week-answer");
    const { readWeekOrder, weekWords } = await import("../ai/week-plan");
    const team = await planTeam(c.company), today = berlin().date;
    const read = readWeekOrder(str(a.satz, 400), { today, ...team });
    if (read.ask) return fail(read.ask);
    const order = read.order;
    const day = str(a.woche), mon = (d: string) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
    if (DATE.test(day)) order.monday = mon(day);
    else if (/n(ä|ae)chste|next/i.test(day)) { const x = new Date(`${mon(today)}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 7); order.monday = x.toISOString().slice(0, 10); }
    else if (/diese|this/i.test(day)) order.monday = mon(today);
    const names = (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x, 120)).filter(Boolean) : []);
    for (const n of names(a.objekte)) { const s = site(c, n); if (!s) return fail(`Das Objekt „${n}“ gibt es nicht.`, { objekte: team.sites.map((x) => x.name) }); if (!order.siteIds.includes(s.id)) order.siteIds.push(s.id); }
    for (const n of names(a.ohne)) { const p = matchPerson(team.people, n); if ("error" in p) return fail(p.error); if (!order.without.includes(p.email)) order.without.push(p.email); }
    for (const l of list(a.nur)) { const p = matchPerson(team.people, l.person); if ("error" in p) return fail(p.error); order.limits = [...order.limits.filter((x) => x.email !== p.email), { email: p.email, ...(str(l.von) ? { from: str(l.von) } : {}), ...(str(l.bis) ? { to: str(l.bis) } : {}), ...(Array.isArray(l.tage) ? { days: (l.tage as unknown[]).map(Number).filter((d) => d >= 0 && d <= 6) } : {}) }]; }
    for (const w of list(a.lieber)) { const p = matchPerson(team.people, w.person); if ("error" in p) return fail(p.error); order.wishes.push({ email: p.email, ...(typeof w.tag === "number" && w.tag >= 0 && w.tag <= 6 ? { weekday: w.tag } : {}) }); }
    if (a.wieLetzteWoche === true) order.likeLastWeek = true;
    const draft = await proposeWeek({ user: c.user, company: c.company, isAdmin: true }, order);
    const words = weekWords(draft);
    return good({
      draftId: draft.id, von: draft.from, bis: draft.to, text: words.reply, hinweise: draft.notes || [], stand: "vorschlag, noch nichts eingetragen",
      zeilen: draft.slots.map((x) => ({ objekt: x.siteName, tag: x.date, von: x.startTime, bis: x.endTime, person: x.name || null, warum: x.why || null, ...(x.email ? {} : { luecke: x.gap }) })),
    }, `Wochenplan vorgeschlagen: ${draft.summary}`);
  }),
  tool("week_plan_change", "Einen Wochenplan-Vorschlag nachbessern, bevor er eingetragen wird: „Dienstag lieber Anna“, „ohne Volker“, „Mittwoch raus“, „Lena nur vormittags“. Nur Leitung.", { draftId: t("Kennung aus stundello_week_plan"), satz: t("Was anders sein soll") }, ["draftId", "satz"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const r = await app(c, R.aiPlan, "POST", { action: "amend", id: str(a.draftId, 64), text: str(a.satz, 400) });
    return r.ok ? good({ draftId: str(a.draftId, 64), text: r.d.reply, stand: "vorschlag, noch nichts eingetragen" }, `Wochenplan geändert: ${str(r.d.intro, 200)}`) : fail(why(r.d));
  }),
  tool("week_plan_confirm", "Einen Wochenplan-Vorschlag eintragen: legt alle besetzten Einsätze an, jede eingeplante Person bekommt Bescheid. Lücken bleiben offen. Erst aufrufen, wenn die Person den Vorschlag gesehen und zugestimmt hat. Nur Leitung.", { draftId: t("Kennung aus stundello_week_plan"), title: t("Kurz, was eingetragen wird (nur für die Anzeige)") }, ["draftId"], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    const r = await app(c, R.aiPlan, "POST", { action: "confirm", id: str(a.draftId, 64) });
    if (!r.ok) return fail(why(r.d));
    const skipped = Array.isArray(r.d.skipped) ? (r.d.skipped as unknown[]).map((x) => str(x, 200)) : [];
    return good({ eingetragen: r.d.created, uebersprungen: skipped, hinweis: "Das Team hat Bescheid bekommen." }, `Wochenplan eingetragen: ${r.d.created} ${r.d.created === 1 ? "Einsatz" : "Einsätze"}${skipped.length ? `, ${skipped.length} übersprungen` : ""}`);
  }),
  tool("schedule_cancel_many", "Einen oder mehrere Einsätze mit Grund absagen, zum Beispiel alle Einsätze morgen bei einem Objekt wegen Unwetter oder Schnee. Jede betroffene Person bekommt sofort Bescheid, mit dem Grund. Entweder entries (aus stundello_schedule_list) oder Tag, Objekt und Person. Nie wegen Krankheit. Nur Leitung.", {
    entries: { type: "array", description: "Die Einsätze", items: { type: "object", properties: { entryId: { type: "string" }, email: { type: "string" } } } },
    date: t("Tag YYYY-MM-DD (statt entries)"), siteName: t("Objekt (statt entries)"), ...PERSON,
    reason: one(["unwetter", "kunde", "geschlossen", "planung"], "Grund: Unwetter oder Schnee, Kunde hat abgesagt, Objekt geschlossen, Plan geändert"), note: t("Ein Satz dazu, nie Krankheit (optional)"), title: t("Kurz, was abgesagt wird (nur für die Anzeige)"),
  }, [], async (c, a) => {
    const no = onlyLead(c); if (no) return no;
    let items = list(a.entries).map((x) => ({ entryId: str(x.entryId, 80), email: low(x.email) })).filter((x) => x.entryId && x.email);
    if (!items.length) {
      if (!DATE.test(str(a.date)) && !str(a.siteName) && !str(a.forEmail)) return fail("Welche Einsätze? Nenn Tag, Objekt oder Person.");
      const { findCancel } = await import("../plan-cancel");
      const who = str(a.forEmail) ? matchPerson(await staff(c), a.forEmail) : null;
      if (who && "error" in who) return fail(who.error);
      const s = str(a.siteName) ? site(c, a.siteName) : undefined;
      if (str(a.siteName) && !s) return fail("Dieses Objekt gibt es nicht.");
      const now = berlin();
      items = (await findCancel(c.company, await staff(c), { ...(DATE.test(str(a.date)) ? { date: str(a.date) } : {}), ...(s ? { siteId: s.id } : {}), ...(who ? { email: who.email } : {}) }, now)).map((x) => ({ entryId: x.entryId, email: x.email }));
      if (!items.length) return fail("Dazu ist nichts geplant.");
    }
    const r = await app(c, R.cancel, "POST", { items, reason: str(a.reason, 20) || undefined, note: reason(c, a.note) });
    return r.ok ? good({ abgesagt: r.d.cancelled, benachrichtigt: r.d.told, einsaetze: slim(r.d.items) }, `${r.d.cancelled} ${r.d.cancelled === 1 ? "Einsatz" : "Einsätze"} abgesagt${str(a.reason) ? ` (${str(a.reason, 20)})` : ""}`) : fail(why(r.d));
  }),
];

/** Vor dem Bestätigen festnageln, worum es geht: „der nächste Termin" darf beim Ja kein anderer sein als auf der Karte. */
export async function pinAction(ctx: McpContext, name: string, input: Args): Promise<{ input: Args; text?: string; error?: string }> {
  if (!/^schifta_schedule_(cancel|update|request|request_decide|move)$/.test(name)) return { input };
  const f = await findShift(ctx, name.endsWith("_move") ? { entryId: input.entryId } : input).catch(() => null);
  return f && !("error" in f) ? { input: { ...input, entryId: f.e.id }, text: words(f, ctx.user.email.toLowerCase()) } : { input, ...(f ? { error: f.error } : {}) };
}
