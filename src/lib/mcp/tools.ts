/**
 * MCP-Werkzeuge (Bündel 13): Dieselben Fach-Funktionen, die auch die
 * App selbst nutzt — Dienstplan, Aufgaben, Team-Chat, Zeiten, Berichte.
 * Aufgerufen werden sie über /api/mcp (fremde KI mit Token) und über
 * /api/ai/ask (App-KI mit eigenem Schlüssel). In beiden Fällen gilt:
 * Es gelten die Rollen-Rechte der handelnden Person — Admins dürfen
 * für ihr Team anlegen, Arbeitskräfte nur für sich selbst, Clients
 * (Auftraggeber) haben keinen MCP-Zugriff.
 */
import { randomUUID } from "crypto";
import { withoutHealth } from "../ai/health";
import { aiPlanOf, tarifForTool } from "../ai/plan";
import { TARIFE } from "../tarif";
import { findUser } from "../auth";
import { viewAs } from "../employers";
import { entriesAt, shiftsAt } from "../workdata";
import { chatPath, convoKey } from "../chat";
import { companyById, companyMembers, leadsCompany } from "../company";
import { matchPerson, MORE_TOOLS } from "./mehr";
import type { ApiToken } from "../connectors";
import { documentPath, storeDocument } from "../documents";
import { listNotifications, notifyUser } from "../notify";
import { conflictWarnings, getAvailability, listAbsences, listEntries, schedulePath } from "../planning";
import { recordProtocol, shortChecksum } from "../protocol";
import { createAbsence, dayDe } from "../shift-request";
import { shiftsPdf } from "../pdf";
import { getJson, listJson, putJson } from "../store";
import { tellTask } from "../task-tell";
import { suggestTaskIcon, TASK_ICON_KEYS } from "../taskicons";
import { teamMonthStats, validMonth } from "../teamstats";
import {
  taskProgress,
  type Company,
  type CompanyDocument,
  type ScheduleEntry,
  type Shift,
  type StoredUser,
  type Task,
  type TaskArea,
} from "../types";

export type McpContext = {
  user: StoredUser;
  company: Company;
  owner: StoredUser | null;
  isAdmin: boolean;
  /** Anzeige-Suffix für Audit/Protokoll, z. B. „ (KI-Verbindung)". */
  viaLabel: string;
  /** Nur über den MCP-Konnektor: welcher KI-Client spricht (für Berichte). */
  client?: { key: import("../ai-activity").AiClientKey; name: string; tokenId?: string };
};

export type ToolResult = {
  ok: boolean;
  /** Strukturierte Antwort — wird der KI als Text (JSON) übergeben. */
  data: unknown;
  /** Kurze deutsche Zusammenfassung für Audit-Log + Protokoll-Kette. */
  summary: string;
  targetEmail?: string;
};

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
const taskPrefix = "tmax/tasks/";
const taskPath = (id: string) => `${taskPrefix}${id}.json`;

const berlinDate = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}
function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}
function cleanTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}
function todayStr(): string {
  return berlinDate(new Date().toISOString());
}

/** Kontext aus einem Zugriffs-Token (MCP) aufbauen. */
export async function contextFromToken(token: ApiToken): Promise<McpContext | null> {
  const account = await findUser(token.userEmail);
  if (!account || account.blockedAt) return null;
  const company = await companyById(token.companyId);
  if (!company) return null;
  const owns = company.ownerEmail === account.email.toLowerCase();
  // Das Token gilt für SEINE Firma, egal welcher Arbeitgeber in der App gewählt ist.
  const user = owns ? account : viewAs(account, company.id);
  // Eingeladene Leitungen dürfen hier dasselbe wie in der App (01.01.2027, vorher nur die Inhaberin).
  const isAdmin = owns || Boolean(user && leadsCompany(user, company));
  // Mitglied dieser Firma? Clients (Auftraggeber) sind ausgenommen.
  if (!user || (!isAdmin && (user.memberRole || "worker") === "client")) return null;
  const owner = await findUser(company.ownerEmail);
  return { user, company, owner, isAdmin, viaLabel: " (KI-Verbindung)" };
}

/** Kontext aus der eingeloggten Session (App-KI) aufbauen. */
export async function contextFromUser(
  user: StoredUser,
  company: Company,
): Promise<McpContext> {
  const owner = await findUser(company.ownerEmail);
  const isAdmin = leadsCompany(user, company);
  return { user, company, owner, isAdmin, viaLabel: " (App-KI)" };
}

type Person = { name: string; email: string; role: string };

async function team(ctx: McpContext): Promise<Person[]> {
  const members = await companyMembers(ctx.company.id);
  const people: Person[] = [
    ...(ctx.owner
      ? [{ name: ctx.owner.name, email: ctx.owner.email.toLowerCase(), role: "admin" }]
      : []),
    ...members
      .filter((m) => (m.memberRole || "worker") !== "client")
      .map((m) => ({ name: m.name, email: m.email.toLowerCase(), role: "member" })),
  ];
  return people;
}

/** Zielperson bestimmen: ohne Angabe = die handelnde Person selbst. */
async function resolveTarget(
  ctx: McpContext,
  forEmail: unknown,
): Promise<{ person: Person } | { error: string }> {
  const people = await team(ctx);
  const mine = ctx.user.email.toLowerCase();
  const hit = typeof forEmail === "string" && forEmail.trim() ? matchPerson(people, forEmail) : people.find((p) => p.email === mine) || { error: "Die Person gehört nicht zu dieser Firma." };
  if ("error" in hit) return ctx.isAdmin ? hit : { error: "Für andere Personen darf nur ein Admin arbeiten." };
  if (hit.email !== mine && !ctx.isAdmin) return { error: "Für andere Personen darf nur ein Admin arbeiten." };
  const person = people.find((p) => p.email === hit.email)!;
  return { person };
}

/* ── Belegte Zeiten aus dem eigenen Kalender (25.12.2026) ─────────────
   Gespeichert wird eine Datums-Ausnahme der Verfügbarkeit. Die Notiz trägt nur
   die Zeitfenster, nie den Inhalt eines Termins. */
const BUSY_MARK = "Kalender: ";
type Block = { from: string; to: string };
function parseBusy(note?: string): Block[] {
  if (!note || !note.startsWith(BUSY_MARK)) return [];
  const rest = note.slice(BUSY_MARK.length);
  if (rest.startsWith("ganzer Tag")) return [{ from: "00:00", to: "24:00" }];
  return rest.split(",").map((x) => x.trim().match(/^(\d{2}:\d{2})-(\d{2}:\d{2})$/)).filter((m): m is RegExpMatchArray => !!m).map((m) => ({ from: m[1], to: m[2] }));
}
function mergeBlocks(blocks: Block[]): Block[] {
  const sorted = [...blocks].sort((a, b) => a.from.localeCompare(b.from));
  const out: Block[] = [];
  for (const b of sorted) {
    const last = out[out.length - 1];
    if (last && b.from <= last.to) last.to = b.to > last.to ? b.to : last.to;
    else out.push({ ...b });
  }
  return out;
}
/** Verfügbare Fenster minus belegte Zeiten. Reste unter 30 Minuten fallen weg. */
function subtractBlocks(windows: Block[], busy: Block[]): Block[] {
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  let rest = windows.map((w) => ({ ...w }));
  for (const b of busy) {
    rest = rest.flatMap((w) => {
      if (b.to <= w.from || b.from >= w.to) return [w];
      const parts: Block[] = [];
      if (b.from > w.from) parts.push({ from: w.from, to: b.from });
      if (b.to < w.to) parts.push({ from: b.to, to: w.to });
      return parts;
    });
  }
  return rest.filter((w) => min(w.to) - min(w.from) >= 30);
}
/** Einsatz der Firma über seine ID finden (Admin). */
async function findEntry(ctx: McpContext, id: unknown): Promise<{ entry: ScheduleEntry; person: Person } | null> {
  if (typeof id !== "string" || !id.trim()) return null;
  for (const person of await team(ctx)) {
    const entry = (await listEntries(person.email)).find((e) => e.id === id.trim() && (!e.companyId || e.companyId === ctx.company.id));
    if (entry) return { entry, person };
  }
  return null;
}

/* ── Werkzeug-Definitionen (JSON-Schema) ─────────────────────────────── */

export type ToolDef = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (ctx: McpContext, args: Record<string, unknown>) => Promise<ToolResult>;
};

const personProp = {
  forEmail: {
    type: "string",
    description: "E-Mail oder Name der Person (leer = die handelnde Person selbst; andere nur als Leitung).",
  },
};

/** Objekt der Firma über seinen Namen, Groß- und Kleinschreibung egal. */
const siteOf = (ctx: McpContext, name: unknown): string | undefined => {
  const want = typeof name === "string" ? name.trim().toLowerCase() : "";
  return want ? (ctx.company.sites || []).find((s) => s.name.trim().toLowerCase() === want)?.name : undefined;
};
const failed = (data: Record<string, unknown>): ToolResult => {
  const error = typeof data.error === "string" ? data.error : "Das hat nicht geklappt.";
  return { ok: false, data: { error }, summary: error };
};

