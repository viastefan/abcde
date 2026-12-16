/**
 * Daten-Übernahme — Prüfen und Ausführen (13.12.2026).
 *
 * Gesetze:
 *   • Der Import umgeht keine Fachlogik: Objekte bekommen Pflicht-PLZ und
 *     Koordinaten (aus der Orts-Datenbank, wie die Orts-Auswahl im
 *     Objekt-Formular), Mitarbeiter dieselben Prüfungen wie beim Anlegen,
 *     wiederkehrende Aufgaben werden echte Putzpläne (materializePlan).
 *   • Mandanten-Trennung: alles nur in der Firma des Admins; Personen
 *     anderer Firmen werden nie übernommen oder verändert.
 *   • Idempotenz: Duplikate (Bestand UND innerhalb der Datei) werden
 *     erkannt — je Treffer überspringen / aktualisieren / neu.
 *   • Freigegebene Zeiten werden nie angefasst; frühere Zeiten landen
 *     als Archiv (eigene Charge, nie freigegeben, nicht im Lohn).
 *   • Importierte Mitarbeiter werden NICHT eingeladen.
 *   • Jede Charge wird gespeichert (wer, wann, Datei, Ergebnis) und ist
 *     vollständig rückgängig zu machen (nur Angelegtes; Aktualisiertes
 *     bleibt — das sagt die Oberfläche ehrlich).
 */
import { viewAs } from "../employers";
import { randomUUID } from "crypto";
import { findUser, saveUser } from "../auth";
import { companyById, companyMembers, mergeCompany } from "../company";
import { listCustomers, saveCustomer, deleteCustomer, type Customer } from "../customers";
import { materializePlan, planPath, removeFutureOccurrences } from "../plans";
import { siteSlug, upsertSite } from "../sites";
import { deleteJson, getJson, listJson, putJson, updateJson } from "../store";
import { suggestTaskIcon } from "../taskicons";
import rawPlaces from "../places-de.json";
import type { CleaningPlan, Company, JobSite, ScheduleEntry, Shift, StoredUser, Task } from "../types";
import { DEFAULT_SITE_RADIUS_M } from "../types";
import { FIELDS, type ImportKind, type Mapping } from "./schema";
import { EMAIL_RE, normName, parseDate, parseList, parseNumber, parseTime, parseWeekdays } from "./values";

const enc = (e: string) => encodeURIComponent(e.toLowerCase());
const schedulePath = (email: string, id: string) => `tmax/schedule/${enc(email)}/${id}.json`;
const shiftPath = (email: string, id: string) => `tmax/shifts/${enc(email)}/${id}.json`;
const taskPath = (id: string) => `tmax/tasks/${id}.json`;

export const MAX_ROWS = 5000;
export const CHUNK = 250;

/* ── Charge ────────────────────────────────────────────────────────── */

export type CreatedRef =
  | { t: "user"; email: string }
  | { t: "customer"; id: string }
  | { t: "site"; id: string; slug: string }
  | { t: "schedule"; email: string; id: string }
  | { t: "task"; id: string }
  | { t: "plan"; id: string }
  | { t: "shift"; email: string; id: string };

export type ImportBatch = {
  id: string;
  companyId: string;
  kind: ImportKind;
  source: string;
  fileName: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  finishedAt?: string;
  rowsTotal: number;
  counts: { created: number; updated: number; skipped: number; failed: number };
  created: CreatedRef[];
  updatedLabels: string[];
  errors: { row: number; message: string }[];
  skippedRows: { row: number; message: string }[];
  undoneAt?: string;
  undoNote?: string;
};

export const batchPrefix = (companyId: string) => `tmax/imports/${companyId}/`;
export const batchPath = (companyId: string, id: string) => `${batchPrefix(companyId)}${id}.json`;

