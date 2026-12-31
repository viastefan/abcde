/**
 * Mail-Warteschlange (Bündel 7 — Backend-Ausbau).
 *
 * Vorher wurde jede Mail genau einmal direkt versucht: schlug der
 * Versand fehl (oder fehlte der RESEND_API_KEY), war sie verloren —
 * nur ein Log-Eintrag blieb. Jetzt läuft jede Mail über einen
 * Warteschlangen-Datensatz in der Speicher-Schicht:
 *
 *   enqueueMail()  — Datensatz anlegen + sofortiger erster Versuch.
 *                    Rückgabe ehrlich: true nur, wenn die Mail wirklich
 *                    raus ist (Aufrufer zeigen sonst weiter
 *                    „Versand ausstehend" / die Einmal-Anzeige).
 *   processMailQueue() — der Hintergrund-Job versucht fällige Einträge
 *                    erneut (Backoff 1 Min → 15 Min → 1 Std → 6 Std,
 *                    nach 5 Versuchen „failed"). Sobald der Schlüssel
 *                    gesetzt wird, gehen auch alle bis dahin wartenden
 *                    Mails automatisch raus.
 *
 * Gesendete Einträge werden nach 30 Tagen aufgeräumt (Job-Lauf).
 */
import { randomUUID } from "crypto";
import { BRAND, mailFrom } from "./brand";
import { KONTAKT_MAIL } from "./kontakt";
import { deleteJson, getJson, listJson, putJson, updateJson } from "./store";
import type { MailAttachment } from "./mail";

export type MailJobStatus = "pending" | "sent" | "failed";

export type MailJob = {
  id: string;
  to: string;
  subject: string;
  html: string;
  attachments?: MailAttachment[];
  /** Wohin Antworten gehen. Ohne Angabe: Kontaktadresse von Stundello; null: keine Antwortadresse (Mails einer Firma an ihre Kunden). */
  replyTo?: string | null;
  /** Andere Absenderadresse als BRAND.mailAddress. */
  from?: string;
  /** Anderer Anzeigename als BRAND.mailFromName. */
  fromName?: string;
  status: MailJobStatus;
  attempts: number;
  lastError?: string;
  nextAttemptAt: string;
  createdAt: string;
  sentAt?: string;
  /** Kennung beim Versender: darüber lässt sich fragen, ob die Mail ankam (`mailState`). */
  providerId?: string;
  /** Mail mit länger gültigem Code (Einladung): Nach dem Versand wird der Inhalt aus dem Datensatz entfernt. */
  scrub?: boolean;
};

const jobPath = (id: string) => `tmax/mailqueue/${id}.json`;
const QUEUE_PREFIX = "tmax/mailqueue/";
const MAX_ATTEMPTS = 5;
const BACKOFF_MS = [60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000];
const SENT_RETENTION_MS = 30 * 24 * 60 * 60_000;

/** Klartext-Fassung aus dem HTML (Mail-Regeln: jede Mail auch als
 *  Text — besser lesbar in einfachen Postfächern, weniger Spam-Verdacht). */
export function mailText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<div style="display:none[^>]*>[\s\S]*?<\/div>/i, "")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2: $1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|h1|h2|div|tr|table)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

/** Der eigentliche Transport (Resend). Ohne Schlüssel ehrlich false. */
async function deliverNow(job: MailJob): Promise<{ ok: boolean; error?: string; providerId?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "RESEND_API_KEY fehlt" };
  const send = (from: string) =>
    fetch("https://api.resend.com/emails", {
      method: "POST",
      // Zeitlimit wie bei den OAuth-Aufrufen: Ein hängender Resend-Endpunkt
      // darf einen Queue-Versuch (und damit den Job-Lauf) nicht blockieren.
      signal: AbortSignal.timeout(15_000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [job.to],
        reply_to: job.replyTo === null ? undefined : job.replyTo || KONTAKT_MAIL,
        subject: job.subject,
        html: job.html,
        text: mailText(job.html),
        attachments: job.attachments?.map((a) => ({ filename: a.filename, content: a.contentBase64 })),
      }),
    });
  try {
    let res = await send(mailFrom(job.from, job.fromName));
    // 403: Domain nicht bestätigt oder Schlüssel nicht dafür freigegeben.
    if (res.status === 403 && BRAND.mailAddress !== BRAND.mailAddressFallback) {
      console.warn(`[mail] Resend lehnt ${job.from || BRAND.mailAddress} ab, Versand über ${BRAND.mailAddressFallback}`);
      res = await send(mailFrom(BRAND.mailAddressFallback, job.fromName));
    }
    if (!res.ok) return { ok: false, error: `Resend HTTP ${res.status}` };
    const sent = (await res.json().catch(() => null)) as { id?: unknown } | null;
    return { ok: true, ...(typeof sent?.id === "string" ? { providerId: sent.id } : {}) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Netzwerkfehler" };
  }
}