export const MCP_TOOLS: ToolDef[] = [
  {
    name: "schifta_team_list",
    description: "Team der Firma ansehen: Name, E-Mail und Rolle aller internen Mitglieder.",
    inputSchema: { type: "object", properties: {} },
    async run(ctx) {
      const people = await team(ctx);
      return {
        ok: true,
        data: { team: people },
        summary: `Team angesehen (${people.length} Personen)`,
      };
    },
  },
  {
    name: "schifta_team_invite",
    description: "Mitarbeiter einladen: Stundello schickt der Person einen Einladungs-Link per E-Mail, darüber tritt sie der Firma bei. Nur Admins. Lädt immer als Mitarbeiter ein (Admin-Zugang vergibt der Inhaber in der App). Für mehrere Personen mehrfach aufrufen.",
    inputSchema: {
      type: "object",
      required: ["email"],
      properties: {
        email: { type: "string", description: "E-Mail der Person" },
        name: { type: "string", description: "Vorname für die Anrede in der Mail (optional)" },
        site: { type: "string", description: "Objekt, für das die Person eingeplant wird (optional)" },
      },
    },
    async run(ctx, args) {
      const fail = (error: string) => ({ ok: false, data: { error }, summary: error });
      if (!ctx.isAdmin) return fail("Einladen darf die Leitung.");
      const to = typeof args.email === "string" ? args.email.trim().toLowerCase() : "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) || to.length > 254) return fail("Bitte eine gültige E-Mail angeben.");
      if (to === ctx.user.email.toLowerCase()) return fail("Das ist die eigene Adresse.");
      const { findMember } = await import("../company");
      if (await findMember(to, ctx.company.id)) return fail(`${to} gehört schon zum Team.`);
      const { createInvite, markInviteSent } = await import("../invites");
      const { issueInviteCode } = await import("../invite-code");
      const { sendInviteLinkMail } = await import("../mail");
      const { appBaseUrl } = await import("../appurl");
      const invite = await createInvite(ctx.company, "worker", { email: ctx.user.email, name: ctx.user.name }, to, cleanText(args.site, 80));
      const sent = await sendInviteLinkMail({
        to,
        companyName: ctx.company.name,
        inviterName: ctx.user.name,
        url: `${appBaseUrl()}/einladung/${invite.token}`,
        greetName: cleanText(args.name, 40),
        role: "worker",
        // Nur in der Mail an die eingeladene Adresse; das Ergebnis des Werkzeugs nennt den Code nie.
        code: await issueInviteCode(invite),
      }).catch(() => false);
      await markInviteSent(invite.token, sent);
      return {
        ok: true,
        data: { email: to, mailSent: sent, expiresAt: invite.expiresAt },
        summary: sent ? `Einladung an ${to} verschickt` : `Einladung für ${to} angelegt, die Mail ging gerade nicht raus (in der App erneut senden)`,
        targetEmail: to,
      };
    },
  },
  {
    name: "schifta_schedule_list",
    description: "Dienstplan-Einsätze einer Person in einem Zeitraum lesen (Standard: ab heute, 14 Tage).",
    inputSchema: {
      type: "object",
      properties: {
        ...personProp,
        from: { type: "string", description: "Startdatum YYYY-MM-DD" },
        to: { type: "string", description: "Enddatum YYYY-MM-DD" },
      },
    },
    async run(ctx, args) {
      const target = await resolveTarget(ctx, args.forEmail);
      if ("error" in target) return { ok: false, data: { error: target.error }, summary: target.error };
      const from = cleanDate(args.from) || todayStr();
      const to = cleanDate(args.to) || berlinDate(new Date(Date.now() + 14 * 86400_000).toISOString());
      const entries = (await entriesAt(ctx.company.id, target.person.email)).filter(
        (e) => e.date >= from && e.date <= to,
      );
      return {
        ok: true,
        data: { for: target.person, from, to, entries },
        summary: `Dienstplan von ${target.person.name} gelesen (${entries.length} Einsätze, ${from} bis ${to})`,
        targetEmail: target.person.email,
      };
    },
  },
  {
    name: "schifta_schedule_create",
    description: "Einen Einsatz im Dienstplan anlegen. Konflikt-Warnungen (Abwesenheit/Verfügbarkeit) werden zurückgegeben.",
    inputSchema: {
      type: "object",
      required: ["date", "startTime", "title"],
      properties: {
        ...personProp,
        date: { type: "string", description: "Datum YYYY-MM-DD" },
        startTime: { type: "string", description: "Start HH:MM" },
        endTime: { type: "string", description: "Ende HH:MM (optional)" },
        title: { type: "string", description: "Was/wo — z. B. Fitnessstudio putzen" },
        label: { type: "string", description: "Objekt/Kunde (optional)" },
        note: { type: "string", description: "Besonderheiten für die Person: Zugang, Schlüssel, Grund der Schicht (optional)" },
      },
    },
    async run(ctx, args) {
      const target = await resolveTarget(ctx, args.forEmail);
      if ("error" in target) return { ok: false, data: { error: target.error }, summary: target.error };
      const date = cleanDate(args.date);
      const startTime = cleanTime(args.startTime);
      const title = cleanText(args.title, 120);
      if (!date || !startTime || !title) {
        const error = "Datum, Startzeit und Titel werden gebraucht.";
        return { ok: false, data: { error }, summary: error };
      }
      const entry: ScheduleEntry = {
        id: randomUUID(),
        userEmail: target.person.email,
        companyId: ctx.company.id,
        date,
        startTime,
        endTime: cleanTime(args.endTime),
        title,
        label: cleanText(args.label, 80),
        ...(cleanText(args.note, 500) ? { note: cleanText(args.note, 500) } : {}),
        assignedBy:
          target.person.email !== ctx.user.email.toLowerCase()
            ? ctx.user.email.toLowerCase()
            : undefined,
        ...(ctx.client ? { via: ctx.client.key } : {}),
        createdAt: new Date().toISOString(),
      };
      await putJson(schedulePath(target.person.email, entry.id), entry);
      // Die Person erfährt es sofort, genau wie beim Planen in der App (Stefan, 31.12.2026: „verschickt worden").
      const told = entry.userEmail.toLowerCase() !== ctx.user.email.toLowerCase();
      if (told)
        await notifyUser({
          userEmail: entry.userEmail,
          companyId: ctx.company.id,
          kind: "assignment",
          title: "Neuer Einsatz",
          body: `${entry.label || title}, ${dayDe(date)}, ab ${startTime} Uhr. Geplant von ${ctx.user.name}.`,
          ref: { type: "shift", id: entry.id, email: entry.userEmail.toLowerCase() },
          plan: { date, startTime, endTime: entry.endTime, place: entry.label || title, title, change: "neu", count: 1 },
        }).catch(() => undefined);
      const warnings = conflictWarnings({
        absences: await listAbsences(ctx.company.id),
        availability: await getAvailability(ctx.company.id, target.person.email),
        email: target.person.email,
        name: target.person.name,
        date,
        startTime,
        endTime: entry.endTime,
      });
      return {
        ok: true,
        data: { entry, warnings, benachrichtigt: told },
        summary: `Einsatz angelegt: ${target.person.name} · ${date} ${startTime} Uhr · „${title}"${warnings.length ? ` (Warnung: ${warnings.join(" ")})` : ""}`,
        targetEmail: target.person.email,
      };
    },
  },
  {
    name: "schifta_tasks_list",
    description: "Aufgaben lesen — Admins sehen alle Aufgaben der Firma, Arbeitskräfte ihre eigenen.",
    inputSchema: {
      type: "object",
      properties: {
        ...personProp,
        date: { type: "string", description: "Nur Aufgaben an diesem Tag YYYY-MM-DD (optional)" },
      },
    },
    async run(ctx, args) {
      const all = await listJson<Task>(taskPrefix);
      let tasks = all.filter((t) => t.companyId === ctx.company.id);
      if (!ctx.isAdmin) {
        tasks = tasks.filter((t) => t.forEmail === ctx.user.email.toLowerCase());
      } else if (typeof args.forEmail === "string" && args.forEmail.trim()) {
        tasks = tasks.filter((t) => t.forEmail === (args.forEmail as string).trim().toLowerCase());
      }
      const date = cleanDate(args.date);
      if (date) tasks = tasks.filter((t) => t.date === date);
      tasks.sort((a, b) => `${a.date}T${a.dueTime || ""}`.localeCompare(`${b.date}T${b.dueTime || ""}`));
      // Sortiert von alt nach neu: bei sehr vielen zählen die jüngsten, nicht die ältesten.
      const slim = tasks.slice(-100).map((t) => ({
        id: t.id,
        title: t.title,
        forEmail: t.forEmail,
        date: t.date,
        dueTime: t.dueTime,
        note: t.note,
        priority: t.priority,
        areas: t.areas.map((a) => ({ label: a.label, done: a.done, priority: a.priority, hint: a.hint, photos: (a.photos || []).length })),
        progress: taskProgress(t),
      }));
      return {
        ok: true,
        data: { tasks: slim },
        summary: `Aufgaben gelesen (${slim.length})`,
      };
    },
  },
  {
    name: "schifta_task_create",
    description: "Aufgabe mit Checkliste (Bereiche) anlegen. Admins für Team-Mitglieder, Arbeitskräfte für sich selbst.",
    inputSchema: {
      type: "object",
      required: ["title"],
      properties: {
        ...personProp,
        title: { type: "string", description: "Titel der Aufgabe" },
        date: { type: "string", description: "Tag YYYY-MM-DD (Standard: heute)" },
        dueTime: { type: "string", description: "Fälligkeits-Uhrzeit HH:MM (optional)" },
        siteName: { type: "string", description: "Objekt der Firma (Name), an dem die Aufgabe anfällt (optional)" },
        note: { type: "string", description: "Kurze Notiz (optional)" },
        priority: { type: "string", enum: ["hoch", "normal"], description: "Priorität der ganzen Aufgabe (nur Admins)" },
        areas: {
          type: "array",
          items: {
            anyOf: [
              { type: "string" },
              {
                type: "object",
                required: ["label"],
                properties: {
                  label: { type: "string" },
                  priority: { type: "string", enum: ["hoch", "normal"], description: "hoch = zuerst erledigen, z. B. Toiletten" },
                  hint: { type: "string", description: "Anweisung dazu, z. B. „hinten rechts besonders gründlich\"" },
                },
              },
            ],
          },
          description: "Bereiche als Checkliste: Namen oder Objekte mit Priorität und Hinweis, z. B. [\"Boden\", {\"label\":\"Toiletten\",\"priority\":\"hoch\",\"hint\":\"Spiegel und Armaturen\"}] (Standard: ein Bereich „Aufgabe\")",
        },
      },
    },
    async run(ctx, args) {
      const target = await resolveTarget(ctx, args.forEmail);
      if ("error" in target) return { ok: false, data: { error: target.error }, summary: target.error };
      const title = cleanText(args.title, 120);
      if (!title) {
        const error = "Ein Titel wird gebraucht.";
        return { ok: false, data: { error }, summary: error };
      }
      const specs = Array.isArray(args.areas)
        ? (args.areas as unknown[])
            .map((a) => {
              if (a && typeof a === "object") {
                const o = a as { label?: unknown; priority?: unknown; hint?: unknown };
                const label = cleanText(o.label, 60);
                return label
                  ? { label, priority: ctx.isAdmin && o.priority === "hoch" ? ("hoch" as const) : undefined, hint: cleanText(o.hint, 200) }
                  : null;
              }
              const label = cleanText(a, 60);
              return label ? { label, priority: undefined, hint: undefined } : null;
            })
            .filter((a): a is { label: string; priority: "hoch" | undefined; hint: string | undefined } => Boolean(a))
            .slice(0, 24)
        : [];
      const areas: TaskArea[] = (specs.length ? specs : [{ label: "Aufgabe", priority: undefined, hint: undefined }]).map((s) => ({
        id: randomUUID(),
        label: s.label,
        icon: TASK_ICON_KEYS.includes("check") ? "check" : suggestTaskIcon(s.label),
        done: false,
        ...(s.priority ? { priority: s.priority } : {}),
        ...(s.hint ? { hint: s.hint } : {}),
      }));
      const wanted = (cleanText(args.siteName, 120) || "").toLowerCase();
      const site = wanted ? (ctx.company.sites || []).find((x) => x.name.toLowerCase() === wanted) : undefined;
      const task: Task = {
        id: randomUUID(),
        companyId: ctx.company.id,
        title,
        forEmail: target.person.email,
        createdBy: ctx.user.email.toLowerCase(),
        date: cleanDate(args.date) || todayStr(),
        dueTime: cleanTime(args.dueTime),
        note: cleanText(args.note, 300),
        ...(site ? { siteName: site.name } : {}),
        ...(ctx.isAdmin && args.priority === "hoch" ? { priority: "hoch" as const } : {}),
        areas,
        ...(ctx.client ? { via: ctx.client.key } : {}),
        createdAt: new Date().toISOString(),
      };
      await putJson(taskPath(task.id), task);
      const told = await tellTask(task, ctx.user);
      return {
        ok: true,
        data: { task: { id: task.id, title: task.title, forEmail: task.forEmail, date: task.date, areas: areas.map((a) => a.label) }, benachrichtigt: told },
        summary: `Aufgabe erstellt: „${title}" für ${target.person.name} · ${areas.length} ${areas.length === 1 ? "Bereich" : "Bereiche"} (${areas.map((a) => a.label).join(", ")})`,
        targetEmail: target.person.email,
      };
    },
  },
  {
    name: "schifta_site_create",
    description: "Objekt (Einsatzort) anlegen: Name, Adresse, Hinweis fürs Team. Nur Admins. Für mehrere Objekte mehrfach aufrufen.",
    inputSchema: {
      type: "object",
      required: ["name"],
      properties: {
        name: { type: "string", description: "Name des Objekts, z. B. „Praxis Dr. Sommer\"" },
        address: { type: "string", description: "Straße und Nummer, PLZ Ort (optional)" },
        note: { type: "string", description: "Hinweis fürs Team, z. B. Schlüssel (optional)" },
      },
    },
    async run(ctx, args) {
      const fail = (error: string) => ({ ok: false, data: { error }, summary: error });
      if (!ctx.isAdmin) return fail("Objekte legt die Leitung an.");
      const name = cleanText(args.name, 80);
      if (!name) return fail("Das Objekt braucht einen Namen.");
      const { listSites, NEW_SITE_COLOR, upsertSite } = await import("../sites");
      if ((await listSites(ctx.company.id)).some((s) => s.name.toLowerCase() === name.toLowerCase())) return fail(`„${name}" gibt es schon.`);
      const site = await upsertSite(ctx.company.id, { name, color: NEW_SITE_COLOR, address: cleanText(args.address, 200), note: cleanText(args.note, 400) });
      await (await import("../sitelink")).linkSite(ctx.company.id, { name, address: cleanText(args.address, 160) });
      return { ok: true, data: { site: { name: site.name, address: site.address } }, summary: `Objekt angelegt: ${site.name}${site.address ? `, ${site.address}` : ""}` };
    },
  },
  {
    name: "schifta_chat_send",
    description: "Eine Nachricht an eine Person aus dem Team schicken (Team-Chat).",
    inputSchema: {
      type: "object",
      required: ["toEmail", "body"],
      properties: {
        toEmail: { type: "string", description: "E-Mail oder Name der Person aus dem Team" },
        body: { type: "string", description: "Nachrichtentext" },
      },
    },
    async run(ctx, args) {
      const people = await team(ctx);
      const hit = matchPerson(people, args.toEmail);
      const to = "error" in hit ? "" : hit.email;
      const person = people.find((p) => p.email === to);
      if (!person || to === ctx.user.email.toLowerCase()) {
        const error = "error" in hit ? hit.error : "Person nicht im Team gefunden.";
        return { ok: false, data: { error }, summary: error };
      }
      const text = typeof args.body === "string" ? args.body.trim().slice(0, 2000) : "";
      if (!text) {
        const error = "Nachricht ist leer.";
        return { ok: false, data: { error }, summary: error };
      }
      const myEmail = ctx.user.email.toLowerCase();
      const { talkStop } = await import("../chat-safety");
      const stop = await talkStop(ctx.company.id, myEmail, person.email, person.name);
      if (stop) return { ok: false, data: { error: stop }, summary: stop };
      const message = {
        id: randomUUID(),
        companyId: ctx.company.id,
        convoKey: convoKey(myEmail, person.email),
        fromEmail: myEmail,
        fromName: ctx.user.name,
        toEmail: person.email,
        body: text,
        createdAt: new Date().toISOString(),
      };
      await putJson(chatPath(ctx.company.id, message.convoKey, message.id), message);
      await notifyUser({
        userEmail: person.email,
        companyId: ctx.company.id,
        kind: "chat.message",
        title: `Nachricht von ${ctx.user.name}`,
        body: text.length > 140 ? `${text.slice(0, 140)}…` : text,
        ref: { type: "chat", id: message.id, email: myEmail },
      });
      return {
        ok: true,
        data: { message: { id: message.id, toEmail: person.email, body: text } },
        summary: `Nachricht an ${person.name} geschickt: „${text.slice(0, 80)}${text.length > 80 ? "…" : ""}"`,
        targetEmail: person.email,
      };
    },
  },
  {
    name: "schifta_announcement_create",
    description: "Eine Ansage an das ganze Team, an die Leute bestimmter Objekte oder an einzelne Personen schicken. Alle bestätigen, dass sie gelesen haben; mit `options` wird daraus eine Frage mit Antworten zum Antippen. Nur für die Leitung. Für eine Nachricht an eine einzelne Person ist schifta_chat_send gedacht.",
    inputSchema: {
      type: "object",
      required: ["body"],
      properties: {
        body: { type: "string", description: "Der Text der Ansage, kurz und klar" },
        title: { type: "string", description: "Überschrift, höchstens fünf Wörter" },
        sites: { type: "array", items: { type: "string" }, description: "Nur an die Leute dieser Objekte (genaue Namen aus schifta_sites_list). Weglassen = alle" },
        people: { type: "array", items: { type: "string" }, description: "Nur an diese Personen (E-Mail aus dem Team). Weglassen = alle" },
        important: { type: "boolean", description: "Wichtig: steht oben und erinnert nach einem Tag einmal" },
        options: { type: "array", items: { type: "string" }, description: "Zwei bis vier Antworten, wenn es eine Frage ist, z. B. Ja, Nein" },
        date: { type: "string", description: "Später senden: Tag JJJJ-MM-TT" },
        startTime: { type: "string", description: "Später senden: Uhrzeit HH:MM" },
        until: { type: "string", description: "Gültig bis einschließlich JJJJ-MM-TT" },
      },
    },
    async run(ctx, args) {
      const fail = (error: string) => ({ ok: false, data: { error }, summary: error });
      if (ctx.user.role !== "lead") return fail("Ansagen schreibt nur die Leitung.");
      const { berlinTime, publishAnnouncement } = await import("../announce-send");
      const people = (await team(ctx)).map((p) => ({ ...p, role: p.role === "admin" ? "lead" : p.role }));
      const publishAt = typeof args.date === "string" ? berlinTime(args.date, typeof args.startTime === "string" ? args.startTime : "07:00") : undefined;
      if (typeof args.date === "string" && !publishAt) return fail("Den Zeitpunkt habe ich nicht verstanden.");
      const r = await publishAnnouncement({ me: ctx.user, company: ctx.company, people }, { ...args, publishAt }, ctx.viaLabel);
      if ("error" in r) return fail(r.error);
      const later = Boolean(r.a.publishAt && !r.a.sentAt), n = r.to.length;
      return { ok: true, data: { id: r.a.id, recipients: n, planned: later }, summary: `Ansage ${later ? "geplant" : "geschickt"}, ${n} ${n === 1 ? "Person bekommt" : "Personen bekommen"} sie.` };
    },
  },
  {
    name: "schifta_rooms_list",
    description: "Räume eines Objekts nach Priorität lesen, wichtigster zuerst (A, B, C …), mit Hinweis, worauf es ankommt.",
    inputSchema: { type: "object", required: ["siteName"], properties: { siteName: { type: "string", description: "Genauer Name aus schifta_sites_list" } } },
    async run(ctx, args) {
      const { onSiteNameKey } = await import("../onsite");
      const { getRooms } = await import("../rooms");
      const { letterOf } = await import("../rooms-data");
      const name = String(args.siteName || "").trim().toLowerCase();
      const site = (ctx.company.sites || []).find((s) => s.name.toLowerCase() === name);
      if (!site) return { ok: false, data: { error: "Objekt nicht gefunden." }, summary: "Objekt nicht gefunden." };
      const rooms = (await getRooms(ctx.company, { id: site.id || onSiteNameKey(site.name), name: site.name })).rooms;
      return { ok: true, data: { siteName: site.name, rooms: rooms.map((r, i) => ({ id: r.id, priority: letterOf(i), name: r.name, focus: r.focus || "" })) }, summary: `Räume gelesen: ${site.name} (${rooms.length})` };
    },
  },
  {
    name: "schifta_rooms_set",
    description: "Räume und Prioritäten eines Objekts ändern. Entweder `wish` in einem Satz („Zuerst WC, auf Kalk achten, dann Küche, Flur zuletzt, Teeküche dazu“) oder `rooms` als vollständige Liste in der neuen Reihenfolge. Fotos und Erledigtes bleiben am Raum. Nur für die Leitung, ab Plus.",
    inputSchema: {
      type: "object",
      required: ["siteName"],
      properties: {
        siteName: { type: "string", description: "Genauer Name aus schifta_sites_list" },
        wish: { type: "string", description: "Was sich ändern soll, in einem Satz" },
        rooms: { type: "array", items: { type: "object", properties: { id: { type: "string" }, name: { type: "string" }, focus: { type: "string", description: "Worauf es ankommt" } }, required: ["name"] }, description: "Alle Räume, wichtigster zuerst; id aus schifta_rooms_list mitgeben" },
      },
    },
    async run(ctx, args) {
      const fail = (error: string) => ({ ok: false, data: { error }, summary: error });
      if (ctx.user.role !== "lead") return fail("Die Reihenfolge legt die Leitung fest.");
      const { tarifIdOf } = await import("../tarif");
      if (tarifIdOf(ctx.company) === "free") return fail("Prioritäten gibt es ab Plus.");
      const { onSiteNameKey } = await import("../onsite");
      const { getRooms, saveRooms } = await import("../rooms");
      const { draftRooms, fromModel } = await import("../rooms-draft");
      const { letterOf } = await import("../rooms-data");
      const name = String(args.siteName || "").trim().toLowerCase();
      const hit = (ctx.company.sites || []).find((s) => s.name.toLowerCase() === name);
      if (!hit) return fail("Objekt nicht gefunden.");
      const site = { id: hit.id || onSiteNameKey(hit.name), name: hit.name };
      const have = (await getRooms(ctx.company, site)).rooms.map((r) => ({ id: r.id, name: r.name, focus: r.focus || "" }));
      const draft = Array.isArray(args.rooms) ? fromModel(have, { rooms: args.rooms }) : draftRooms(String(args.wish || "").slice(0, 1500), have);
      if (!draft?.changed) return fail("Das habe ich nicht verstanden. Zum Beispiel: Zuerst WC, dann Küche, Flur zuletzt.");
      const sheet = await saveRooms(ctx.company.id, site, draft.rooms, ctx.user.name);
      return { ok: true, data: { siteName: hit.name, rooms: sheet.rooms.map((r, i) => ({ id: r.id, priority: letterOf(i), name: r.name, focus: r.focus || "" })) }, summary: `Räume in ${hit.name} neu geordnet: ${sheet.rooms.slice(0, 4).map((r, i) => `${letterOf(i)} ${r.name}`).join(", ")}` };
    },
  },
  {
    name: "schifta_sites_list",
    description: "Objekte (Einsatzorte) der Firma lesen: Name, Adresse und Hinweis. Nützlich, bevor ein Einsatz oder eine Aufgabe für ein Objekt angelegt wird.",
    inputSchema: { type: "object", properties: {} },
    async run(ctx) {
      const sites = (ctx.company.sites || []).map((x) => ({ name: x.name, address: x.address || "", note: (x as { note?: string }).note || "" }));
      return { ok: true, data: { sites }, summary: `Objekte gelesen (${sites.length})` };
    },
  },
  {
    name: "schifta_live",
    description: "Wer arbeitet gerade? Laufende und pausierte Schichten mit Objekt und Beginn. Admins sehen das ganze Team, Arbeitskräfte nur sich selbst. Zeiten werden nur gelesen: starten und beenden geht bewusst nur in der App, am Objekt.",
    inputSchema: { type: "object", properties: {} },
    async run(ctx) {
      const people = ctx.isAdmin ? await team(ctx) : (await team(ctx)).filter((x) => x.email === ctx.user.email.toLowerCase());
      const rows = await Promise.all(
        people.map(async (person) => {
          const active = (await shiftsAt(ctx.company.id, person.email)).find((x) => x.status === "running" || x.status === "paused");
          return active ? { name: person.name, email: person.email, status: active.status === "paused" ? "Pause" : "arbeitet", site: active.label || "", since: active.startAt } : null;
        }),
      );
      const working = rows.filter((x): x is NonNullable<typeof x> => Boolean(x));
      return { ok: true, data: { now: new Date().toISOString(), working, idle: people.length - working.length }, summary: `Live-Stand gelesen (${working.length} im Einsatz)` };
    },
  },
  {
    name: "schifta_absences_list",
    description: "Abwesenheiten lesen (Urlaub oder abwesend, ohne Grund) mit Zeitraum und Stand (beantragt, genehmigt, abgelehnt). Admins sehen alle, Arbeitskräfte ihre eigenen.",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "Nur Abwesenheiten, die an oder nach diesem Tag enden, YYYY-MM-DD (Standard: heute)" },
        ...personProp,
      },
    },
    async run(ctx, args) {
      const from = typeof args.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.from) ? args.from : berlinDate(new Date().toISOString());
      const me = ctx.user.email.toLowerCase();
      const wanted = typeof args.forEmail === "string" && args.forEmail.trim() ? args.forEmail.trim().toLowerCase() : "";
      const list = (await listAbsences(ctx.company.id))
        .filter((a) => a.to >= from)
        .filter((a) => (ctx.isAdmin ? !wanted || a.userEmail.toLowerCase() === wanted : a.userEmail.toLowerCase() === me))
        .map((a) => ({ id: a.id, name: a.userName, email: a.userEmail, kind: a.kind === "urlaub" ? "urlaub" : "abwesend", from: a.from, to: a.to, status: a.status })); // krank und sonstiges sehen gleich aus
      return { ok: true, data: { absences: list }, summary: `Abwesenheiten gelesen (${list.length})` };
    },
  },
  {
    name: "schifta_absence_request",
    description: "Urlaub oder eine andere Abwesenheit für die handelnde Person beantragen. Die Leitung entscheidet in der App. Krankmeldungen gehen nur in der App (dort mit Nachweis).",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["urlaub", "sonstiges"], description: "Art der Abwesenheit" },
        from: { type: "string", description: "Erster Tag YYYY-MM-DD" },
        to: { type: "string", description: "Letzter Tag YYYY-MM-DD (Standard: derselbe Tag)" },
        note: { type: "string", description: "Kurze Notiz für die Leitung (optional)" },
      },
      required: ["kind", "from"],
    },
    async run(ctx, args) {
      const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
      const kind = args.kind === "urlaub" || args.kind === "sonstiges" ? args.kind : null;
      const from = day(args.from);
      const to = day(args.to) || from;
      if (!kind || !from || to < from) {
        const error = "Art (urlaub oder sonstiges) und Zeitraum (von ≤ bis, YYYY-MM-DD) werden gebraucht.";
        return { ok: false, data: { error }, summary: error };
      }
      const absence = await createAbsence({ me: ctx.user, company: ctx.company, kind, from, to, note: typeof args.note === "string" ? args.note.trim().slice(0, 300) : undefined });
      return {
        ok: true,
        data: { id: absence.id, kind: absence.kind, from: absence.from, to: absence.to, status: absence.status },
        summary: `${kind === "urlaub" ? "Urlaub" : "Abwesenheit"} beantragt: ${from}${to !== from ? ` bis ${to}` : ""}${ctx.viaLabel}`,
      };
    },
  },
  {
    name: "schifta_busy_set",
    description: "Eigene Termine aus dem persönlichen Kalender als belegte Zeit eintragen, damit die Planung sie kennt. Gespeichert wird nur das Zeitfenster, nie Titel, Ort oder Inhalt des Termins. Ohne Uhrzeiten gilt der ganze Tag als belegt. Gilt nur für die handelnde Person selbst.",
    inputSchema: {
      type: "object",
      required: ["blocks"],
      properties: {
        blocks: {
          type: "array",
          description: "Belegte Zeiten, höchstens 60 je Aufruf",
          items: {
            type: "object",
            required: ["date"],
            properties: {
              date: { type: "string", description: "Datum YYYY-MM-DD" },
              startTime: { type: "string", description: "Beginn HH:MM (leer = ganzer Tag)" },
              endTime: { type: "string", description: "Ende HH:MM (leer = ganzer Tag)" },
            },
          },
        },
      },
    },
    async run(ctx, args) {
      const raw = Array.isArray(args.blocks) ? (args.blocks as Record<string, unknown>[]).slice(0, 60) : [];
      const byDate = new Map<string, { from: string; to: string }[]>();
      for (const b of raw) {
        const date = cleanDate(b?.date);
        if (!date || date < todayStr()) continue;
        const from = cleanTime(b?.startTime), to = cleanTime(b?.endTime);
        const block = from && to && from < to ? { from, to } : { from: "00:00", to: "24:00" };
        byDate.set(date, [...(byDate.get(date) || []), block]);
      }
      if (!byDate.size) {
        const error = "Mindestens ein Termin mit Datum (heute oder später) wird gebraucht.";
        return { ok: false, data: { error }, summary: error };
      }
      const { addException, getAvailabilityV2, listExceptions, removeException } = await import("../availability2");
      const { weekdayOf } = await import("../types");
      const email = ctx.user.email.toLowerCase();
      const v2 = await getAvailabilityV2(ctx.company.id, email);
      const exceptions = await listExceptions(ctx.company.id, email);
      const saved: { date: string; belegt: string }[] = [];
      const skipped: { date: string; grund: string }[] = [];
      for (const [date, blocks] of byDate) {
        const prev = exceptions.find((e) => e.date === date);
        if (prev && !(prev.note || "").startsWith(BUSY_MARK)) {
          skipped.push({ date, grund: "Für den Tag ist in Stundello schon eine eigene Ausnahme eingetragen." });
          continue;
        }
        const busy = mergeBlocks([...parseBusy(prev?.note), ...blocks]);
        const whole = busy.some((b) => b.from === "00:00" && b.to === "24:00");
        const base = v2?.weekly[weekdayOf(date)];
        if (base === "off") {
          skipped.push({ date, grund: "An dem Wochentag bist du ohnehin nicht verfügbar." });
          continue;
        }
        if (!whole && base === undefined) {
          skipped.push({ date, grund: "Für den Wochentag ist noch keine Verfügbarkeit hinterlegt. Bitte erst die Wochen-Verfügbarkeit in Stundello eintragen, dann kann ein Teil des Tages belegt werden." });
          continue;
        }
        const rest = whole ? [] : subtractBlocks(base || [], busy);
        if (prev) await removeException(ctx.company.id, prev.id);
        const note = `${BUSY_MARK}${whole ? "ganzer Tag" : busy.map((b) => `${b.from}-${b.to}`).join(", ")}`.slice(0, 140);
        await addException(ctx.company.id, email, rest.length ? { date, kind: "window", windows: rest, note } : { date, kind: "off", note });
        saved.push({ date, belegt: whole || !rest.length ? "ganzer Tag" : busy.map((b) => `${b.from} bis ${b.to}`).join(", ") });
      }
      return {
        ok: saved.length > 0,
        data: { gespeichert: saved, uebersprungen: skipped, hinweis: "Die Leitung sieht nur, dass die Zeit belegt ist, nicht warum." },
        summary: `Belegte Zeiten aus dem eigenen Kalender eingetragen: ${saved.length} Tag(e)${skipped.length ? `, ${skipped.length} übersprungen` : ""}${ctx.viaLabel}`,
      };
    },
  },
  {
    name: "schifta_busy_clear",
    description: "Belegte Zeiten wieder entfernen, die über schifta_busy_set aus dem eigenen Kalender kamen. Mit Datum nur diesen Tag, sonst alle ab heute. Gilt nur für die handelnde Person selbst.",
    inputSchema: { type: "object", properties: { date: { type: "string", description: "Datum YYYY-MM-DD (leer = alle ab heute)" } } },
    async run(ctx, args) {
      const { listExceptions, removeException } = await import("../availability2");
      const date = cleanDate(args.date);
      const mine = (await listExceptions(ctx.company.id, ctx.user.email)).filter((e) => (e.note || "").startsWith(BUSY_MARK) && (date ? e.date === date : e.date >= todayStr()));
      for (const e of mine) await removeException(ctx.company.id, e.id);
      return { ok: true, data: { entfernt: mine.length }, summary: `Belegte Zeiten aus dem Kalender entfernt (${mine.length})${ctx.viaLabel}` };
    },
  },
  {
    name: "schifta_schedule_move",
    description: "Einen bestehenden Einsatz verschieben oder umbesetzen (nur Admin): neues Datum, neue Uhrzeit oder eine andere Person. Die Einsatz-ID kommt aus schifta_schedule_list. Konflikt-Warnungen werden zurückgegeben, die Betroffenen bekommen eine Meldung in der App.",
    inputSchema: {
      type: "object",
      required: ["entryId"],
      properties: {
        entryId: { type: "string", description: "ID des Einsatzes" },
        date: { type: "string", description: "Neues Datum YYYY-MM-DD (optional)" },
        startTime: { type: "string", description: "Neuer Beginn HH:MM (optional)" },
        endTime: { type: "string", description: "Neues Ende HH:MM (optional)" },
        toEmail: { type: "string", description: "E-Mail oder Name der Person, die den Einsatz übernimmt (optional)" },
      },
    },
    async run(ctx, args) {
      if (!ctx.isAdmin) {
        const error = "Einsätze verschieben darf nur ein Admin.";
        return { ok: false, data: { error }, summary: error };
      }
      const found = await findEntry(ctx, args.entryId);
      if (!found) {
        const error = "Der Einsatz wurde nicht gefunden.";
        return { ok: false, data: { error }, summary: error };
      }
      const people = await team(ctx);
      const given = typeof args.toEmail === "string" && args.toEmail.trim() ? matchPerson(people, args.toEmail) : null;
      const toEmail = given ? ("error" in given ? "" : given.email) : found.entry.userEmail.toLowerCase();
      const target = people.find((p) => p.email === toEmail);
      if (!target) {
        const error = "Die Person gehört nicht zu dieser Firma.";
        return { ok: false, data: { error }, summary: error };
      }
      const date = cleanDate(args.date) || found.entry.date;
      const startTime = cleanTime(args.startTime) || found.entry.startTime;
      const endTime = cleanTime(args.endTime) || found.entry.endTime;
      // 22 bis 6 Uhr ist eine Nachtschicht und erlaubt; nur gleich geht nicht.
      if (endTime && endTime === startTime) {
        const error = "Beginn und Ende sind gleich.";
        return { ok: false, data: { error }, summary: error };
      }
      if (date === found.entry.date && startTime === found.entry.startTime && endTime === found.entry.endTime && toEmail === found.entry.userEmail.toLowerCase()) {
        const error = "Es wurde nichts geändert: Datum, Zeit und Person sind gleich.";
        return { ok: false, data: { error }, summary: error };
      }
      const { moveEntry } = await import("../planning");
      const changed: ScheduleEntry = { ...found.entry, date, startTime, endTime, assignedBy: ctx.user.email.toLowerCase(), ...(ctx.client ? { via: ctx.client.key } : {}) };
      let entry = changed;
      if (toEmail !== found.entry.userEmail.toLowerCase()) entry = await moveEntry(changed, toEmail, found.person.name);
      else await putJson(schedulePath(toEmail, changed.id), changed);
      const warnings = conflictWarnings({
        absences: await listAbsences(ctx.company.id),
        availability: await getAvailability(ctx.company.id, toEmail),
        email: toEmail,
        name: target.name,
        date,
        startTime,
        endTime,
      });
      const was = `${dayDe(found.entry.date)} ${found.entry.startTime} Uhr`;
      const neu = `${dayDe(date)} ${startTime} Uhr`;
      for (const who of new Set([found.entry.userEmail.toLowerCase(), toEmail])) {
        if (who === ctx.user.email.toLowerCase()) continue;
        await notifyUser({
          userEmail: who,
          companyId: ctx.company.id,
          kind: "assignment",
          ...(who === toEmail ? { ref: { type: "shift" as const, id: entry.id, email: toEmail } } : {}),
          title: who === toEmail ? "Einsatz für dich geändert" : "Einsatz abgegeben",
          body: who === toEmail ? `„${entry.title}": ${neu}${toEmail !== found.entry.userEmail.toLowerCase() ? ` (vorher ${found.person.name}, ${was})` : ` (vorher ${was})`}` : `„${entry.title}" am ${was} übernimmt ${target.name}.`,
        }).catch(() => undefined);
      }
      return {
        ok: true,
        data: { entry, benachrichtigt: toEmail !== ctx.user.email.toLowerCase(), vorher: { date: found.entry.date, startTime: found.entry.startTime, endTime: found.entry.endTime, person: found.person.name }, warnings },
        summary: `Einsatz verschoben: „${entry.title}" · ${found.person.name}, ${was} → ${target.name}, ${neu}${warnings.length ? ` (Warnung: ${warnings.join(" ")})` : ""}${ctx.viaLabel}`,
        targetEmail: toEmail,
      };
    },
  },
  {
    name: "schifta_replacement_find",
    description: "Für einen Einsatz die passenden Vertretungen aus dem Team finden (nur Admin): wer an dem Tag frei ist, die Ruhezeit einhält, nicht abwesend ist und keine belegte Zeit hat. Es wird nichts geändert. Umbesetzen geht danach mit schifta_schedule_move.",
    inputSchema: {
      type: "object",
      required: ["entryId"],
      properties: { entryId: { type: "string", description: "ID des Einsatzes aus schifta_schedule_list" } },
    },
    async run(ctx, args) {
      if (!ctx.isAdmin) {
        const error = "Vertretungen suchen darf nur ein Admin.";
        return { ok: false, data: { error }, summary: error };
      }
      const found = await findEntry(ctx, args.entryId);
      if (!found) {
        const error = "Der Einsatz wurde nicht gefunden.";
        return { ok: false, data: { error }, summary: error };
      }
      const { loadPeople, planningSettings, scoreCandidates } = await import("../assignment");
      const people = (await loadPeople(ctx.company)).filter((p) => p.user.email.toLowerCase() !== found.entry.userEmail.toLowerCase());
      const slot = { date: found.entry.date, startTime: found.entry.startTime, endTime: found.entry.endTime, siteName: found.entry.label || found.entry.title };
      const ranked = scoreCandidates(slot as Parameters<typeof scoreCandidates>[0], people, planningSettings(ctx.company), new Map(), { allowUnknown: true, lastResort: ctx.company.ownerEmail, knows: true, limit: 5 });
      const kandidaten = ranked.slice(0, 5).map((c) => ({ name: c.name, email: c.email, gruende: c.reasons }));
      return {
        ok: true,
        data: { einsatz: { id: found.entry.id, person: found.person.name, date: found.entry.date, startTime: found.entry.startTime, endTime: found.entry.endTime, title: found.entry.title }, kandidaten, hinweis: kandidaten.length ? "Reihenfolge = Eignung. Es wurde nichts geändert." : "Niemand im Team ist an dem Termin frei." },
        summary: `Vertretung gesucht für „${found.entry.title}" am ${found.entry.date}: ${kandidaten.length} passende Person(en)`,
      };
    },
  },
  {
    name: "schifta_missing_list",
    description:
      "Wer ist nicht zur Schicht gekommen oder hat abgesagt? Mit Stand: fehlt (nicht da, keine Absage), wartet, kommt später, angesagt. Admins sehen das Team, Arbeitskräfte sich selbst. Gründe stehen nie dabei. Ideal, wenn jemand fragt, was gerade brennt.",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "Ab diesem Tag, YYYY-MM-DD (Standard: gestern)" },
        to: { type: "string", description: "Bis zu diesem Tag (Standard: in 7 Tagen)" },
        openOnly: { type: "boolean", description: "Nur, was noch entschieden werden muss (Standard: ja)" },
      },
    },
    async run(ctx, args) {
      const { ausfallList } = await import("../ausfall-do");
      const { addDays } = await import("../assignment");
      const today = berlinDate(new Date().toISOString());
      const day = (v: unknown, or: string) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : or);
      const from = day(args.from, addDays(today, -1)), to = day(args.to, addDays(today, 7));
      if (to < from || addDays(from, 62) < to) return failed({ error: "Bitte einen Zeitraum von höchstens 62 Tagen wählen." });
      const all = await ausfallList(ctx.user, ctx.company, ctx.isAdmin, from, to);
      const list = args.openOnly === false ? all : all.filter((i) => i.open);
      return {
        ok: true,
        // Der Grund (krank, Notiz) bleibt in Stundello: er geht an kein Sprachmodell.
        data: { missing: list.slice(0, 40).map((i) => ({ entryId: i.id, name: i.name, email: i.email, date: i.date, startTime: i.startTime, endTime: i.endTime, site: i.site, stand: i.state, offen: i.open, entscheidung: i.decision, kommtUm: i.comesAt, ersatz: i.toName })) },
        summary: list.length ? `${list.length} ${list.length === 1 ? "Ausfall" : "Ausfälle"} gelesen` : "Niemand fehlt",
      };
    },
  },
  {
    name: "schifta_missing_decide",
    description:
      "Entscheiden, was mit einer nicht angetretenen Schicht passiert (nur Admin): ersatz (jemand springt ein, vorher schifta_replacement_find), kommt (kommt später, mit Uhrzeit), entschuldigt oder unentschuldigt. Die Person bekommt sofort Bescheid, es steht im Schichtprotokoll. entryId, forEmail und date kommen aus schifta_missing_list.",
    inputSchema: {
      type: "object",
      required: ["entryId", "forEmail", "date", "decision"],
      properties: {
        entryId: { type: "string" },
        forEmail: { type: "string", description: "Wer fehlt" },
        date: { type: "string", description: "Tag der Schicht, YYYY-MM-DD" },
        decision: { type: "string", enum: ["ersatz", "kommt", "entschuldigt", "unentschuldigt"] },
        toEmail: { type: "string", description: "Bei ersatz: wer einspringt" },
        comesAt: { type: "string", description: "Bei kommt: ab wann, HH:MM" },
      },
    },
    async run(ctx, args) {
      if (!ctx.isAdmin) return failed({ error: "Das entscheidet die Leitung." });
      const { ausfallDecide } = await import("../ausfall-do");
      const people = await team(ctx), mail = (v: unknown) => { const p = typeof v === "string" && v ? matchPerson(people, v) : null; return p && !("error" in p) ? p.email : v; };
      const r = await ausfallDecide(ctx.user, ctx.company, true, { id: args.entryId, email: mail(args.forEmail), decision: args.decision, to: mail(args.toEmail), comesAt: args.comesAt });
      if (!r.body.ok || !r.body.record) return failed(r.body);
      const k = r.body.record;
      const words = k.decision === "ersatz" ? `${k.toName} springt für ${k.name} ein` : k.decision === "kommt" ? `${k.name} kommt um ${k.comesAt} Uhr` : `${k.name}: ${k.decision}`;
      return { ok: true, data: { entryId: k.id, forEmail: k.email, decision: k.decision, ersatz: k.toName, kommtUm: k.comesAt }, summary: `${words}, ${k.site}, ${k.date}` };
    },
  },
  {
    name: "schifta_absence_decide",
    description: "Einen Urlaubsantrag genehmigen oder ablehnen (nur Admin). absenceId, forEmail, from und to kommen aus schifta_absences_list, Stand muss beantragt sein. Die Person bekommt sofort Bescheid.",
    inputSchema: {
      type: "object",
      required: ["absenceId", "forEmail", "decision"],
      properties: {
        absenceId: { type: "string" },
        forEmail: { type: "string", description: "Wer den Antrag gestellt hat" },
        from: { type: "string", description: "YYYY-MM-DD" },
        to: { type: "string", description: "YYYY-MM-DD" },
        decision: { type: "string", enum: ["genehmigt", "abgelehnt"] },
      },
    },
    async run(ctx, args) {
      if (!ctx.isAdmin) return failed({ error: "Anträge entscheidet die Leitung." });
      const decision = args.decision === "genehmigt" || args.decision === "abgelehnt" ? args.decision : null;
      const absence = (await listAbsences(ctx.company.id)).find((a) => a.id === String(args.absenceId || ""));
      if (!decision || !absence || absence.userEmail.toLowerCase() !== String(args.forEmail || "").trim().toLowerCase()) return failed({ error: "Diesen Antrag gibt es nicht." });
      // Krankmeldungen brauchen Nachweis und Ersatz: das entscheidet die Leitung nur in der App.
      if (absence.kind === "krank") return failed({ error: "Diese Abwesenheit entscheidest du bitte in der App unter Freigaben." });
      if (absence.status !== "beantragt") return failed({ error: "Dieser Antrag ist schon entschieden." });
      const { decideAbsence } = await import("../absence-decide");
      await decideAbsence(ctx.company, ctx.user, absence, decision);
      return { ok: true, data: { absenceId: absence.id, forEmail: absence.userEmail, status: decision }, summary: `Abwesenheit von ${absence.userName} (${absence.from} bis ${absence.to}) ${decision}` };
    },
  },
  {
    name: "schifta_corrections_list",
    description: "Offene Nachträge lesen: vergessene Arbeitszeiten, die auf eine Entscheidung warten. Admins sehen alle, Arbeitskräfte ihre eigenen.",
    inputSchema: { type: "object", properties: {} },
    async run(ctx) {
      const { listCorrections } = await import("../corrections");
      const mine = ctx.user.email.toLowerCase();
      const list = (await listCorrections(ctx.company.id)).filter((c) => c.status === "ausstehend" && (ctx.isAdmin || c.userEmail.toLowerCase() === mine));
      return {
        ok: true,
        data: { corrections: list.slice(0, 40).map((c) => ({ id: c.id, name: c.userName, email: c.userEmail, date: c.date, startTime: c.startTime, endTime: c.endTime, breakMinutes: c.breakMinutes, site: c.label })) },
        summary: `${list.length} ${list.length === 1 ? "offener Nachtrag" : "offene Nachträge"} gelesen`,
      };
    },
  },
  {
    name: "schifta_correction_decide",
    description: "Einen Nachtrag freigeben oder ablehnen (nur Admin). correctionId, forEmail und date kommen aus schifta_corrections_list. Beim Ablehnen gehört ein kurzer Hinweis dazu. Die Person bekommt sofort Bescheid.",
    inputSchema: {
      type: "object",
      required: ["correctionId", "forEmail", "date", "decision"],
      properties: {
        correctionId: { type: "string" },
        forEmail: { type: "string", description: "Wer den Nachtrag gestellt hat" },
        date: { type: "string", description: "Tag der Arbeit, YYYY-MM-DD" },
        decision: { type: "string", enum: ["freigegeben", "abgelehnt"] },
        note: { type: "string", description: "Beim Ablehnen: warum, ein Satz" },
      },
    },
    async run(ctx, args) {
      if (!ctx.isAdmin) return failed({ error: "Nachträge entscheidet die Leitung." });
      const decision = args.decision === "freigegeben" || args.decision === "abgelehnt" ? args.decision : null;
      const note = typeof args.note === "string" && args.note.trim() ? args.note.trim().slice(0, 300) : undefined;
      if (!decision) return failed({ error: "Entscheidung fehlt." });
      if (decision === "abgelehnt" && !note) return failed({ error: "Bei Ablehnung bitte einen kurzen Hinweis angeben." });
      const { decideCorrection, tellCorrection } = await import("../correction-decide");
      const { getJson } = await import("../store");
      const { correctionPath } = await import("../corrections");
      const had = await getJson<{ userEmail?: string }>(correctionPath(ctx.company.id, String(args.correctionId || "")));
      if (!had || had.userEmail?.toLowerCase() !== String(args.forEmail || "").trim().toLowerCase()) return failed({ error: "Diesen Nachtrag gibt es nicht." });
      const r = await decideCorrection({ companyId: ctx.company.id, id: String(args.correctionId), decision, note, actor: { email: ctx.user.email, name: ctx.user.name } });
      if (!r.ok) return failed({ error: r.error });
      await tellCorrection(ctx.company, ctx.user, r.correction, decision, note);
      return { ok: true, data: { correctionId: r.correction.id, status: decision, shiftId: r.shiftId }, summary: `Nachtrag von ${r.correction.userName} (${r.correction.date}, ${r.correction.startTime}–${r.correction.endTime} Uhr) ${decision}` };
    },
  },
  {
    name: "schifta_times_list",
    description: "Stundenzettel-Summen eines Monats je Person: geplante/geararbeitete Minuten, Abwesenheiten. Nur Admins sehen alle; Arbeitskräfte nur ihre eigene Zeile.",
    inputSchema: {
      type: "object",
      properties: {
        month: { type: "string", description: "Monat YYYY-MM (Standard: aktueller Monat)" },
        ...personProp,
      },
    },
    async run(ctx, args) {
      const month =
        validMonth(typeof args.month === "string" ? args.month : null) ||
        berlinDate(new Date().toISOString()).slice(0, 7);
      if (!ctx.owner) {
        const error = "Firmen-Inhaber nicht gefunden.";
        return { ok: false, data: { error }, summary: error };
      }
      const stats = await teamMonthStats(ctx.company, ctx.owner, month);
      let rows = stats.rows as unknown as Record<string, unknown>[];
      if (!ctx.isAdmin) {
        rows = rows.filter((r) => r.email === ctx.user.email.toLowerCase());
      } else if (typeof args.forEmail === "string" && args.forEmail.trim()) {
        rows = rows.filter((r) => r.email === (args.forEmail as string).trim().toLowerCase());
      }
      // Krankentage sind Gesundheitsdaten: nach außen gibt es nur „abwesend" (krank und sonstiges zusammen, 31.12.2026).
      rows = rows.map(({ sickDays, otherDays, ...r }) => ({ ...r, absentDays: Number(sickDays || 0) + Number(otherDays || 0) }));
      return {
        ok: true,
        data: { month, rows },
        summary: `Stundenzettel ${month} gelesen (${rows.length} ${rows.length === 1 ? "Person" : "Personen"})`,
      };
    },
  },
  {
    name: "schifta_updates",
    description:
      "Was seit einem Zeitpunkt passiert ist: wer den Dienst begonnen oder beendet hat, Anträge, Zusagen, neue Mitglieder, Nachrichten. Ideal, um zu Beginn eines Gesprächs kurz zu sagen, was neu ist (z. B. „Kerstin hat um 8:03 in der Praxis Dr. Sommer angefangen\"). Jede Person sieht nur ihre eigenen Meldungen.",
    inputSchema: {
      type: "object",
      properties: {
        since: { type: "string", description: "ISO-Zeitpunkt; Standard: die letzten 24 Stunden" },
        unreadOnly: { type: "boolean", description: "Nur Ungelesenes (Standard: nein)" },
      },
    },
    async run(ctx, args) {
      const asked = typeof args.since === "string" ? Date.parse(args.since) : NaN;
      const since = new Date(Number.isFinite(asked) ? asked : Date.now() - 86_400_000).toISOString();
      const list = (await listNotifications(ctx.user.email, { box: "inbox", limit: 200 }))
        .filter((n) => n.createdAt >= since && (!n.companyId || n.companyId === ctx.company.id) && !PRIVATE_NEWS.test(n.kind) && (args.unreadOnly !== true || !n.readAt))
        .slice(0, 50);
      return {
        ok: true,
        data: { since, updates: list.map((n) => ({ at: n.createdAt, kind: n.kind, title: n.title, text: n.body, unread: !n.readAt })) },
        summary: `${list.length} ${list.length === 1 ? "Neuigkeit" : "Neuigkeiten"} gelesen`,
      };
    },
  },
  {
    name: "schifta_report_create",
    description: "Kunden-Bericht (PDF) für einen Monat erzeugen — optional nur für ein Objekt (label). Der Bericht wird als Dokument der Firma abgelegt und trägt eine Prüf-ID aus der Protokoll-Kette.",
    inputSchema: {
      type: "object",
      properties: {
        month: { type: "string", description: "Monat YYYY-MM (Standard: aktueller Monat)" },
        label: { type: "string", description: "Objekt-Name (Schicht-Label), leer = alle Objekte" },
      },
    },
    async run(ctx, args) {
      if (!ctx.isAdmin) {
        const error = "Kunden-Berichte erstellt nur ein Admin.";
        return { ok: false, data: { error }, summary: error };
      }
      const month =
        validMonth(typeof args.month === "string" ? args.month : null) ||
        berlinDate(new Date().toISOString()).slice(0, 7);
      const label = cleanText(args.label, 80);
      const people = await team(ctx);
      const shifts: Shift[] = [];
      for (const person of people) {
        const own = await shiftsAt(ctx.company.id, person.email);
        for (const s of own) {
          if (s.status !== "done") continue;
          if (berlinDate(s.startAt).slice(0, 7) !== month) continue;
          if (label && (s.label || "") !== label) continue;
          shifts.push(s);
        }
      }
      shifts.sort((a, b) => a.startAt.localeCompare(b.startAt));
      if (!shifts.length) {
        const error = `Keine abgeschlossenen Schichten${label ? ` für „${label}"` : ""} im Monat ${month} gefunden.`;
        return { ok: false, data: { error }, summary: error };
      }
      const [y, mo] = month.split("-").map(Number);
      const fromIso = new Date(Date.UTC(y, mo - 1, 1)).toISOString();
      const toIso = new Date(Date.UTC(y, mo, 1)).toISOString();
      const pdf = await shiftsPdf(shifts, fromIso, toIso);
      const stored = await storeDocument(
        ctx.company.id,
        `data:application/pdf;base64,${pdf.toString("base64")}`,
      );
      if (!stored) {
        const error = "Der Bericht konnte nicht abgelegt werden.";
        return { ok: false, data: { error }, summary: error };
      }
      const title = `Kunden-Bericht ${label || "Alle Objekte"} · ${month}`;
      // Prüf-ID aus der Kette: Der Erzeugungs-Eintrag macht den Bericht
      // gegen das Protokoll prüfbar (Prüfsumme = ID des Eintrags).
      const entry = await recordProtocol(ctx.company.id, {
        kind: "report.create",
        actorEmail: ctx.user.email,
        actorName: `${ctx.user.name}${ctx.viaLabel}`,
        summary: `${title} · ${shifts.length} Schichten`,
        refType: "report",
        refId: undefined,
      }).catch(() => null);
      const pruefId = entry ? shortChecksum(entry.checksum) : null;
      const doc: CompanyDocument = {
        id: randomUUID(),
        companyId: ctx.company.id,
        title: pruefId ? `${title} · Prüf-ID ${pruefId}` : title,
        fileName: `kunden-bericht-${month}.pdf`,
        fileUrl: stored.fileUrl,
        contentType: stored.contentType,
        sizeBytes: stored.sizeBytes,
        siteName: label,
        visibility: "clients",
        uploadedBy: ctx.user.email.toLowerCase(),
        uploadedByName: `${ctx.user.name}${ctx.viaLabel}`,
        createdAt: new Date().toISOString(),
      };
      await putJson(documentPath(ctx.company.id, doc.id), doc);
      return {
        ok: true,
        data: { documentId: doc.id, title: doc.title, shifts: shifts.length, pruefId },
        summary: `Kunden-Bericht erzeugt: ${title} · ${shifts.length} Schichten${pruefId ? ` · Prüf-ID ${pruefId}` : ""}`,
      };
    },
  },
  // Alles, was man in der App einträgt, geht auch über die eigene KI (Stefan, 26.12.2026, 10:13). Derselbe Weg wie in der App
  // (lib/submit): dieselben Prüfungen, dieselben Hinweise. Unfälle und Krankmeldungen bleiben in der App (Gesundheitsdaten).
  {
    name: "schifta_correction_create",
    description: "Vergessene Arbeitszeit für die handelnde Person nachtragen. Geht an die Leitung; passt sie zum Plan, wird sie sofort übernommen. Frag nach, was fehlt: Tag, Beginn, Ende, bei mehr als 6 Stunden die Pause, Objekt, Grund.",
    inputSchema: {
      type: "object", required: ["date", "startTime", "endTime", "reason"],
      properties: {
        date: { type: "string", description: "Tag YYYY-MM-DD, heute oder früher" }, startTime: { type: "string", description: "Beginn HH:MM" }, endTime: { type: "string", description: "Ende HH:MM" },
        breakMinutes: { type: "number", description: "Pause in Minuten (Standard 0)" }, siteName: { type: "string", description: "Name des Objekts" }, reason: { type: "string", description: "Kurzer Grund, zum Beispiel „Starten vergessen“" },
      },
    },
    async run(ctx, args) {
      const { submitCorrection } = await import("../submit/correction");
      const out = await submitCorrection(ctx.user, ctx.company, { ...args, label: siteOf(ctx, args.siteName) ?? args.siteName });
      if (out.status >= 300) return failed(out.data);
      const auto = out.data.outcome === "freigegeben";
      return { ok: true, data: { status: auto ? "freigegeben" : "liegt bei der Leitung" }, summary: `Zeit nachgetragen: ${args.date}, ${args.startTime} bis ${args.endTime} Uhr${ctx.viaLabel}` };
    },
  },
  {
    name: "schifta_complaint_create",
    description: "Eine Beanstandung melden (etwas ist nicht sauber oder nicht in Ordnung). Die Leitung bekommt sofort einen Hinweis. Als Leitung lässt sie sich gleich jemandem zuteilen. Frag nach, was fehlt: Was ist los, welches Objekt, welcher Raum.",
    inputSchema: {
      type: "object", required: ["text"],
      properties: { text: { type: "string", description: "Was nicht in Ordnung ist" }, siteName: { type: "string", description: "Name des Objekts" }, room: { type: "string", description: "Raum oder Stelle" }, assigneeEmail: { type: "string", description: "Nur Leitung: E-Mail der Person, die nachbessert" } },
    },
    async run(ctx, args) {
      const { submitComplaint } = await import("../submit/complaint");
      const out = await submitComplaint(ctx.user, ctx.company, { ...args, siteName: siteOf(ctx, args.siteName), photos: [] });
      if (out.status >= 300) return failed(out.data);
      return { ok: true, data: { status: "gemeldet" }, summary: `Beanstandung gemeldet${siteOf(ctx, args.siteName) ? ` (${siteOf(ctx, args.siteName)})` : ""}: ${String(args.text).slice(0, 80)}` };
    },
  },
  {
    name: "schifta_material_order",
    description: "Fehlendes Material melden oder bestellen. Mitarbeitende brauchen immer ein Objekt, die Leitung kann auch für alle Objekte bestellen. Frag nach, was fehlt: Artikel, Menge, Objekt.",
    inputSchema: {
      type: "object", required: ["items"],
      properties: {
        items: { type: "array", description: "Artikel mit Menge", items: { type: "object", required: ["label"], properties: { label: { type: "string", description: "Artikel" }, qty: { type: "string", description: "Menge, zum Beispiel „3“ oder „2 Flaschen“" } } } },
        siteName: { type: "string", description: "Name des Objekts" }, urgent: { type: "boolean", description: "Eilt es?" }, note: { type: "string", description: "Notiz (optional)" },
      },
    },
    async run(ctx, args) {
      const { submitMaterial } = await import("../submit/material");
      const items = (Array.isArray(args.items) ? args.items : []).map((i) => (typeof i === "string" ? { label: i, qty: "" } : { ...(i as object), qty: String((i as { qty?: unknown }).qty ?? "") }));
      const out = await submitMaterial(ctx.user, ctx.company, { ...args, items, siteName: siteOf(ctx, args.siteName), category: "material" });
      if (out.status >= 300) return failed(out.data);
      return { ok: true, data: { status: "gemeldet" }, summary: `Material gemeldet${siteOf(ctx, args.siteName) ? ` für ${siteOf(ctx, args.siteName)}` : ""}: ${items.map((i) => String((i as { label?: string }).label || "")).join(", ").slice(0, 100)}` };
    },
  },
  {
    name: "schifta_forms_list",
    description: "Formulare der Firma mit ihren Feldern lesen (zum Beispiel Übergabeprotokoll). Vor dem Ausfüllen immer zuerst aufrufen: die Felder sind je Firma verschieden.",
    inputSchema: { type: "object", properties: {} },
    async run(ctx) {
      const { listFormTemplates } = await import("../forms");
      const forms = (await listFormTemplates(ctx.company.id)).filter((t) => t.active).map((t) => ({ id: t.id, name: t.name, description: t.description, fields: t.fields.map((f) => ({ id: f.id, label: f.label, type: f.type, options: f.options, required: Boolean(f.required) })) }));
      return { ok: true, data: { forms }, summary: `Formulare gelesen (${forms.length})` };
    },
  },
  {
    name: "schifta_form_submit",
    description: "Ein Formular der Firma ausgefüllt einreichen. Frag die Felder aus schifta_forms_list der Reihe nach ab, Pflichtfelder zuerst. Erfinde keine Werte.",
    inputSchema: {
      type: "object", required: ["templateId", "values"],
      properties: { templateId: { type: "string", description: "id aus schifta_forms_list" }, values: { type: "object", description: "Wert je Feld-id; Häkchen als true oder false" }, siteName: { type: "string", description: "Name des Objekts" } },
    },
    async run(ctx, args) {
      const { submitForm } = await import("../submit/form");
      const out = await submitForm(ctx.user, ctx.company, { templateId: args.templateId, values: args.values, site: siteOf(ctx, args.siteName) });
      if (out.status >= 300) return failed(out.data);
      return { ok: true, data: { status: "eingereicht" }, summary: `Formular eingereicht${siteOf(ctx, args.siteName) ? ` (${siteOf(ctx, args.siteName)})` : ""}${ctx.viaLabel}` };
    },
  },
  {
    name: "schifta_note_create",
    description:
      "Eine Notiz mit Bezug anlegen (Hinweis, Schaden, Übergabe, Frage oder Besonderes) — z. B. „Notiz an Praxis Sommer: Fenster im Wartezimmer hat einen Sprung“. Ein Schaden öffnet einen Punkt am Objekt und benachrichtigt den Admin; eine Übergabe sieht die nächste Schicht am Objekt. „Besonderes“ ist für alles Auffällige während der Schicht (Dreck, Kot auf dem Boden, Gefahr, Fund): es hängt automatisch an der laufenden Schicht, der Admin wird sofort benachrichtigt. Melde dort jedes Detail, das die Person nennt.",
    inputSchema: {
      type: "object",
      required: ["text"],
      properties: {
        text: { type: "string", description: "Inhalt der Notiz" },
        kind: { type: "string", enum: ["hinweis", "schaden", "uebergabe", "frage", "besonderheit"], description: "Art (Standard: hinweis; Besonderes für Auffälliges in der Schicht)" },
        topic: { type: "string", enum: ["verschmutzung", "schaden", "gefahr", "fund", "sonstiges"], description: "Nur bei Besonderes: Worum geht es" },
        siteName: { type: "string", description: "Objekt der Firma (Name), falls die Notiz dazu gehört" },
      },
    },
    async run(ctx, args) {
      const { afterNoteCreate, cleanInput, saveNewNote } = await import("../notes");
      const siteName = cleanText(args.siteName, 120);
      const { runningShiftOf } = await import("../notes");
      const run = args.kind === "besonderheit" ? await runningShiftOf(ctx.user.email) : null;
      const result = cleanInput(
        { text: args.text, kind: args.kind, topic: args.topic, ref: run ? { type: "schicht", id: run.id, label: run.label, siteName: siteName || run.label } : siteName ? { type: "objekt", siteName } : { type: "allgemein" } },
        (ctx.company.sites || []).map((s) => ({ id: s.id, name: s.name })),
      );
      if ("error" in result) return { ok: false, data: { error: result.error }, summary: result.error };
      const note = await saveNewNote(ctx.company.id, { email: ctx.user.email, name: ctx.user.name }, result.value, true);
      await afterNoteCreate(ctx.company, { email: ctx.user.email, name: ctx.user.name }, note);
      const kind = { hinweis: "Notiz", schaden: "Schaden", uebergabe: "Übergabe", frage: "Frage", besonderheit: "Besonderes" }[note.kind];
      return {
        ok: true,
        data: { noteId: note.id, kind: note.kind, site: note.ref.siteName || null },
        summary: `${kind} angelegt${note.ref.siteName ? ` an ${note.ref.siteName}` : ""}: „${note.text.slice(0, 80)}"`,
      };
    },
  },
  {
    name: "schifta_plan_propose",
    description:
      "Plan-Vorschläge für einen Zeitraum aus Bedarf und Verfügbarkeiten erstellen (nur Admin, Tarif Plus). Es wird noch nichts gebucht — der Admin bestätigt die Vorschläge in der Planung.",
    inputSchema: {
      type: "object",
      required: ["from", "to"],
      properties: {
        from: { type: "string", description: "Erster Tag YYYY-MM-DD" },
        to: { type: "string", description: "Letzter Tag YYYY-MM-DD (höchstens 31 Tage)" },
      },
    },
    async run(ctx, args) {
      return planRange(ctx, args, false);
    },
  },
  {
    name: "schifta_plan_auto",
    description:
      "Den Plan für einen Zeitraum automatisch einteilen (nur Admin, Tarif Ultra): Vorschläge entstehen aus Bedarf und Verfügbarkeiten, die jeweils beste Person wird direkt gebucht und benachrichtigt. Ohne passende Person bleibt der Platz offen.",
    inputSchema: {
      type: "object",
      required: ["from", "to"],
      properties: {
        from: { type: "string", description: "Erster Tag YYYY-MM-DD" },
        to: { type: "string", description: "Letzter Tag YYYY-MM-DD (höchstens 31 Tage)" },
      },
    },
    async run(ctx, args) {
      return planRange(ctx, args, true);
    },
  },
  ...MORE_TOOLS,
];

