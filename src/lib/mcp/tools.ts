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
import { aiPlanOf, tarifForTool } from "../ai/plan";
import { tarifFuer } from "../tarif";
import { TARIFE } from "../tarif";
import { findUser } from "../auth";
import { viewAs } from "../employers";
import { entriesAt, shiftsAt } from "../workdata";
import { chatPath, convoKey } from "../chat";
import { companyById, companyMembers } from "../company";
import type { ApiToken } from "../connectors";
import { documentPath, storeDocument } from "../documents";
import { listNotifications, notifyUser } from "../notify";
import { conflictWarnings, getAvailability, listAbsences, listEntries, schedulePath } from "../planning";
import { recordProtocol, shortChecksum } from "../protocol";
import { createAbsence } from "../shift-request";
import { shiftsPdf } from "../pdf";
import { getJson, listJson, putJson } from "../store";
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
  if (!account) return null;
  const company = await companyById(token.companyId);
  if (!company) return null;
  const isAdmin = company.ownerEmail === account.email.toLowerCase();
  // Das Token gilt für SEINE Firma, egal welcher Arbeitgeber in der App gewählt ist.
  const user = isAdmin ? account : viewAs(account, company.id);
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
  const isAdmin = user.role === "lead" && company.ownerEmail === user.email.toLowerCase();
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
  const wanted =
    typeof forEmail === "string" && forEmail.trim()
      ? forEmail.trim().toLowerCase()
      : ctx.user.email.toLowerCase();
  if (wanted !== ctx.user.email.toLowerCase() && !ctx.isAdmin) {
    return { error: "Für andere Personen darf nur ein Admin arbeiten." };
  }
  const person = people.find((p) => p.email === wanted);
  if (!person) return { error: "Die Person gehört nicht zu dieser Firma." };
  return { person };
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
    description: "E-Mail der Person (leer = die handelnde Person selbst; andere nur als Admin).",
  },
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
        createdAt: new Date().toISOString(),
      };
      await putJson(schedulePath(target.person.email, entry.id), entry);
      const warnings = conflictWarnings({
        absences: await listAbsences(ctx.company.id),
        availability: await getAvailability(target.person.email),
        email: target.person.email,
        name: target.person.name,
        date,
        startTime,
        endTime: entry.endTime,
      });
      return {
        ok: true,
        data: { entry, warnings },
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
      const slim = tasks.slice(0, 100).map((t) => ({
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
        createdAt: new Date().toISOString(),
      };
      await putJson(taskPath(task.id), task);
      return {
        ok: true,
        data: { task: { id: task.id, title: task.title, forEmail: task.forEmail, date: task.date, areas: areas.map((a) => a.label) } },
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
        toEmail: { type: "string", description: "E-Mail der Person aus dem Team" },
        body: { type: "string", description: "Nachrichtentext" },
      },
    },
    async run(ctx, args) {
      const people = await team(ctx);
      const to = typeof args.toEmail === "string" ? args.toEmail.trim().toLowerCase() : "";
      const person = people.find((p) => p.email === to);
      if (!person || to === ctx.user.email.toLowerCase()) {
        const error = "Person nicht im Team gefunden.";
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
    description: "Wer arbeitet gerade? Laufende und pausierte Schichten mit Objekt und Beginn. Admins sehen das ganze Team, Arbeitskräfte nur sich selbst. Zeiten werden nur gelesen: Stempeln geht bewusst nur in der App, am Objekt.",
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
    description: "Abwesenheiten lesen (Urlaub, krank, Sonstiges) mit Zeitraum und Stand (beantragt, genehmigt, abgelehnt). Admins sehen alle, Arbeitskräfte ihre eigenen.",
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
        .map((a) => ({ id: a.id, name: a.userName, email: a.userEmail, kind: a.kind, from: a.from, to: a.to, status: a.status }));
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
        .filter((n) => n.createdAt >= since && (!n.companyId || n.companyId === ctx.company.id) && (args.unreadOnly !== true || !n.readAt))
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
  if (name !== "schifta_report" && !aiPlanOf({ tarif: tarifFuer(ctx.user, ctx.company) }).tools.includes(name)) {
    const need = TARIFE[tarifForTool(name)].name;
    const error = `Das kann die KI ab dem Tarif ${need}.`;
    return { ok: false, data: { error, upgrade: tarifForTool(name) }, summary: error };
  }
  try {
    return await tool.run(ctx, args || {});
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