export async function listBatches(companyId: string): Promise<ImportBatch[]> {
  const all = await listJson<ImportBatch>(batchPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getBatch(companyId: string, id: string): Promise<ImportBatch | null> {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) return null;
  return getJson<ImportBatch>(batchPath(companyId, id));
}

/* ── Kontext der Firma ─────────────────────────────────────────────── */

export type Ctx = {
  company: Company;
  people: Map<string, { email: string; name: string; companyId?: string }>;
  peopleByName: Map<string, string>;
  sitesByName: Map<string, JobSite>;
  customersByName: Map<string, Customer>;
  scheduleKeys: Set<string>;
  timeKeys: Set<string>;
  taskKeys: Set<string>;
};

/** `kind` lädt nur den Bestand, den diese Art für die Duplikat-Prüfung braucht. */
export async function loadCtx(companyId: string, kind?: ImportKind): Promise<Ctx> {
  const company = await companyById(companyId);
  if (!company) throw new Error("Firma nicht gefunden.");
  const members = await companyMembers(company.id);
  const owner = await findUser(company.ownerEmail);
  const people = new Map<string, { email: string; name: string; companyId?: string }>();
  for (const u of [...(owner ? [owner] : []), ...members]) {
    people.set(u.email.toLowerCase(), { email: u.email.toLowerCase(), name: u.name, companyId: company.id });
  }
  const peopleByName = new Map<string, string>();
  for (const p of people.values()) peopleByName.set(normName(p.name), p.email);
  const sitesByName = new Map((company.sites || []).map((s) => [normName(s.name), s]));
  const customersByName = new Map((await listCustomers(company.id)).map((c) => [normName(c.name), c]));
  // Bestand für die Duplikat-Prüfung von Plänen, Zeiten und Aufgaben.
  const scheduleKeys = new Set<string>();
  const timeKeys = new Set<string>();
  const needPlans = !kind || kind === "schedule" || kind === "times";
  for (const p of needPlans ? people.values() : []) {
    const [entries, shifts] = await Promise.all([
      listJson<ScheduleEntry>(`tmax/schedule/${enc(p.email)}/`),
      listJson<Shift>(`tmax/shifts/${enc(p.email)}/`),
    ]);
    for (const e of entries) scheduleKeys.add(`${p.email}|${e.date}|${e.startTime}|${normName(e.label || e.title)}`);
    for (const s of shifts) timeKeys.add(`${p.email}|${s.startAt}`);
  }
  const taskKeys = new Set<string>();
  const tasks = !kind || kind === "tasks" ? await listJson<Task>("tmax/tasks/") : [];
  for (const t of tasks) {
    if (t.companyId !== company.id || t.planId) continue;
    taskKeys.add(`${normName(t.title)}|${normName(t.siteName || "")}|${t.forEmail}|${t.date}`);
  }
  const plans = !kind || kind === "tasks" ? await listJson<CleaningPlan>(`tmax/plans/${company.id}/`) : [];
  for (const p of plans) {
    taskKeys.add(`plan|${normName(p.title)}|${normName(p.siteName)}|${p.assigneeEmail}|${[...p.weekdays].sort().join("")}`);
  }
  return { company, people, peopleByName, sitesByName, customersByName, scheduleKeys, timeKeys, taskKeys };
}

/* ── Orts-Koordinaten aus der PLZ ──────────────────────────────────── */

type PlaceRow = [string, string, string, number, number];
const PLACES = rawPlaces as unknown as PlaceRow[];

export function pointFor(zip: string, city?: string): { lat: number; lng: number; city: string } | null {
  const z = zip.trim();
  if (!/^\d{5}$/.test(z)) return null;
  const hits = PLACES.filter((r) => r[0] === z);
  if (!hits.length) return null;
  const c = city ? normName(city) : "";
  const best = hits.find((h) => c && normName(h[1]).startsWith(c)) || hits[0];
  return { lat: best[3], lng: best[4], city: best[1] };
}

/* ── Zeilen prüfen ─────────────────────────────────────────────────── */

export type RowCheck = {
  /** Zeilennummer in der Datei (Kopfzeile = 1). */
  row: number;
  values: Record<string, string>;
  errors: string[];
  warnings: string[];
  /** Treffer im Bestand oder weiter oben in der Datei. */
  duplicate?: { label: string; inFile?: boolean; allowNew: boolean };
  key?: string;
};

function pick(mapping: Mapping, row: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, idx] of Object.entries(mapping)) {
    if (idx === null || idx === undefined || idx < 0) continue;
    out[k] = String(row[idx] ?? "").trim();
  }
  return out;
}