/** Gemeinsamer Ablauf für Plan-Vorschlag (Team) und Auto-Einteilung (Ultra). */
async function planRange(ctx: McpContext, args: Record<string, unknown>, apply: boolean): Promise<ToolResult> {
  if (!ctx.isAdmin) {
    const error = "Planen darf nur ein Admin.";
    return { ok: false, data: { error }, summary: error };
  }
  const from = cleanDate(args.from);
  const to = cleanDate(args.to);
  if (!from || !to || from > to) {
    const error = "Bitte einen gültigen Zeitraum angeben (von–bis).";
    return { ok: false, data: { error }, summary: error };
  }
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  if (days > 31) {
    const error = "Höchstens 31 Tage auf einmal.";
    return { ok: false, data: { error }, summary: error };
  }
  const { autoApplyRun, createRun } = await import("../assignment");
  const run = await createRun({ company: ctx.company, from, to, trigger: "manual", createdBy: ctx.user.email });
  const total = run.proposals.length;
  if (!apply) {
    const withCandidate = run.proposals.filter((p) => p.candidates.length > 0).length;
    return {
      ok: true,
      data: { runId: run.id, proposals: total, withCandidate },
      summary: total
        ? `${total} Plan-Vorschläge für ${from} bis ${to} erstellt (${withCandidate} mit passender Person) — zur Bestätigung in der Planung.`
        : `Für ${from} bis ${to} gibt es keinen offenen Bedarf.`,
    };
  }
  const applied = await autoApplyRun({ company: ctx.company, runId: run.id, decidedBy: ctx.user.email });
  const booked = applied?.booked ?? 0;
  const open = applied?.open ?? total;
  return {
    ok: true,
    data: { runId: run.id, booked, open },
    summary: total
      ? `Plan ${from} bis ${to}: ${booked} Einsätze eingeteilt${open ? `, ${open} offen (keine passende Person)` : ""}.`
      : `Für ${from} bis ${to} gibt es keinen offenen Bedarf.`,
  };
}

