/**
 * Was Nello im Gespräch auf „Plane diese Woche …" und „Sag den Einsatz morgen bei Injoy ab" antwortet (lib/ai/week-plan, lib/plan-cancel).
 * Hier entscheidet sich nur die Form: Apps, die die Karte kennen (`plans: 1`), bekommen sie; alle anderen denselben Inhalt als Text mit
 * der gewohnten Rückfrage. Eingetragen oder gestrichen wird in beiden Fällen erst nach der Freigabe.
 */
import { companyMembers } from "../company";
import { CANCEL_REASONS, CANCEL_VERB, findCancel, readCancelOrder, type CancelShow } from "../plan-cancel";
import { dayDe } from "../shift-request";
import type { Company } from "../types";
import { warnungen, type Warnung } from "../wetter";
import { berlinToday, getDraft, teamPeople } from "./plan-draft";
import { amendWeekPlan, buildWeekPlan, isWeekOrder, readWeekOrder, weekCard, weekWords, type PersonRef, type SiteRef, type WeekOrder, type WeekShow } from "./week-plan";
import type { PlanDraft } from "./plan-draft";

export type PlanReply =
  | { kind: "card"; reply: string; intro: string; show: WeekShow | CancelShow }
  | { kind: "pending"; reply: string; actions: { tool: string; input: Record<string, unknown> }[] }
  | { kind: "text"; reply: string }
  | { kind: "wall" };

type Who = { user: { email: string; name: string }; company: Company; isAdmin: boolean };
export type AnswerOpts = {
  /** Die App kennt die Karten. */
  cards: boolean;
  /** Der offene Vorschlag im Gespräch: ein neuer Satz kann ihn nachbessern. */
  planId?: string;
  /** Kostenloser Tarif: planen geht ab Plus. */
  free: boolean;
  /** Gesprochen: nur der eine Satz, die Zeilen liest niemand vor. */
  brief?: boolean;
  today?: string;
  now?: string;
  /** Wetter am Objekt; in Prüfungen eine Attrappe, `null` schaltet es ab. */
  weather?: ((ort: { lat: number; lng: number; name?: string }, days: string[]) => Promise<Warnung[]>) | null;
};

const berlinClock = () => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());

export async function planTeam(company: Company): Promise<{ people: PersonRef[]; sites: SiteRef[] }> {
  const people = (await teamPeople(company)).map((p) => ({ name: p.user.name, email: p.user.email.toLowerCase() }));
  return { people, sites: (company.sites || []).map((s) => ({ id: s.id, name: s.name })) };
}

/** Hinweis auf Sturm, starken Schnee oder Glätte an den geplanten Tagen. Nur ein Hinweis: entscheiden tut die Leitung. */
async function weatherNotes(company: Company, siteIds: string[], days: string[], look: AnswerOpts["weather"]): Promise<string[]> {
  if (look === null || !days.length) return [];
  const site = (company.sites || []).find((s) => (!siteIds.length || siteIds.includes(s.id)) && s.lat && s.lng);
  if (!site) return [];
  const found = await (look || warnungen)({ lat: site.lat, lng: site.lng, name: site.city || site.name }, days).catch(() => []);
  return found.map((w) => `${dayDe(w.tag)}: ${w.text}${site.city ? ` in ${site.city}` : ""}. Der Einsatz steht trotzdem im Vorschlag.`);
}

const card = (draft: PlanDraft, company: Company): PlanReply => {
  const names = (company.sites || []).filter((s) => draft.siteIds.includes(s.id)).map((s) => s.name);
  const words = weekWords(draft);
  return { kind: "card", reply: words.reply, intro: words.intro, show: { kind: "weekplan", plan: weekCard(draft, names) } };
};