function resolvePerson(ctx: Ctx, raw: string, extra: Map<string, string>): string | null {
  const v = raw.trim().toLowerCase();
  if (!v) return null;
  const email = v.match(/[^\s<>,;]+@[^\s<>,;]+\.[a-z]{2,}/)?.[0];
  if (email && (ctx.people.has(email) || extra.has(email))) return email;
  const byName = ctx.peopleByName.get(normName(raw)) || extra.get(normName(raw));
  if (byName) return byName;
  // „Weber, Kerstin" → „Kerstin Weber"
  const flip = raw.split(",").map((s) => s.trim());
  if (flip.length === 2 && flip[0] && flip[1]) {
    const turned = normName(`${flip[1]} ${flip[0]}`);
    const hit = ctx.peopleByName.get(turned) || extra.get(turned);
    if (hit) return hit;
  }
  // Pläne nennen oft nur Vornamen: zählt nur, wenn genau eine Person so heißt.
  const first = normName(raw);
  if (!first || first.includes(" ")) return null;
  const hits = new Set<string>();
  for (const [name, mail] of [...ctx.peopleByName, ...extra]) if (name.split(" ")[0] === first) hits.add(mail);
  return hits.size === 1 ? [...hits][0] : null;
}

/** Nur über den Vornamen gefunden? Dann steht in der Vorschau, wer gemeint ist. */
function firstNameHint(ctx: Ctx, raw: string, email: string): string | null {
  const v = normName(raw);
  if (!v || v.includes(" ") || raw.includes("@")) return null;
  const full = ctx.people.get(email)?.name;
  return full && normName(full) !== v ? `„${raw.trim()}" ist ${full}` : null;
}

/**
 * Zeilen gegen Regeln und Bestand prüfen. `seen` hält Schlüssel aus
 * früheren Chargen-Abschnitten derselben Datei (Duplikate in der Datei).
 * `pending` kennt Personen und Objekte, die in DIESER Übernahme schon
 * angelegt werden (Reihenfolge Mitarbeiter → Objekte → Pläne).
 */