// Daten-Übernahme per KI (13.12.2026): dieselbe Prüfung wie der Assistent.
import { IMPORT_TOOL } from "../import/mcp";
MCP_TOOLS.push(IMPORT_TOOL);

/* KI-Bericht (13.12.2026): Die verbundene KI hält fest, was sie
   umgesetzt hat — erscheint sofort als Meldung im Dashboard des Admins
   und lässt sich mit reportId live fortschreiben. */
MCP_TOOLS.push({
  name: "schifta_report",
  description:
    "Bericht im Stundello-Dashboard festhalten: was du umgesetzt hast oder gerade tust. Erst mit status \"laeuft\" anlegen, dann mit derselben reportId fortschreiben und am Ende status \"abgeschlossen\" setzen. Kurz, sachlich, auf Deutsch, ohne Geheimnisse.",
  inputSchema: {
    type: "object",
    required: ["title"],
    properties: {
      title: { type: "string", description: "Ein Satz: worum es geht, z. B. „Dienstplan KW 51 angelegt“" },
      text: { type: "string", description: "Was umgesetzt wurde, Ergebnis, Besonderheiten (optional)" },
      status: { type: "string", enum: ["laeuft", "abgeschlossen", "hinweis", "fehler"], description: "Stand des Berichts" },
      items: {
        type: "array",
        description: "Einzelschritte als Checkliste (optional)",
        items: { type: "object", properties: { text: { type: "string" }, done: { type: "boolean" } }, required: ["text"] },
      },
      reportId: { type: "string", description: "ID eines früheren Berichts, um ihn fortzuschreiben (optional)" },
    },
  },
  async run(ctx, args) {
    const { recordActivity, updateReport } = await import("../ai-activity");
    const statuses = ["laeuft", "abgeschlossen", "hinweis", "fehler"] as const;
    const status = statuses.find((s) => s === args.status);
    const items = Array.isArray(args.items)
      ? (args.items as unknown[])
          .map((i) => (typeof i === "string" ? { text: i, done: false } : i && typeof i === "object" ? { text: String((i as { text?: unknown }).text || ""), done: Boolean((i as { done?: unknown }).done) } : null))
          .filter((i): i is { text: string; done: boolean } => Boolean(i && i.text))
      : undefined;
    const title = typeof args.title === "string" ? args.title : "";
    const text = typeof args.text === "string" ? args.text : undefined;
    if (typeof args.reportId === "string" && args.reportId) {
      const updated = await updateReport(ctx.company.id, args.reportId, { title, text, items, status });
      if (!updated) return { ok: false, data: { error: "Bericht nicht gefunden." }, summary: "Bericht nicht gefunden." };
      return { ok: true, data: { reportId: updated.id, status: updated.status }, summary: `Bericht fortgeschrieben: „${updated.title}"` };
    }
    if (!title.trim()) return { ok: false, data: { error: "Titel fehlt." }, summary: "Bericht ohne Titel." };
    const entry = await recordActivity({
      companyId: ctx.company.id,
      kind: "bericht",
      clientKey: ctx.client?.key || "ki",
      client: ctx.client?.name || "KI",
      tokenId: ctx.client?.tokenId,
      actorEmail: ctx.user.email,
      actorName: ctx.user.name,
      title,
      text,
      items,
      status: status || "abgeschlossen",
    });
    return { ok: true, data: { reportId: entry.id, status: entry.status }, summary: `Bericht festgehalten: „${entry.title}"` };
  },
});

