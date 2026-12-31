/**
 * Sicher im Chat (16.12.2026): blockieren, melden, entfernen, Regeln.
 * Apple verlangt das für jeden Chat (Richtlinie 1.2), auch im Betrieb.
 *
 * Blockieren gilt für beide Richtungen im Direktchat und blendet die Person
 * in Gruppen aus. Dienstliches (Einsätze, Freigaben) kommt weiter an, das
 * läuft nicht über den Chat. Eine Meldung hält den Wortlaut fest, auch wenn
 * die Nachricht später verschwindet. Wer gemeldet wurde, sieht sie nie. Gibt
 * es keine andere Leitung, landet sie beim Stundello-Support.
 */
import { randomUUID } from "crypto";
import { PROVIDER } from "./anbieter";
import { chatPath, convoKey, listConversation, ROOM, roomKey } from "./chat";
import { dropFile, previewOf } from "./chat-files";
import { mailLayout, sendMail } from "./mail";
import { listNotifications, notificationPath, notifyUser } from "./notify";
import { recordProtocol } from "./protocol";
import { getJson, listJson, putJson, updateJson } from "./store";
import type { ChatMessage, Company } from "./types";

const enc = (e: string) => encodeURIComponent(e.toLowerCase());
const low = (e: string) => e.trim().toLowerCase();
type Settings = { blocked: string[]; rulesAt?: string };
const settingsPath = (cid: string, email: string) => `tmax/chatsafety/${cid}/${enc(email)}.json`;
/** Die Adresse aus dem Impressum: dort liest wirklich jemand mit (26.12.2026, vorher support@schifta.de). */
export const SUPPORT: string = PROVIDER.email;

export async function chatSettings(cid: string, email: string): Promise<Settings> {
  return (await getJson<Settings>(settingsPath(cid, email))) || { blocked: [] };
}
export async function setBlocked(cid: string, email: string, other: string, on: boolean): Promise<string[]> {
  const next = await updateJson<Settings>(settingsPath(cid, email), (cur) => {
    const rest = (cur?.blocked || []).filter((e) => e !== low(other));
    return { ...(cur || {}), blocked: on ? [...rest, low(other)] : rest };
  });
  return next?.blocked || [];
}
export async function acceptRules(cid: string, email: string): Promise<void> {
  await updateJson<Settings>(settingsPath(cid, email), (cur) => ({ blocked: [], ...(cur || {}), rulesAt: cur?.rulesAt || new Date().toISOString() }));
}

/** Warum eine Direktnachricht nicht gehen darf, sonst null. Gilt für jeden Weg, auch KI-Verbindungen. */
export async function talkStop(cid: string, from: string, to: string, name: string): Promise<string | null> {
  const [mine, theirs] = await Promise.all([chatSettings(cid, from), chatSettings(cid, to)]);
  if (mine.blocked.includes(low(to))) return `Du hast ${name} blockiert. Entsperre die Person zuerst.`;
  if (theirs.blocked.includes(low(from))) return `${name} nimmt gerade keine Nachrichten von dir an.`;
  return null;
}