async function attemptDelivery(job: MailJob): Promise<boolean> {
  // Logik-Fix (11.12.2026): Fehlender Schlüssel ist KEIN Zustellversuch.
  // Vorher zählte jeder Job-Lauf ohne RESEND_API_KEY als Fehlversuch —
  // nach 5 Läufen stand die Mail auf „failed", obwohl sie nur auf die
  // Einrichtung wartete. Das widersprach dem Versprechen dieser Datei
  // („sobald der Schlüssel gesetzt wird, gehen wartende Mails raus").
  // Jetzt: ohne Schlüssel keine Versuchs-Zählung, nur neu terminieren —
  // die Mail wartet unbegrenzt und geht mit dem ersten Lauf nach dem
  // Setzen des Schlüssels raus.
  if (!mailConfigured()) {
    await updateJson<MailJob>(jobPath(job.id), (current) => {
      if (!current || current.status === "sent") return current ?? undefined;
      return {
        ...current,
        lastError: "RESEND_API_KEY fehlt",
        nextAttemptAt: new Date(Date.now() + BACKOFF_MS[BACKOFF_MS.length - 1]).toISOString(),
      };
    });
    console.log(`[mail] RESEND_API_KEY fehlt — Mail an ${job.to} wartet in der Warteschlange: ${job.subject}`);
    return false;
  }
  const result = await deliverNow(job);
  const now = Date.now();
  await updateJson<MailJob>(jobPath(job.id), (current) => {
    if (!current || current.status === "sent") return current ?? undefined;
    const attempts = current.attempts + 1;
    if (result.ok) {
      return { ...current, status: "sent", attempts, sentAt: new Date(now).toISOString(), lastError: undefined, ...(result.providerId ? { providerId: result.providerId } : {}), ...(current.scrub ? { html: "" } : {}) };
    }
    if (attempts >= MAX_ATTEMPTS) {
      return { ...current, status: "failed", attempts, lastError: result.error };
    }
    const backoff = BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)];
    return {
      ...current,
      status: "pending",
      attempts,
      lastError: result.error,
      nextAttemptAt: new Date(now + backoff).toISOString(),
    };
  });
  return result.ok;
}

/**
 * Mail einreihen und sofort einmal versuchen. Gibt true zurück, wenn
 * die Mail wirklich versendet wurde — sonst bleibt sie „pending" und
 * der Hintergrund-Job versucht es erneut.
 */
export async function enqueueMail(opts: {
  /** Eigene Kennung, wenn der Aufrufer später nach dem Verbleib der Mail fragen will (`mailState`). */
  id?: string;
  to: string;
  subject: string;
  html: string;
  attachments?: MailAttachment[];
  scrubAfterSend?: boolean;
  replyTo?: string | null;
  from?: string;
  fromName?: string;
}): Promise<boolean> {
  const now = new Date().toISOString();
  const job: MailJob = {
    id: opts.id || randomUUID(),
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    attachments: opts.attachments,
    replyTo: opts.replyTo,
    ...(opts.from ? { from: opts.from } : {}),
    ...(opts.fromName ? { fromName: opts.fromName } : {}),
    status: "pending",
    attempts: 0,
    nextAttemptAt: now,
    createdAt: now,
    ...(opts.scrubAfterSend ? { scrub: true } : {}),
  };
  await putJson(jobPath(job.id), job);
  return attemptDelivery(job);
}