export function checkRows(
  kind: ImportKind,
  mapping: Mapping,
  rows: string[][],
  ctx: Ctx,
  opts: { offset?: number; seen?: Set<string> } = {},
): RowCheck[] {
  const seen = opts.seen || new Set<string>();
  const extraPeople = new Map<string, string>();
  const out: RowCheck[] = [];
  const today = new Date().toISOString().slice(0, 10);
  rows.forEach((row, i) => {
    const v = pick(mapping, row);
    const c: RowCheck = { row: (opts.offset || 0) + i + 2, values: v, errors: [], warnings: [] };
    const req = (key: string, label: string) => {
      if (!v[key]) c.errors.push(`${label} fehlt`);
    };
    if (kind === "employees") {
      if (!v.name && (v.firstName || v.lastName)) v.name = [v.firstName, v.lastName].filter(Boolean).join(" ");
      req("name", "Name");
      const email = (v.email || "").toLowerCase();
      if (!email) c.errors.push("E-Mail fehlt");
      else if (!EMAIL_RE.test(email)) c.errors.push("E-Mail ist ungültig");
      v.email = email;
      if (v.startDate && !parseDate(v.startDate)) c.warnings.push("Eintritt nicht lesbar — bleibt leer");
      if (v.weeklyHours && parseNumber(v.weeklyHours) === null) c.warnings.push("Wochenstunden nicht lesbar");
      if (v.hourlyRate && parseNumber(v.hourlyRate) === null) c.warnings.push("Stundenlohn nicht lesbar");
      if (/admin|leitung|inhaber/i.test(v.role || "")) c.warnings.push("Wird als Mitarbeiter übernommen — Admin-Rechte vergibst du danach selbst");
      c.key = `e|${email}`;
      if (email && ctx.people.has(email)) c.duplicate = { label: `${ctx.people.get(email)!.name} ist schon im Team`, allowNew: false };
      if (email && v.name) extraPeople.set(normName(v.name), email);
    } else if (kind === "customers") {
      req("name", "Firma");
      if (v.email && !EMAIL_RE.test(v.email)) c.warnings.push("E-Mail ungültig — bleibt leer");
      c.key = `c|${normName(v.name || "")}`;
      const hit = ctx.customersByName.get(normName(v.name || ""));
      if (hit) c.duplicate = { label: `Kunde „${hit.name}" gibt es schon`, allowNew: true };
    } else if (kind === "sites") {
      req("name", "Objekt");
      if (!v.zip) c.errors.push("PLZ fehlt");
      else if (!pointFor(v.zip, v.city)) c.errors.push(`PLZ ${v.zip} nicht gefunden`);
      if (!v.street) c.warnings.push("Straße fehlt — Navigation führt nur zur Ortsmitte");
      if (v.customer && !ctx.customersByName.has(normName(v.customer))) c.warnings.push(`Kunde „${v.customer}" wird neu angelegt`);
      c.key = `s|${normName(v.name || "")}`;
      const hit = ctx.sitesByName.get(normName(v.name || ""));
      if (hit) c.duplicate = { label: `Objekt „${hit.name}" gibt es schon`, allowNew: false };
    } else if (kind === "schedule" || kind === "times") {
      const date = parseDate(v.date || "");
      const start = parseTime(v.start || "");
      const end = v.end ? parseTime(v.end) : null;
      if (!v.date) c.errors.push("Datum fehlt");
      else if (!date) c.errors.push(`Datum „${v.date}" ist ungültig`);
      if (!v.start) c.errors.push("Beginn fehlt");
      else if (!start) c.errors.push(`Beginn „${v.start}" ist ungültig`);
      if (v.end && !end) c.errors.push(`Ende „${v.end}" ist ungültig`);
      if (kind === "times" && !v.end) c.errors.push("Ende fehlt");
      const email = resolvePerson(ctx, v.employee || "", extraPeople);
      if (!v.employee) c.errors.push("Mitarbeiter fehlt");
      else if (!email) c.errors.push(`Mitarbeiter „${v.employee}" ist nicht im Team — erst Mitarbeiter übernehmen`);
      else {
        const hint = firstNameHint(ctx, v.employee, email);
        if (hint) c.warnings.push(hint);
      }
      if (v.site && !ctx.sitesByName.has(normName(v.site))) {
        c.warnings.push(`Objekt „${v.site}" ist unbekannt — der Name wird übernommen`);
      }
      if (date) v.date = date;
      if (start) v.start = start;
      if (end) v.end = end;
      if (email) v.email = email;
      if (kind === "times") {
        if (date && date > today) c.errors.push("Frühere Zeiten liegen in der Vergangenheit");
        const pause = v.pause ? parseNumber(v.pause) : 0;
        if (v.pause && (pause === null || pause < 0)) c.errors.push("Pause ist ungültig");
        if (date && start && end && email) {
          const startAt = berlinIso(date, start);
          const endAt = berlinIso(end <= start ? nextDay(date) : date, end);
          if ((Date.parse(endAt) - Date.parse(startAt)) / 3600000 > 16) c.errors.push("Länger als 16 Stunden");
          c.key = `t|${email}|${startAt}`;
          if (ctx.timeKeys.has(`${email}|${startAt}`)) c.duplicate = { label: "Diese Zeit ist schon da", allowNew: false };
        }
      } else if (date && start && email) {
        if (date < today) c.warnings.push("Liegt in der Vergangenheit — wird als Verlauf übernommen");
        const label = normName(v.site || v.title || "");
        c.key = `p|${email}|${date}|${start}|${label}`;
        if (ctx.scheduleKeys.has(`${email}|${date}|${start}|${label}`)) {
          c.duplicate = { label: "Dieser Einsatz ist schon geplant", allowNew: true };
        }
      }
    } else if (kind === "tasks") {
      req("title", "Aufgabe");
      if (!v.site) c.errors.push("Objekt fehlt");
      else if (!ctx.sitesByName.has(normName(v.site))) c.errors.push(`Objekt „${v.site}" fehlt — erst Objekte übernehmen`);
      const email = resolvePerson(ctx, v.employee || "", extraPeople);
      if (!v.employee) c.errors.push("Mitarbeiter fehlt");
      else if (!email) c.errors.push(`Mitarbeiter „${v.employee}" ist nicht im Team`);
      else {
        const hint = firstNameHint(ctx, v.employee, email);
        if (hint) c.warnings.push(hint);
      }
      if (email) v.email = email;
      const weekdays = v.weekdays ? parseWeekdays(v.weekdays) : [];
      if (v.weekdays && !weekdays.length) c.errors.push(`Wochentage „${v.weekdays}" nicht lesbar`);
      const date = v.date ? parseDate(v.date) : null;
      if (v.date && !date) c.errors.push(`Datum „${v.date}" ist ungültig`);
      if (!weekdays.length && !date) c.errors.push("Datum oder Wochentage fehlen");
      const time = v.time ? parseTime(v.time) : null;
      if (v.time && !time) c.errors.push(`Uhrzeit „${v.time}" ist ungültig`);
      if (weekdays.length && !time) c.errors.push("Wiederkehrende Aufgaben brauchen eine Uhrzeit");
      if (date) v.date = date;
      if (time) v.time = time;
      v.weekdaysParsed = weekdays.join(",");
      if (email) {
        c.key = weekdays.length
          ? `plan|${normName(v.title || "")}|${normName(v.site || "")}|${email}|${weekdays.join("")}`
          : `${normName(v.title || "")}|${normName(v.site || "")}|${email}|${date}`;
        if (ctx.taskKeys.has(c.key)) c.duplicate = { label: "Diese Aufgabe gibt es schon", allowNew: true };
      }
    }
    if (c.key && !c.duplicate && seen.has(c.key)) {
      c.duplicate = { label: "Steht weiter oben in der Datei schon", inFile: true, allowNew: kind !== "employees" && kind !== "sites" && kind !== "times" };
    }
    if (c.key) seen.add(c.key);
    out.push(c);
  });
  return out;
}

function nextDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Berliner Wandzeit → ISO (UTC). */
export function berlinIso(date: string, time: string): string {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const parts = fmt.formatToParts(new Date(guess));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asBerlin = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"));
  return new Date(guess - (asBerlin - guess)).toISOString();
}

/* ── Ausführen ─────────────────────────────────────────────────────── */

export type Decision = "skip" | "update" | "new";

export type RunResult = { created: number; updated: number; skipped: number; failed: number };

/**
 * Einen Abschnitt geprüfter Zeilen ausführen und in der Charge vermerken.
 * Die Prüfung läuft hier NOCHMAL serverseitig (checkRows) — der
 * Client liefert nur Rohzeilen, Zuordnung und Entscheidungen.
 */
export async function runChunk(opts: {
  kind: ImportKind;
  checks: RowCheck[];
  decisions: Record<number, Decision>;
  defaultDecision: Decision;
  ctx: Ctx;
  batch: ImportBatch;
  admin: { email: string; name: string };
}): Promise<RunResult> {
  const { kind, checks, ctx, batch, admin } = opts;
  const res: RunResult = { created: 0, updated: 0, skipped: 0, failed: 0 };
  const created: CreatedRef[] = [];
  const updatedLabels: string[] = [];
  const errors: { row: number; message: string }[] = [];
  const skippedRows: { row: number; message: string }[] = [];
  let sitesChanged = false;
  const sites: JobSite[] = [...(ctx.company.sites || [])];
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  for (const c of checks) {
    const v = c.values;
    if (c.errors.length) {
      res.failed++;
      errors.push({ row: c.row, message: c.errors.join(", ") });
      continue;
    }
    let decision: Decision = "new";
    if (c.duplicate) {
      decision = opts.decisions[c.row] || opts.defaultDecision;
      if (decision === "new" && !c.duplicate.allowNew) decision = "skip";
      if (c.duplicate.inFile && decision === "update") decision = "skip";
      if (decision === "skip") {
        res.skipped++;
        skippedRows.push({ row: c.row, message: c.duplicate.label });
        continue;
      }
    }
    try {
      if (kind === "employees") {
        const account = await findUser(v.email);
        const existing = account && account.email.toLowerCase() !== ctx.company.ownerEmail ? viewAs(account, ctx.company.id) : account;
        if (account && !existing) {
          // Fremdes Konto: nie anfassen (Mandanten-Trennung).
          res.failed++;
          errors.push({ row: c.row, message: "Diese Person hat schon ein Konto bei einem anderen Arbeitgeber. Lade sie per Link ein, dann kommt deine Firma dazu" });
          continue;
        }
        const extra: Partial<StoredUser> = {};
        if (v.phone) extra.phone = v.phone.slice(0, 40);
        const sd = v.startDate ? parseDate(v.startDate) : null;
        if (sd) extra.startDate = sd;
        const wh = v.weeklyHours ? parseNumber(v.weeklyHours) : null;
        if (wh !== null && wh >= 0 && wh <= 80) extra.weeklyHours = wh;
        const quals = v.qualifications ? parseList(v.qualifications).map((q) => q.slice(0, 40)) : [];
        const rate = v.hourlyRate ? parseNumber(v.hourlyRate) : null;
        if (existing) {
          const merged: StoredUser = {
            ...existing,
            ...extra,
            ...(quals.length ? { qualifications: [...new Set([...(existing.qualifications || []), ...quals])] } : {}),
            // Ein vereinbarter Lohn wird nie per Import überschrieben (lib/amendments.ts).
            ...(rate !== null && rate > 0 && rate < 500 && !existing.payroll?.hourlyRate ? { payroll: { ...(existing.payroll || {}), hourlyRate: rate } } : {}),
          };
          await saveUser(merged);
          res.updated++;
          updatedLabels.push(existing.name);
        } else {
          const user: StoredUser = {
            id: randomUUID(),
            name: v.name.slice(0, 80),
            email: v.email,
            role: "solo",
            companyId: ctx.company.id,
            memberRole: "worker",
            ...extra,
            ...(quals.length ? { qualifications: quals } : {}),
            ...(rate !== null && rate > 0 && rate < 500 ? { payroll: { hourlyRate: rate } } : {}),
            importBatchId: batch.id,
            createdAt: now,
          };
          await saveUser(user);
          ctx.people.set(user.email, { email: user.email, name: user.name, companyId: ctx.company.id });
          ctx.peopleByName.set(normName(user.name), user.email);
          created.push({ t: "user", email: user.email });
          res.created++;
        }
      } else if (kind === "customers") {
        const hit = ctx.customersByName.get(normName(v.name));
        const fields = {
          contact: v.contact?.slice(0, 80) || undefined,
          email: v.email && EMAIL_RE.test(v.email) ? v.email.toLowerCase() : undefined,
          phone: v.phone?.slice(0, 40) || undefined,
          street: v.street?.slice(0, 120) || undefined,
          zip: v.zip?.slice(0, 12) || undefined,
          city: v.city?.slice(0, 80) || undefined,
        };
        if (hit && decision === "update") {
          const merged: Customer = { ...hit, ...Object.fromEntries(Object.entries(fields).filter(([, x]) => x)), updatedAt: now };
          await saveCustomer(merged);
          ctx.customersByName.set(normName(merged.name), merged);
          res.updated++;
          updatedLabels.push(merged.name);
        } else {
          const cust: Customer = { id: randomUUID(), companyId: ctx.company.id, name: v.name.slice(0, 120), ...fields, importBatchId: batch.id, createdAt: now };
          await saveCustomer(cust);
          ctx.customersByName.set(normName(cust.name), cust);
          created.push({ t: "customer", id: cust.id });
          res.created++;
        }
      } else if (kind === "sites") {
        const point = pointFor(v.zip, v.city)!;
        let customerId: string | undefined;
        if (v.customer) {
          let cust = ctx.customersByName.get(normName(v.customer));
          if (!cust) {
            cust = { id: randomUUID(), companyId: ctx.company.id, name: v.customer.slice(0, 120), importBatchId: batch.id, createdAt: now };
            await saveCustomer(cust);
            ctx.customersByName.set(normName(cust.name), cust);
            created.push({ t: "customer", id: cust.id });
          }
          customerId = cust.id;
        }
        const checklist = v.checklist ? parseList(v.checklist).map((x) => x.slice(0, 80)) : [];
        const areas = (v.areas ? parseList(v.areas) : []).slice(0, 24).map((label) => ({
          label: label.slice(0, 60),
          icon: suggestTaskIcon(label),
          ...(checklist.length ? { checklist } : {}),
        }));
        const city = v.city || point.city;
        const address = [v.street, [v.zip, city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
        const radius = v.radius ? parseNumber(v.radius) : null;
        const existing = sites.find((s) => normName(s.name) === normName(v.name));
        if (existing) {
          Object.assign(existing, {
            ...(v.street ? { street: v.street.slice(0, 120) } : {}),
            zip: v.zip,
            city: city.slice(0, 80),
            address,
            lat: point.lat,
            lng: point.lng,
            ...(customerId ? { customerId } : {}),
            ...(areas.length ? { areas } : {}),
          });
          res.updated++;
          updatedLabels.push(existing.name);
        } else {
          const site: JobSite = {
            id: randomUUID(),
            name: v.name.slice(0, 80),
            address,
            ...(v.street ? { street: v.street.slice(0, 120) } : {}),
            zip: v.zip,
            city: city.slice(0, 80),
            lat: point.lat,
            lng: point.lng,
            radiusM: radius && radius >= 50 && radius <= 2000 ? Math.round(radius) : DEFAULT_SITE_RADIUS_M,
            ...(customerId ? { customerId } : {}),
            ...(areas.length ? { areas } : {}),
            importBatchId: batch.id,
          };
          sites.push(site);
          ctx.sitesByName.set(normName(site.name), site);
          await upsertSite(ctx.company.id, { name: site.name, address });
          created.push({ t: "site", id: site.id, slug: siteSlug(site.name) });
          res.created++;
        }
        sitesChanged = true;
      } else if (kind === "schedule") {
        const site = v.site ? ctx.sitesByName.get(normName(v.site)) : undefined;
        const entry: ScheduleEntry = {
          id: randomUUID(),
          userEmail: v.email,
          companyId: ctx.company.id,
          date: v.date,
          startTime: v.start,
          ...(v.end ? { endTime: v.end } : {}),
          title: (v.title || (site ? `Reinigung ${site.name}` : "Einsatz")).slice(0, 120),
          ...(site || v.site ? { label: (site?.name || v.site).slice(0, 80) } : {}),
          assignedBy: admin.email.toLowerCase(),
          importBatchId: batch.id,
          ...(v.date < today ? { historic: true } : {}),
          createdAt: now,
        };
        await putJson(schedulePath(v.email, entry.id), entry);
        ctx.scheduleKeys.add(`${v.email}|${entry.date}|${entry.startTime}|${normName(entry.label || entry.title)}`);
        created.push({ t: "schedule", email: v.email, id: entry.id });
        res.created++;
      } else if (kind === "tasks") {
        const site = ctx.sitesByName.get(normName(v.site))!;
        const person = ctx.people.get(v.email)!;
        const areaLabels = v.areas ? parseList(v.areas) : (site.areas || []).map((a) => a.label);
        const areas = (areaLabels.length ? areaLabels : [v.title]).slice(0, 24).map((label) => ({
          label: label.slice(0, 60),
          icon: site.areas?.find((a) => normName(a.label) === normName(label))?.icon || suggestTaskIcon(label),
        }));
        const weekdays = v.weekdaysParsed ? v.weekdaysParsed.split(",").map(Number) : [];
        if (weekdays.length) {
          const plan: CleaningPlan = {
            id: randomUUID(),
            companyId: ctx.company.id,
            siteId: site.id,
            siteName: site.name,
            title: v.title.slice(0, 120),
            weekdays,
            startTime: v.time,
            assigneeEmail: v.email,
            assigneeName: person.name,
            areas,
            active: true,
            startsOn: v.date && v.date > today ? v.date : today,
            createdBy: admin.email.toLowerCase(),
            createdAt: now,
            updatedAt: now,
          };
          await putJson(planPath(ctx.company.id, plan.id), plan);
          await materializePlan(plan);
          created.push({ t: "plan", id: plan.id });
        } else {
          const task: Task = {
            id: randomUUID(),
            companyId: ctx.company.id,
            title: v.title.slice(0, 120),
            forEmail: v.email,
            createdBy: admin.email.toLowerCase(),
            siteName: site.name,
            date: v.date,
            ...(v.time ? { dueTime: v.time } : {}),
            areas: areas.map((a) => ({ id: randomUUID(), label: a.label, icon: a.icon, done: false })),
            createdAt: now,
          };
          await putJson(taskPath(task.id), task);
          created.push({ t: "task", id: task.id });
        }
        if (c.key) ctx.taskKeys.add(c.key);
        res.created++;
      } else if (kind === "times") {
        const startAt = berlinIso(v.date, v.start);
        const endAt = berlinIso(v.end <= v.start ? nextDay(v.date) : v.date, v.end);
        const pause = v.pause ? Math.round(parseNumber(v.pause) || 0) : 0;
        const site = v.site ? ctx.sitesByName.get(normName(v.site)) : undefined;
        // Archiv-Zeit: abgeschlossen, NIE freigegeben → zählt nicht im
        // Lohn und mischt sich nicht in laufende Freigaben/Auswertungen.
        const shift: Shift = {
          id: randomUUID(),
          userEmail: v.email,
          companyId: ctx.company.id,
          status: "done",
          startAt,
          endAt,
          breaks: [],
          drives: [],
          ...(site || v.site ? { label: (site?.name || v.site).slice(0, 80) } : {}),
          note: "Aus Daten-Übernahme (Archiv)",
          ...(pause > 0 ? { breakMinutesFixed: Math.min(pause, 600) } : {}),
          importBatchId: batch.id,
          createdAt: now,
        };
        await putJson(shiftPath(v.email, shift.id), shift);
        ctx.timeKeys.add(`${v.email}|${startAt}`);
        created.push({ t: "shift", email: v.email, id: shift.id });
        res.created++;
      }
    } catch (e) {
      res.failed++;
      errors.push({ row: c.row, message: e instanceof Error ? e.message : "Unbekannter Fehler" });
    }
  }

  if (sitesChanged) {
    const fresh = (await companyById(ctx.company.id)) || ctx.company;
    const after = { ...fresh, sites };
    ctx.company = await mergeCompany(fresh, after);
  }

  await updateJson<ImportBatch>(batchPath(batch.companyId, batch.id), (cur) => {
    const b = cur || batch;
    return {
      ...b,
      counts: {
        created: b.counts.created + res.created,
        updated: b.counts.updated + res.updated,
        skipped: b.counts.skipped + res.skipped,
        failed: b.counts.failed + res.failed,
      },
      created: [...b.created, ...created],
      updatedLabels: [...b.updatedLabels, ...updatedLabels].slice(0, 500),
      errors: [...b.errors, ...errors].slice(0, 5000),
      skippedRows: [...b.skippedRows, ...skippedRows].slice(0, 5000),
    };
  });
  return res;
}

/* ── Rückgängig ────────────────────────────────────────────────────── */

/**
 * Charge rückgängig machen: Alles, was DIESE Charge angelegt hat, wird
 * gelöscht. Ausnahmen (ehrlich gemeldet): Mitarbeiter, die sich schon
 * angemeldet haben oder eingeladen wurden, bleiben; begonnene Aufgaben
 * bleiben als Verlauf. Aktualisierte Bestandsdaten bleiben aktualisiert.
 */
export async function undoBatch(batch: ImportBatch): Promise<{ removed: number; kept: string[] }> {
  let removed = 0;
  const kept: string[] = [];
  const siteIds = new Set<string>();
  for (const ref of batch.created) {
    if (ref.t === "user") {
      const u = await findUser(ref.email);
      if (!u || u.importBatchId !== batch.id) continue;
      if (u.lastLoginAt || u.invitedAt) {
        kept.push(`${u.name} (schon eingeladen oder angemeldet)`);
        continue;
      }
      // Hängen inzwischen Einsätze oder Zeiten an der Person (z. B. aus
      // einer späteren Übernahme), bleibt sie — sonst blieben Daten ohne Person.
      const [plans, times] = await Promise.all([
        listJson<ScheduleEntry>(`tmax/schedule/${enc(u.email)}/`),
        listJson<Shift>(`tmax/shifts/${enc(u.email)}/`),
      ]);
      if (plans.length || times.length) {
        kept.push(`${u.name} (hat inzwischen Einsätze oder Zeiten)`);
        continue;
      }
      await deleteJson(`tmax/users/${enc(u.email)}.json`);
      removed++;
    } else if (ref.t === "customer") {
      await deleteCustomer(batch.companyId, ref.id);
      removed++;
    } else if (ref.t === "site") {
      siteIds.add(ref.id);
      await deleteJson(`tmax/sites/${batch.companyId}/${ref.slug}.json`);
      removed++;
    } else if (ref.t === "schedule") {
      await deleteJson(schedulePath(ref.email, ref.id));
      removed++;
    } else if (ref.t === "task") {
      const t = await getJson<Task>(taskPath(ref.id));
      if (t && (t.completedAt || t.areas.some((a) => a.done))) {
        kept.push(`Aufgabe „${t.title}" (schon begonnen)`);
        continue;
      }
      await deleteJson(taskPath(ref.id));
      removed++;
    } else if (ref.t === "plan") {
      const plan = await getJson<CleaningPlan>(planPath(batch.companyId, ref.id));
      if (plan) {
        await removeFutureOccurrences(plan, "0000-00-00");
        await deleteJson(planPath(batch.companyId, ref.id));
        removed++;
      }
    } else if (ref.t === "shift") {
      const s = await getJson<Shift>(shiftPath(ref.email, ref.id));
      if (s && s.importBatchId === batch.id && s.approval?.status !== "freigegeben") {
        await deleteJson(shiftPath(ref.email, ref.id));
        removed++;
      }
    }
  }
  if (siteIds.size) {
    const company = await companyById(batch.companyId);
    if (company) await mergeCompany(company, { ...company, sites: (company.sites || []).filter((s) => !siteIds.has(s.id)) });
  }
  await updateJson<ImportBatch>(batchPath(batch.companyId, batch.id), (cur) => ({
    ...(cur || batch),
    undoneAt: new Date().toISOString(),
    undoNote: kept.length ? `Geblieben: ${kept.slice(0, 20).join(", ")}` : undefined,
  }));
  return { removed, kept };
}

export function fieldLabel(kind: ImportKind, key: string): string {
  return FIELDS[kind].find((f) => f.key === key)?.label || key;
}