export const REPORT_REASONS = ["beleidigung", "belaestigung", "bedrohung", "unpassend", "anderes"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REASON_LABEL: Record<ReportReason, string> = { beleidigung: "Beleidigung", belaestigung: "Belästigung", bedrohung: "Drohung oder Gewalt", unpassend: "Unpassender Inhalt", anderes: "Etwas anderes" };

export type ChatReport = {
  id: string;
  companyId: string;
  messageId: string;
  convoKey: string;
  fromEmail: string;
  fromName: string;
  /** Wortlaut im Moment der Meldung. */
  text: string;
  sentAt: string;
  reason: ReportReason;
  note?: string;
  byEmail: string;
  byName: string;
  at: string;
  status: "offen" | "entfernt" | "erledigt";
  decidedBy?: string;
  decidedAt?: string;
  /** Keine andere Leitung da: der Support kümmert sich. */
  support?: boolean;
};
const reportPath = (cid: string, id: string) => `tmax/chatreports/${cid}/${id}.json`;

/** Offene und letzte Meldungen für eine Leitung, nie die über sie selbst. */
export async function reportsFor(cid: string, lead: string): Promise<ChatReport[]> {
  return (await listJson<ChatReport>(`tmax/chatreports/${cid}/`)).filter((r) => r.fromEmail !== low(lead)).sort((a, b) => (a.status === "offen" ? 0 : 1) - (b.status === "offen" ? 0 : 1) || b.at.localeCompare(a.at)).slice(0, 50);
}

export async function reportMessage(company: Company, me: { email: string; name: string }, leads: string[], input: { with: string; messageId: string; reason: string; note?: string }): Promise<ChatReport> {
  const mine = low(me.email);
  const key = input.with.startsWith(ROOM) ? roomKey(input.with) : convoKey(mine, input.with);
  const m = (await listConversation(company.id, key)).find((x) => x.id === input.messageId);
  if (!m) throw new Error("Diese Nachricht gibt es nicht mehr.");
  if (m.fromEmail === mine) throw new Error("Deine eigene Nachricht kannst du nicht melden.");
  if (m.removedAt) throw new Error("Diese Nachricht ist schon entfernt.");
  const old = (await listJson<ChatReport>(`tmax/chatreports/${company.id}/`)).find((r) => r.messageId === m.id && r.byEmail === mine);
  if (old) return old;
  const to = leads.map(low).filter((e) => e !== m.fromEmail && e !== mine);
  // Meldet eine Leitung selbst, entscheidet sie auch; sonst braucht es eine, die nicht gemeldet wurde.
  const canDecide = to.length > 0 || leads.map(low).includes(mine);
  const r: ChatReport = {
    id: randomUUID(),
    companyId: company.id,
    messageId: m.id,
    convoKey: key,
    fromEmail: m.fromEmail,
    fromName: m.fromName,
    text: previewOf(m).slice(0, 2000),
    sentAt: m.createdAt,
    reason: (REPORT_REASONS as readonly string[]).includes(input.reason) ? (input.reason as ReportReason) : "anderes",
    note: input.note?.trim().slice(0, 500) || undefined,
    byEmail: mine,
    byName: me.name,
    at: new Date().toISOString(),
    status: "offen",
    ...(canDecide ? {} : { support: true }),
  };
  await putJson(reportPath(company.id, r.id), r);
  // Ohne Wortlaut: die Nachricht steht auch auf dem Sperrbildschirm.
  for (const e of new Set(to)) await notifyUser({ userEmail: e, companyId: company.id, kind: "chat.report", title: "Nachricht gemeldet", body: `${me.name} hat eine Nachricht im Chat gemeldet. Bitte sieh sie dir heute noch an.`, mail: true }).catch(() => undefined);
  if (!company.demo && !canDecide) {
    await sendMail({
      to: SUPPORT,
      subject: `Chat-Meldung: ${REASON_LABEL[r.reason]}`,
      html: mailLayout({
        headline: "Meldung aus dem Chat",
        lead: "In dieser Firma gibt es keine andere Leitung, die entscheiden kann.",
        more: [`Firma: ${company.name}`, `Grund: ${REASON_LABEL[r.reason]}`, `Von ${r.fromName} (${r.fromEmail}): ${r.text}`, `Gemeldet von ${r.byName} (${r.byEmail})${r.note ? `: ${r.note}` : ""}`, `Kennung: ${r.id}`],
      }),
    }).catch(() => undefined);
  }
  await recordProtocol(company.id, { kind: "log", actorEmail: mine, actorName: me.name, summary: `Nachricht im Chat gemeldet: ${REASON_LABEL[r.reason]}`, refType: "chat", refId: r.id }).catch(() => undefined);
  return r;
}

/** Entscheidung der Leitung: Nachricht für alle entfernen oder stehen lassen. */
export async function decideReport(cid: string, members: string[], lead: { email: string; name: string }, id: string, remove: boolean): Promise<ChatReport> {
  const at = new Date().toISOString();
  const r = await updateJson<ChatReport>(reportPath(cid, id), (cur) => (!cur || cur.status !== "offen" || cur.fromEmail === low(lead.email) ? undefined : { ...cur, status: remove ? "entfernt" : "erledigt", decidedBy: lead.name, decidedAt: at }));
  if (!r || r.fromEmail === low(lead.email)) throw new Error("Diese Meldung gibt es nicht.");
  if (r.decidedAt !== at) throw new Error("Darüber ist schon entschieden.");
  if (remove) {
    let files: string[] = [];
    await updateJson<ChatMessage>(chatPath(cid, r.convoKey, r.messageId), (cur) => {
      if (!cur) return undefined;
      files = (cur.files || []).map((f) => f.id);
      const { files: _f, place: _p, ...rest } = cur;
      void _f; void _p;
      return { ...rest, body: "", removedAt: at };
    });
    for (const f of files) await dropFile(cid, f).catch(() => undefined);
    // Auch in den Antworten darauf stand der Wortlaut noch als Zitat.
    for (const m of await listConversation(cid, r.convoKey)) {
      if (m.replyTo?.id === r.messageId) await updateJson<ChatMessage>(chatPath(cid, r.convoKey, m.id), (cur) => (cur?.replyTo ? { ...cur, replyTo: { ...cur.replyTo, text: "Nachricht entfernt" } } : undefined)).catch(() => undefined);
    }
    // Der Wortlaut steht sonst noch in den Mitteilungen der anderen.
    const short = r.text.slice(0, 140);
    await Promise.all(members.map(async (email) => {
      for (const n of await listNotifications(email)) {
        if (n.kind === "chat.message" && Math.abs(Date.parse(n.createdAt) - Date.parse(r.sentAt)) < 60_000 && n.body.startsWith(short.slice(0, 139))) await putJson(notificationPath(email, n.id), { ...n, body: "Nachricht entfernt" });
      }
    })).catch(() => undefined);
  }
  await recordProtocol(cid, { kind: "log", actorEmail: lead.email, actorName: lead.name, summary: remove ? "Gemeldete Nachricht im Chat entfernt" : "Gemeldete Nachricht im Chat geprüft, sie bleibt stehen", refType: "chat", refId: id }).catch(() => undefined);
  if (r.byEmail !== low(lead.email)) await notifyUser({ userEmail: r.byEmail, companyId: cid, kind: "chat.report", title: "Deine Meldung ist geprüft", body: remove ? "Die Nachricht ist entfernt." : "Die Nachricht bleibt stehen. Du kannst die Person jederzeit blockieren." }).catch(() => undefined);
  return r;
}