/**
 * Was wurde aus einer Mail? (A3, Stefan, 28.12.2026: Ein Code ging an eine vertippte Adresse, kam zurück, und niemand sagte es.)
 *   unzustellbar  die Adresse nimmt nichts an (zurückgekommen, gesperrt oder abgelehnt)
 *   angekommen    im Postfach
 *   unterwegs     noch keine Rückmeldung
 *   unbekannt     lässt sich nicht sagen (kein Schlüssel, Schlüssel nur zum Senden, Versender antwortet nicht)
 * Fragt genau einmal beim Versender nach, nie in einer Schleife.
 */
export type MailState = "unzustellbar" | "angekommen" | "unterwegs" | "unbekannt";

export async function mailState(id: string): Promise<MailState> {
  const job = await getJson<MailJob>(jobPath(id)).catch(() => null);
  const key = process.env.RESEND_API_KEY;
  if (!job || !key) return "unbekannt";
  if (job.status !== "sent") return job.lastError === "Resend HTTP 422" ? "unzustellbar" : "unterwegs";
  if (!job.providerId) return "unbekannt";
  try {
    const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(job.providerId)}`, {
      signal: AbortSignal.timeout(6_000),
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return "unbekannt";
    const event = String(((await res.json()) as { last_event?: unknown }).last_event || "");
    if (["bounced", "suppressed", "failed"].includes(event)) return "unzustellbar";
    if (["delivered", "opened", "clicked", "complained"].includes(event)) return "angekommen";
    return "unterwegs";
  } catch {
    return "unbekannt";
  }
}

/** Eine gescheiterte Mail noch einmal versuchen (Betreiber-Bereich). */
export async function resendMail(id: string): Promise<boolean> {
  let go = false;
  const job = await updateJson<MailJob>(jobPath(id), (m) => {
    go = m?.status === "failed" && Boolean(m.html);
    return m && go ? { ...m, status: "pending", attempts: 0, nextAttemptAt: new Date().toISOString() } : undefined;
  });
  return go && job ? attemptDelivery(job) : false;
}

/** Fällige Einträge erneut versuchen (Hintergrund-Job). */
export async function processMailQueue(
  limit = 20,
): Promise<{ processed: number; sent: number; failed: number }> {
  const all = await listJson<MailJob>(QUEUE_PREFIX);
  const now = Date.now();
  // Vertiefung zum Logik-Fix oben: Wartet eine Mail nur auf den Schlüssel
  // (Fehler-Marke „RESEND_API_KEY fehlt") und der Schlüssel ist inzwischen
  // gesetzt, ist sie SOFORT fällig — nicht erst zum Backoff-Zeitpunkt
  // (bis zu 6 Std. später). So geht sie mit dem ersten Job-Lauf nach der
  // Einrichtung raus, wie im Datei-Kopf versprochen.
  const keyReady = mailConfigured();
  const due = all
    .filter(
      (j) =>
        j.status === "pending" &&
        (new Date(j.nextAttemptAt).getTime() <= now ||
          (keyReady && j.lastError === "RESEND_API_KEY fehlt")),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, limit);
  let sent = 0;
  let failed = 0;
  for (const job of due) {
    const ok = await attemptDelivery(job);
    if (ok) sent += 1;
    else {
      const after = await listJson<MailJob>(QUEUE_PREFIX).then((jobs) =>
        jobs.find((j) => j.id === job.id),
      );
      if (after?.status === "failed") failed += 1;
    }
  }
  return { processed: due.length, sent, failed };
}

/** Zähler für Admin-Status/Gesundheit — ohne Inhalte, nur Anzahlen. */
export async function mailQueueStats(): Promise<{ pending: number; sent: number; failed: number }> {
  const all = await listJson<MailJob>(QUEUE_PREFIX);
  return {
    pending: all.filter((j) => j.status === "pending").length,
    sent: all.filter((j) => j.status === "sent").length,
    failed: all.filter((j) => j.status === "failed").length,
  };
}

/** Gesendete Einträge nach 30 Tagen löschen (Job-Lauf). */
export async function cleanupMailQueue(): Promise<number> {
  const all = await listJson<MailJob>(QUEUE_PREFIX);
  const cutoff = Date.now() - SENT_RETENTION_MS;
  let removed = 0;
  for (const job of all) {
    if (job.status === "sent" && job.sentAt && new Date(job.sentAt).getTime() < cutoff) {
      await deleteJson(jobPath(job.id));
      removed += 1;
    }
  }
  return removed;
}
