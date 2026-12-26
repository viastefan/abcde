/**
 * Sicher im Marktplatz (26.12.2026): melden und blockieren. Hier treffen sich Fremde, darum verlangen Google Play
 * (Nutzerinhalte) und Apple (Richtlinie 1.2) beides. Meldungen gehen an das Stundello-Team, nie an die gemeldete Seite.
 * Blockieren wirkt in beide Richtungen: Aufträge, Leute und Nachrichten der anderen Seite verschwinden.
 */
import { randomUUID } from "crypto";
import { REASON_LABEL, REPORT_REASONS, SUPPORT, type ReportReason } from "./chat-safety";
import { mailLayout, sendMail } from "./mail";
import { getJson, putJson, updateJson } from "./store";

const low = (s: string) => s.trim().toLowerCase();
const path = (email: string) => `tmax/market/blocks/${encodeURIComponent(low(email))}.json`;
type Blocks = { emails: string[] };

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