/** Aus einem gelesenen Auftrag der Vorschlag (auch für das Werkzeug `schifta_week_plan`). */
export async function proposeWeek(who: Who, order: WeekOrder, opts: Pick<AnswerOpts, "today" | "now" | "weather"> = {}): Promise<PlanDraft> {
  const today = opts.today || berlinToday();
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(`${order.monday}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10); }).filter((d) => d >= today);
  const notes = await weatherNotes(who.company, order.siteIds, days, opts.weather);
  const draft = await buildWeekPlan({ company: who.company, order, createdBy: who.user.email, today, now: opts.now, notes: [] });
  // Das Wetter zählt nur für Tage, an denen wirklich etwas geplant ist.
  const used = notes.filter((n) => draft.slots.some((s) => n.startsWith(dayDe(s.date))));
  if (!used.length) return draft;
  return buildWeekPlan({ company: who.company, order, createdBy: who.user.email, today, now: opts.now, draftId: draft.id, notes: used });
}

/**
 * `null` heißt: Der Satz ist weder ein Wochenauftrag noch eine Absage mit Angaben, Nello antwortet wie bisher.
 * Nur die Leitung plant und sagt für andere ab; alle anderen kommen hier nie an.
 */
export async function planAnswer(who: Who, text: string, opts: AnswerOpts): Promise<PlanReply | null> {
  if (!who.isAdmin) return null;
  const today = opts.today || berlinToday();
  const week = isWeekOrder(text);
  const maybeCancel = CANCEL_VERB.test(text);
  if (!week && !opts.planId && !maybeCancel) return null;
  // Ein anderer Befehl oder eine Frage ist keine Änderung am offenen Vorschlag („Schreib Anna am Dienstag …").
  const other = /^\s*(?:schreib|frag|neue|neues|notiz|notiere|bestell|lade|erstell|leg|lege|wer|was|wann|wie|wo|zeig|welche|merk|danke)(?!\p{L})/iu.test(text) || /\?\s*$/.test(text);
  const { people, sites } = await planTeam(who.company);
  const ctx = { today, people, sites };

  // Nachbessern: „Dienstag lieber Anna", „ohne Volker", „Mittwoch raus".
  if (opts.planId && !week && !other) {
    const changed = await amendWeekPlan(who.company, opts.planId, text, ctx, who.user.email, { now: opts.now });
    if (changed && "ask" in changed) return { kind: "text", reply: changed.ask };
    if (changed && "error" in changed) return { kind: "text", reply: changed.error };
    if (changed) {
      if (opts.cards) return card(changed.draft, who.company);
      const words = weekWords(changed.draft);
      return changed.draft.slots.some((s) => s.email) ? { kind: "pending", reply: opts.brief ? words.intro : words.reply, actions: [{ tool: "schifta_week_plan_confirm", input: { draftId: changed.draft.id } }] } : { kind: "text", reply: words.reply };
    }
  }

  if (week) {
    if (opts.free) return { kind: "wall" };
    if (!sites.length) return { kind: "text", reply: "Lege zuerst ein Objekt an, dann plane ich die Woche dafür." };
    const read = readWeekOrder(text, ctx);
    if (read.ask) return { kind: "text", reply: read.ask };
    // Ein Objekt genannt, das es nicht gibt: nachfragen statt alles zu planen.
    const named = /(?<!\p{L})objekte?\s+(?:namens\s+)?([\p{L}\p{N}][\p{L}\p{N}.\- ]{1,40})/iu.exec(text);
    if (!read.order.siteIds.length && named && !/^(?:diese|nächste|kommende|der|die|das|ohne|wie|alle|und|für)\b/i.test(named[1])) {
      return { kind: "text", reply: `Das Objekt „${named[1].trim().split(/\s+(?:diese|nächste|kommende|ohne|wie|und|für|die|von)\b/i)[0]}" finde ich nicht. Es gibt: ${sites.slice(0, 8).map((s) => s.name).join(", ")}.` };
    }
    const draft = await proposeWeek(who, read.order, opts);
    if (!draft.slots.length) {
      const late = new Date(`${today}T12:00:00Z`).getUTCDay();
      return { kind: "text", reply: `${draft.summary}${read.order.monday <= today && (late === 0 || late >= 5) ? " Soll ich nächste Woche planen?" : " Dort ist schon alles besetzt oder es steht nichts an."}${draft.notes?.length ? `\n${draft.notes.join("\n")}` : ""}` };
    }
    if (opts.cards) return card(draft, who.company);
    const words = weekWords(draft);
    return draft.slots.some((s) => s.email) ? { kind: "pending", reply: opts.brief ? words.intro : words.reply, actions: [{ tool: "schifta_week_plan_confirm", input: { draftId: draft.id } }] } : { kind: "text", reply: words.reply };
  }

  // Absagen mit Tag, Objekt oder Person.
  const order = readCancelOrder(text, ctx);
  if (!order) return null;
  const staff = [{ name: who.user.name, email: who.user.email.toLowerCase() }, ...(await companyMembers(who.company.id)).filter((m) => (m.memberRole || "worker") !== "client").map((m) => ({ name: m.name, email: m.email.toLowerCase() }))];
  const everyone = [...new Map([...people, ...staff].map((p) => [p.email, p])).values()];
  const items = await findCancel(who.company, everyone, order, { date: today, time: opts.now || berlinClock() });
  const where = order.siteId ? sites.find((s) => s.id === order.siteId)?.name : undefined;
  if (!items.length) {
    const when = order.date ? (order.date === today ? "Heute" : `Am ${dayDe(order.date)}`) : order.from ? "In dieser Zeit" : "Demnächst";
    return { kind: "text", reply: `${when} ist${where ? ` bei ${where}` : ""}${order.email ? ` für ${everyone.find((p) => p.email === order.email)?.name.split(" ")[0] || "die Person"}` : ""} nichts geplant.` };
  }
  let weather: string | undefined;
  const site = (who.company.sites || []).find((s) => s.name.trim().toLowerCase() === items[0].site.trim().toLowerCase() && s.lat && s.lng);
  if (site && opts.weather !== null) {
    const found = await (opts.weather || warnungen)({ lat: site.lat, lng: site.lng, name: site.city || site.name }, [...new Set(items.map((i) => i.date))]).catch(() => []);
    if (found.length) weather = `${dayDe(found[0].tag)}: ${found[0].text}${site.city ? ` in ${site.city}` : ""}.`;
  }
  const pick = order.reason || (weather ? "unwetter" : undefined);
  const lines = items.map((i) => `${i.name.split(" ")[0]}, ${i.site}, ${i.day}, ${i.time} Uhr`);
  const intro = items.length === 1 ? "Diesen Einsatz würde ich absagen. Wähle den Grund, dann sage ich Bescheid." : `Diese ${items.length} Einsätze würde ich absagen. Wähle den Grund, dann sage ich allen Bescheid.`;
  if (opts.cards) return { kind: "card", intro, reply: [intro, ...lines, ...(weather ? [weather] : [])].join("\n"), show: { kind: "cancel", cancel: { items, reasons: CANCEL_REASONS.map((r) => ({ id: r.id, label: r.label })), ...(pick ? { pick } : {}), ...(weather ? { weather } : {}) } } };
  return { kind: "pending", reply: opts.brief && items.length > 2 ? `Ich sage ${items.length} Einsätze ab${where ? ` bei ${where}` : ""}.` : [items.length === 1 ? "Diesen Einsatz sage ich ab:" : `Diese ${items.length} Einsätze sage ich ab:`, ...lines, ...(weather ? [weather] : [])].join("\n"), actions: [{ tool: "schifta_schedule_cancel_many", input: { entries: items.map((i) => ({ entryId: i.entryId, email: i.email })), ...(pick ? { reason: pick } : {}) } }] };
}

/** Karte eines Entwurfs neu holen (nach dem Freigeben oder Verwerfen). */
export async function cardOf(company: Company, id: string): Promise<WeekShow | null> {
  const d = await getDraft(company.id, id);
  return d ? { kind: "weekplan", plan: weekCard(d, (company.sites || []).filter((s) => d.siteIds.includes(s.id)).map((s) => s.name)) } : null;
}
