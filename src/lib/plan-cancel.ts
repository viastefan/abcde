/**
 * Einsätze absagen, einfacher (Stefan, 02.01.2027: „Einsätze absagen mit Nello, Kommunikation vereinfachen, falls wegen Unwetter, Schnee
 * etc. verhindert"). Ein Satz wie „Sag den Einsatz morgen bei Injoy ab" findet alle Einsätze, die gemeint sind. Die Leitung wählt einen
 * Grund und gibt frei, erst dann wird gestrichen, und jede betroffene Person bekommt sofort eine Nachricht mit dem Grund.
 *
 * Feste Regeln, kein Sprachmodell. Krankheit ist hier nie ein Grund: Dafür gibt es die Krankmeldung, und die geht an kein Werkzeug.
 */
import { addDays } from "./assignment";
import { healthTalk } from "./ai/health";
import { recordAudit } from "./audit";
import { deleteJson, getJson } from "./store";
import { notifyUser } from "./notify";
import { schedulePath } from "./planning";
import { dayDe } from "./shift-request";
import { weekdayOf, type Company, type ScheduleEntry } from "./types";
import { belongsTo, entriesAt } from "./workdata";
import { sitesIn, type PersonRef, type SiteRef } from "./ai/week-plan";

export const CANCEL_REASONS = [
  { id: "unwetter", label: "Unwetter oder Schnee", say: "Unwetter oder Schnee" },
  { id: "kunde", label: "Kunde hat abgesagt", say: "Der Kunde hat abgesagt" },
  { id: "geschlossen", label: "Objekt geschlossen", say: "Das Objekt ist geschlossen" },
  { id: "planung", label: "Plan geändert", say: "Der Plan hat sich geändert" },
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number]["id"];
export const isCancelReason = (v: unknown): v is CancelReason => CANCEL_REASONS.some((r) => r.id === v);

export type CancelOrder = { date?: string; from?: string; to?: string; siteId?: string; email?: string; reason?: CancelReason };
export type CancelItem = { entryId: string; email: string; name: string; site: string; date: string; day: string; time: string };

const WD = ["montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag", "sonntag"];
export const CANCEL_VERB = /(?<!\p{L})(?:sag\p{L}*\s.*\sab|absag\p{L}*|streich\p{L}*|stornier\p{L}*|fällt\s.*\saus|fallen\s.*\saus|ausfallen|cancel\p{L}*|odwołaj\p{L}*|anuluj\p{L}*|отмени\p{L}*|[أإا]لغ\p{M}*\p{L}*|anulo\p{L}*)(?!\p{L})/iu;
const VERB = CANCEL_VERB;
const THING = /(?<!\p{L})(?:einsatz|einsätze|schicht|schichten|termin|termine|alles|alle|shift|shifts|visit)(?!\p{L})/iu;

/**
 * Meint der Satz eine Absage mit Tag, Objekt oder Person? Ohne jede Angabe („sag den nächsten Termin ab") bleibt es beim alten Weg
 * (`schifta_schedule_cancel`), der genau den nächsten Einsatz nimmt.
 */
export function readCancelOrder(text: string, ctx: { today: string; people: PersonRef[]; sites: SiteRef[] }): CancelOrder | null {
  const t = ` ${text.toLowerCase()} `;
  if (!VERB.test(t) || /\?\s*$/.test(t.trim())) return null;
  const order: CancelOrder = {};
  const site = sitesIn(t, ctx.sites);
  if (site.length === 1) order.siteId = site[0].id;
  const monday = addDays(ctx.today, -weekdayOf(ctx.today));
  if (/übermorgen/.test(t)) order.date = addDays(ctx.today, 2);
  else if (/(?<!\p{L})(?:morgen|tomorrow\p{L}*|jutro|jutrzejsz\p{L}*|завтра\p{L}*|(?:ال)?غد\p{L}*|nesër\p{L}*|nesërm\p{L}*)(?!\p{L})/u.test(t) || /tomorrow’s|tomorrow's/.test(t)) order.date = addDays(ctx.today, 1);
  else if (/(?<!\p{L})(?:heute|today|dzisiaj|dziś|dzisiejsz\p{L}*|сегодня\p{L}*|اليوم|sot|sotm\p{L}*)(?!\p{L})/u.test(t)) order.date = ctx.today;
  else {
    const dm = /(?<!\d)(\d{1,2})\.(\d{1,2})\.(\d{4})?/.exec(t);
    const wd = WD.findIndex((w) => new RegExp(`(?<!\\p{L})${w}s?(?!\\p{L})`, "u").test(t));
    if (dm) {
      const y = dm[3] ? Number(dm[3]) : Number(ctx.today.slice(0, 4));
      let d = `${y}-${String(dm[2]).padStart(2, "0")}-${String(dm[1]).padStart(2, "0")}`;
      if (!dm[3] && d < ctx.today) d = `${y + 1}${d.slice(4)}`;
      if (/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d)) order.date = d;
    } else if (wd >= 0) {
      const diff = (wd - weekdayOf(ctx.today) + 7) % 7;
      order.date = addDays(ctx.today, /nächste[nr]?\s+woche/.test(t) ? wd + 7 - weekdayOf(ctx.today) : diff);
    } else if (/(?:diese|ganze)[rn]?\s+woche/.test(t)) { order.from = ctx.today; order.to = addDays(monday, 6); }
    else if (/nächste[nr]?\s+woche/.test(t)) { order.from = addDays(monday, 7); order.to = addDays(monday, 13); }
  }
  const who = ctx.people.filter((p) => { const f = p.name.trim().split(/\s+/)[0].toLowerCase(); return f.length >= 2 && new RegExp(`(?<!\\p{L})${f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?!\\p{L})`, "u").test(t); });
  if (who.length === 1) order.email = who[0].email.toLowerCase();
  if (/unwetter|schnee|sturm|glatteis|glätte|eisregen|gewitter|hochwasser|wetter|storm|snow/.test(t)) order.reason = "unwetter";
  else if (/kunde\p{L}*\s.*\sabgesagt|auftraggeber\p{L}*\s.*\sabgesagt|kunde will nicht|vom kunden/u.test(t)) order.reason = "kunde";
  else if (/geschlossen|betriebsferien|zu hat|hat zu(?!\p{L})/u.test(t)) order.reason = "geschlossen";
  // Ohne Tag, Objekt und Person ist „der nächste" gemeint: das kann der alte Weg.
  if (!order.date && !order.from && !order.siteId && !order.email) return order.reason && THING.test(t) ? { ...order, date: ctx.today } : null;
  return order;
}