export const toolByName = (name: string) => MCP_TOOLS.find((t) => t.name === name);

export { withoutHealth };

/** Mitteilungen, die nie an eine KI gehen: Unfälle, Lohn, Lohndaten, gemeldete Nachrichten. */
const PRIVATE_NEWS = /^(?:incident|wage|staff|chat\.report)(?:\.|$)/;

/** Werkzeug ausführen — wirft nie; Fehler kommen als ToolResult zurück. */
export async function runTool(
  ctx: McpContext,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const tool = toolByName(name);
  if (!tool) {
    return { ok: false, data: { error: `Unbekanntes Werkzeug: ${name}` }, summary: `Unbekanntes Werkzeug: ${name}` };
  }
  // Tarif-Grenze (13.12.2026): Werkzeuge über dem Tarif der Firma laufen nicht.
  // Berichte festhalten geht in jedem Tarif — aber nur über den Konnektor.
  if (name === "schifta_report" && !ctx.client) {
    return { ok: false, data: { error: "Nur über eine KI-Verbindung." }, summary: "Bericht nur über eine KI-Verbindung." };
  }
  if (name !== "schifta_report" && !aiPlanOf(ctx.company).tools.includes(name)) {
    const need = TARIFE[tarifForTool(name)].name;
    const error = `Das kann die KI ab dem Tarif ${need}.`;
    return { ok: false, data: { error, upgrade: tarifForTool(name) }, summary: error };
  }
  try {
    const r = await tool.run(ctx, args || {});
    // Krankheit geht nie an ein Sprachmodell, auch nicht als Wort in einem Hinweis (28.12.2026): Wer krank ist, ist hier nur „abwesend".
    return { ...r, data: withoutHealth(r.data, (ctx.company.sites || []).map((s) => s.name)) as ToolResult["data"] };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unbekannter Fehler.";
    return { ok: false, data: { error }, summary: `Fehler bei ${name}: ${error}` };
  }
}

/** Für die Protokoll-Kette: Firma eines Tokens/Session-Kontexts. */
export async function companyOfContext(ctx: McpContext): Promise<Company> {
  return ctx.company;
}

export { getJson };
