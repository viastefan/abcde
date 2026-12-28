/**
 * Sicher im Marktplatz (26.12.2026): melden und blockieren. Hier treffen sich Fremde, darum verlangen Google Play
 * (Nutzerinhalte) und Apple (Richtlinie 1.2) beides. Meldungen gehen an das Stundello-Team, nie an die gemeldete Seite.
 * Blockieren wirkt in beide Richtungen: Aufträge, Leute und Nachrichten der anderen Seite verschwinden.
 */
import { randomUUID } from "crypto";
import { REASON_LABEL as CHAT_LABEL, REPORT_REASONS as CHAT_REASONS, SUPPORT } from "./chat-safety";
import { mailLayout, sendMail } from "./mail";
import { MarketError, removeGig } from "./market";
import { notifyUser } from "./notify";
import { getJson, listJson, putJson, updateJson } from "./store";

const low = (s: string) => s.trim().toLowerCase();
const path = (email: string) => `tmax/market/blocks/${encodeURIComponent(low(email))}.json`;
type Blocks = { emails: string[] };
/** Zusätzlich zu den Gründen aus dem Chat: was auf einem Marktplatz für Arbeit schiefgehen kann. */
const REPORT_REASONS = [...CHAT_REASONS, "schwarzarbeit", "scheinselbst"] as const;
type ReportReason = (typeof REPORT_REASONS)[number];
const REASON_LABEL: Record<ReportReason, string> = { ...CHAT_LABEL, schwarzarbeit: "Schwarzarbeit oder zu wenig Lohn", scheinselbst: "Arbeit wie Angestellte" };
export type MarketReport = { id: string; at: string; by: string; byName: string; about: string; aboutName: string; gigId: string; gigNote?: string; words: string[]; reason: ReportReason; note?: string; status: "offen" | "entfernt"; demo: boolean };

export async function marketBlocks(email: string): Promise<Set<string>> {
  return new Set((await getJson<Blocks>(path(email)))?.emails || []);
}
export async function blockInMarket(email: string, other: string): Promise<void> {
  if (low(email) === low(other)) return;
  // Beide Seiten merken sich den anderen, damit jede Ansicht nur in ihrer eigenen Liste nachsehen muss.
  for (const [a, b] of [[email, other], [other, email]])
    await updateJson<Blocks>(path(a), (cur) => (cur?.emails.includes(low(b)) ? undefined : { emails: [...(cur?.emails || []), low(b)].slice(-500) }));
}

export async function reportInMarket(o: { by: { email: string; name: string }; about: { email: string; name: string }; gig: { id: string; city: string; date: string; note?: string }; words: string[]; reason: string; note: string; demo: boolean }): Promise<string> {
  const id = randomUUID(), at = new Date().toISOString();
  const reason: ReportReason = (REPORT_REASONS as readonly string[]).includes(o.reason) ? (o.reason as ReportReason) : "anderes";
  await putJson(`tmax/market/reports/${id}.json`, { id, at, by: low(o.by.email), byName: o.by.name, about: low(o.about.email), aboutName: o.about.name, gigId: o.gig.id, gigNote: o.gig.note, words: o.words, reason, note: o.note || undefined, status: "offen", demo: o.demo });
  if (!o.demo)
    await sendMail({
      to: process.env.SCHIFTA_LEADS_TO || SUPPORT,
      subject: `Marktplatz-Meldung: ${REASON_LABEL[reason]}`,
      html: mailLayout({
        headline: "Meldung aus dem Marktplatz",
        lead: `${o.by.name} hat ${o.about.name} gemeldet.`,
        more: [`Grund: ${REASON_LABEL[reason]}`, `Auftrag: ${o.gig.city}, ${o.gig.date}${o.gig.note ? `: ${o.gig.note}` : ""}`, ...o.words.map((w) => `Nachricht: ${w}`), ...(o.note ? [`Hinweis: ${o.note}`] : []), `Gemeldet von ${low(o.by.email)}, betrifft ${low(o.about.email)}`, `Kennung: ${id}`],
      }),
    }).catch(() => undefined);
  return id;
}

export const marketReports = async () => (await listJson<MarketReport>("tmax/market/reports/")).filter((r) => !r.demo).sort((a, b) => b.at.localeCompare(a.at));

/** Stundello nimmt einen Auftrag heraus. Der Betrieb erfährt, was und warum und wie er widerspricht (Art. 17 DSA), Beteiligte und Meldende bekommen Bescheid. */
export async function takeDown(id: string, reason: string): Promise<void> {
  if (reason.length < 15) throw new MarketError("Bitte begründe kurz, warum der Auftrag weg muss.");
  const g = await removeGig(id, reason);
  const day = g.date.split("-").reverse().join(".");
  await notifyUser({ userEmail: g.postedBy, kind: "market.decision", title: "Wir haben deinen Auftrag entfernt", body: `${g.city}, ${day}. Grund: ${reason} Du siehst das anders? Schreib an ${SUPPORT}.` }).catch(() => undefined);
  if (!g.demo)
    await sendMail({
      to: g.postedBy, subject: "Wir haben deinen Auftrag entfernt",
      html: mailLayout({ headline: "Dein Auftrag ist nicht mehr online", lead: `${g.city}, ${day}`, more: [`Grund: ${reason}`, "Die Entscheidung hat ein Mensch getroffen, nicht eine Automatik.", `Du siehst das anders? Antworte an ${SUPPORT}, dann prüfen wir es noch einmal. Der Weg zum Gericht bleibt dir offen.`] }),
    }).catch(() => undefined);
  for (const b of g.bookings.filter((x) => x.status === "bestaetigt" || x.status === "angefragt"))
    for (const p of b.team?.people || [b]) await notifyUser({ userEmail: p.email, kind: "market.decision", title: "Auftrag entfernt", body: `Wir haben den Auftrag am ${day} in ${g.city} aus dem Marktplatz genommen.` }).catch(() => undefined);
  for (const r of (await listJson<MarketReport>("tmax/market/reports/")).filter((x) => x.gigId === id && x.status === "offen")) {
    await putJson(`tmax/market/reports/${r.id}.json`, { ...r, status: "entfernt" });
    await notifyUser({ userEmail: r.by, kind: "market.decision", title: "Danke für deine Meldung", body: `Wir haben den Auftrag am ${day} in ${g.city} entfernt.` }).catch(() => undefined);
  }
}