/** Alle kommenden Einsätze, die zum Auftrag passen. Ohne Tag: nur der nächste Tag, an dem etwas passt. */
export async function findCancel(company: Company, people: PersonRef[], order: CancelOrder, now: { date: string; time: string }): Promise<CancelItem[]> {
  const site = order.siteId ? (company.sites || []).find((s) => s.id === order.siteId)?.name.trim().toLowerCase() : undefined;
  const who = order.email ? people.filter((p) => p.email.toLowerCase() === order.email) : people;
  const all = (await Promise.all(who.map(async (p) => (await entriesAt(company.id, p.email)).map((e) => ({ e, p }))))).flat()
    .filter(({ e }) => e.date > now.date || (e.date === now.date && (e.endTime && e.endTime > e.startTime ? e.endTime : e.startTime) > now.time))
    .filter(({ e }) => !site || (e.label || e.title || "").trim().toLowerCase() === site)
    .sort((a, b) => `${a.e.date}${a.e.startTime}`.localeCompare(`${b.e.date}${b.e.startTime}`));
  let hits = order.date ? all.filter(({ e }) => e.date === order.date) : order.from && order.to ? all.filter(({ e }) => e.date >= order.from! && e.date <= order.to!) : all;
  if (!order.date && !order.from && hits.length) hits = hits.filter(({ e }) => e.date === hits[0].e.date);
  return hits.slice(0, 40).map(({ e, p }) => ({ entryId: e.id, email: p.email.toLowerCase(), name: p.name, site: e.label || e.title, date: e.date, day: dayDe(e.date), time: [e.startTime, e.endTime].filter(Boolean).join("–") }));
}

/**
 * Streichen und Bescheid geben. Wer absagt, muss die Firma führen: das prüft der Aufrufer (Route oder Werkzeug). Jeder Einsatz wird einzeln
 * geprüft, ob er zur Firma gehört; was nicht mehr da ist, wird ehrlich gemeldet.
 */
export async function cancelEntries(opts: { company: Company; by: { email: string; name: string }; items: { entryId: string; email: string }[]; reason?: CancelReason; note?: string }): Promise<{ cancelled: CancelItem[]; told: string[]; failed: string[] }> {
  const { company, by } = opts;
  const places = (company.sites || []).map((s) => s.name);
  const reason = CANCEL_REASONS.find((r) => r.id === opts.reason);
  // Ein eigener Satz darf dazu, aber nie etwas über Krankheit.
  const note = opts.note && !healthTalk(opts.note, places) ? opts.note.trim().slice(0, 200) : "";
  const why = [reason?.say, note].filter(Boolean).join(". ");
  const cancelled: CancelItem[] = [], told = new Set<string>(), failed: string[] = [];
  const me = by.email.toLowerCase();
  for (const item of opts.items.slice(0, 40)) {
    const email = String(item.email || "").toLowerCase(), path = schedulePath(email, String(item.entryId || ""));
    const e = email && item.entryId ? await getJson<ScheduleEntry>(path) : null;
    if (!e || !(await belongsTo(company.id, email, e))) { failed.push("Ein Einsatz war schon nicht mehr im Plan."); continue; }
    await deleteJson(path);
    const span = `${e.startTime}${e.endTime ? `–${e.endTime}` : ""} Uhr`, place = e.label || e.title;
    await recordAudit({ actorEmail: by.email, actorName: by.name, targetEmail: email, action: "schedule.delete", summary: `Einsatz abgesagt: „${e.title}" am ${e.date} · ${span}${why ? ` · ${why}` : ""}` }).catch(() => undefined);
    cancelled.push({ entryId: e.id, email, name: "", site: place, date: e.date, day: dayDe(e.date), time: [e.startTime, e.endTime].filter(Boolean).join("–") });
    if (email === me) continue;
    await notifyUser({
      userEmail: email,
      companyId: company.id,
      kind: "assignment",
      from: me,
      plan: { date: e.date, startTime: e.startTime, endTime: e.endTime, place, title: e.title, change: "gestrichen" },
      title: "Einsatz abgesagt",
      body: `${place} am ${dayDe(e.date)}, ${span}, fällt aus.${why ? ` Grund: ${why}.` : ""} Abgesagt von ${by.name}.`,
    }).then(() => told.add(email)).catch(() => undefined);
  }
  return { cancelled, told: [...told], failed: [...new Set(failed)] };
}

export type CancelShow = { kind: "cancel"; cancel: { items: CancelItem[]; reasons: { id: string; label: string }[]; pick?: CancelReason; weather?: string } };
