import { createAnnouncement, isPlanned } from "./announcements";
import { recordAudit } from "./audit";
import { roomList, type Person } from "./chat-people";
import type { Announcement, Company, StoredUser } from "./types";

/**
 * Eine Ansage prüfen und rausschicken. Ein Weg für alle: das Blatt in den Apps (POST /api/chat/ansagen), Nello und die
 * verbundenen KIs (Werkzeug `schifta_announcement_create`). Wer das darf, prüft der Aufrufer.
 */
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const words = (v: unknown, n: number, max: number) => (Array.isArray(v) ? [...new Set(v.map((x) => text(x, max)).filter(Boolean))].slice(0, n) : []);
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());

/** Tag und Uhrzeit in Deutschland als Zeitpunkt, auch über die Zeitumstellung. */
export function berlinTime(day: string, time: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return undefined;
  const guess = new Date(`${day}T${time}:00Z`);
  if (Number.isNaN(guess.getTime())) return undefined;
  const seen = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "medium" }).format(guess).replace(" ", "T");
  return new Date(guess.getTime() - (new Date(`${seen}Z`).getTime() - guess.getTime())).toISOString();
}

export async function publishAnnouncement(ctx: { me: StoredUser; company: Company; people: Person[] }, b: Record<string, unknown>, via = ""): Promise<{ a: Announcement; to: string[] } | { error: string }> {
  const { me, company, people } = ctx, mine = me.email.toLowerCase();
  const body = text(b.body, 2000), title = text(b.title, 80);
  if (!body) return { error: "Schreib, worum es geht." };
  const team = people.filter((p) => p.email !== mine);
  const sites = words(b.sites, 40, 120), who = words(b.people, 200, 200).map((e) => e.toLowerCase());
  let to = team.map((p) => p.email);
  if (sites.length) {
    const rooms = await roomList({ people, me, company });
    const at = new Set(rooms.filter((r) => r.site && sites.includes(r.site)).flatMap((r) => (r.members || []).map((m) => m.email)));
    to = to.filter((e) => at.has(e));
  } else if (who.length) to = to.filter((e) => who.includes(e));
  if (!to.length) return { error: team.length ? "Dort ist gerade niemand eingeteilt." : "Es ist noch niemand in deinem Team." };
  const options = words(b.options, 4, 40);
  if (options.length === 1) return { error: "Eine Frage braucht mindestens zwei Antworten." };
  const when = typeof b.publishAt === "string" ? new Date(b.publishAt) : null;
  if (when && (Number.isNaN(when.getTime()) || when.getTime() > Date.now() + 60 * 86_400_000)) return { error: "Der Zeitpunkt liegt zu weit weg, höchstens 60 Tage." };
  const until = /^\d{4}-\d{2}-\d{2}$/.test(String(b.until || "")) ? String(b.until) : undefined;
  if (until && until < today()) return { error: "„Gültig bis“ liegt schon in der Vergangenheit." };
  const a = await createAnnouncement({ companyId: company.id, fromEmail: mine, fromName: me.name, body, title, important: b.important === true, sites, people: sites.length ? [] : who, publishAt: when?.toISOString(), until, options, to });
  await recordAudit({ actorEmail: mine, actorName: me.name, targetEmail: mine, action: "chat.announcement", summary: `Ansage ${isPlanned(a) ? "geplant" : "gesendet"} an ${to.length} ${to.length === 1 ? "Person" : "Personen"}${title ? `: ${title}` : ""}.${via}` });
  return { a, to };
}
