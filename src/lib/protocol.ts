/**
 * Prüfprotokoll mit Prüfsummen-Kette (Bündel 13, Prüfsicherheit):
 * Jeder Protokoll-Eintrag (Schicht-Start/-Stopp, Unterschrift,
 * Zeit-Freigabe, Änderung, Export, KI-Aktion, Ausgabe …) trägt eine
 * Prüfsumme (SHA-256), in die die Prüfsumme des VORHERIGEN Eintrags
 * einfließt. Wer einen alten Eintrag nachträglich verändert, bricht
 * die Kette ab genau dieser Stelle — verifyProtocol() rechnet die
 * ganze Kette nach und meldet die Bruchstelle. Das ist bewusst eine
 * Prüfsummen-Kette, keine Blockchain und kein Zertifikat: Sie macht
 * Änderungen NACHWEISBAR, sie verhindert sie nicht technisch.
 *
 * Geltungsbereich ist die Firma (scopeId = companyId); Konten ohne
 * Firma laufen unter „solo:<email>". Die Kette wächst über
 * recordProtocol() — Schreibfehler im Protokoll dürfen den eigentlichen
 * Vorgang nie blockieren, darum schlucken die Aufrufer Fehler bewusst
 * (die Lücke wäre bei der nächsten Prüfung als fehlender Anschluss
 * sichtbar, nicht versteckt).
 */
import { createHash } from "crypto";
import { findUser } from "./auth";
import { companyOfUser } from "./company";
import { getJson, listJson, putJson, updateJson } from "./store";
import type { Shift, StoredUser } from "./types";

export type ProtocolKind =
  | "shift.start"
  | "shift.stop"
  | "shift.sign"
  | "shift.signEmployee"
  | "shift.edit"
  | "shift.delete"
  // Alles, was eine Schicht sonst noch verändert (31.12.2026, vorher ohne Eintrag in der Kette)
  | "shift.pause"
  | "shift.resume"
  | "shift.drive"
  | "shift.note" // Foto oder Notiz festgehalten bzw. entfernt
  | "shift.closeout"
  | "time.decide"
  | "mcp.call"
  | "mcp.wartet" // eigene KI möchte etwas eintragen, wartet auf Freigabe
  | "mcp.freigegeben" // von der Person freigegeben und eingetragen
  | "connector.mode" // Einträge über die eigene KI: sofort oder erst nach Freigabe
  | "report.create"
  | "export.tax"
  | "export.payroll"
  | "export.times"
  | "export.staff"
  | "expense.create"
  | "expense.update"
  | "expense.delete"
  | "expense.scan"
  | "connector.token.create"
  | "connector.token.revoke"
  | "connector.byok.set"
  | "connector.byok.delete"
  // Paket ki (13.12.2026)
  | "ai.plan.confirm"
  | "plan.release"
  | "note.create"
  | "note.edit"
  | "note.delete"
  | "note.hide"
  | "note.resolve"
  | "incident.create"
  | "incident.status"
  // Löhne (14.12.2026)
  | "wage.approve"
  | "wage.paid"
  | "wage.revoke"
  | "employment.offer"
  | "employment.manual"
  | "employment.sign"
  // Vertragsänderungen und Prüfung (16.12.2026)
  | "employment.change"
  | "employment.change.accept"
  | "employment.change.decline"
  | "employment.change.withdraw"
  | "agreement.send"
  | "agreement.sign"
  | "agreement.change"
  | "agreement.close"
  | "shift.check"
  | "shift.explain"
  | "shift.late" // Pause oder Weiter ohne Netz getippt und nachgereicht (lib/shift-offline)
  | "shift.missed" // nicht angetreten: Entscheidung der Leitung oder „komme später" der Person (lib/ausfall)
  | "time.answer"
  | "wage.receipt"
  // Alles, was Wege über lib/logged.ts melden; refType = Bereich.
  | "log";

export type ProtocolEntry = {
  id: string;
  scopeId: string;
  seq: number;
  at: string; // ISO
  kind: ProtocolKind;
  actorEmail: string;
  actorName?: string;
  summary: string;
  refType?: string;
  refId?: string;
  /** Prüfsumme des verknüpften Datensatzes im Moment des Eintrags. */
  digest?: string;
  prev: string;
  checksum: string;
};

/** Die Firmen-Garantie — als Produkt-Versprechen formuliert (Eigenschaft des Systems, kein Behörden-Zertifikat). */
export const GARANTIE_LINE =
  "Unsere Garantie: Dein Arbeitsprotokoll ist fälschungssicher — jede nachträgliche Änderung bleibt für immer sichtbar.";

/** Prüfvermerk für Exporte (Lohn/Steuer/Berichte). */
export const PRUEF_NOTICE =
  "Alle Zeiten sind in Stundello mit genauer Uhrzeit, Start-Ort und Änderungshistorie in einer Prüfsummen-Kette protokolliert; nachträgliche Änderungen bleiben nachweisbar.";

const enc = (value: string) => encodeURIComponent(value);
const entryPath = (scopeId: string, seq: number) =>
  `tmax/protocol/${enc(scopeId)}/${String(seq).padStart(8, "0")}.json`;
const headPath = (scopeId: string) => `tmax/protocol/${enc(scopeId)}/head.json`;
const scopePrefix = (scopeId: string) => `tmax/protocol/${enc(scopeId)}/`;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const genesis = (scopeId: string) => sha256(`schifta-protokoll-start:${scopeId}`);

function coreString(e: Omit<ProtocolEntry, "checksum">): string {
  return [
    e.scopeId,
    e.seq,
    e.at,
    e.kind,
    e.actorEmail,
    e.summary,
    e.refType || "",
    e.refId || "",
    e.digest || "",
  ].join("|");
}

/** Stabiler JSON-Abdruck eines Datensatzes (Schlüssel sortiert) → Prüfsumme. */
export function recordDigest(value: unknown): string {
  const stable = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(stable);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .filter(([, val]) => val !== undefined)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, val]) => [k, stable(val)]),
      );
    }
    return v;
  };
  return sha256(JSON.stringify(stable(value)));
}

export const shortChecksum = (checksum: string) => checksum.slice(0, 12);

/** Geltungsbereich einer Person: ihre Firma, sonst ihr Solo-Bereich. */
export async function protocolScopeForUser(user: StoredUser): Promise<string> {
  const company = await companyOfUser(user);
  return company ? company.id : `solo:${user.email.toLowerCase()}`;
}

/** Kopf der Kette. `last` trägt den jüngsten Eintrag ganz: bricht der Server zwischen Kopf und Datei ab, geht nichts verloren. */
type Head = { seq: number; checksum: string; last?: ProtocolEntry };

/**
 * Eintrag an die Kette hängen. Erst gewinnt der Kopf (updateJson, einer nach
 * dem anderen), DANN wird die Datei geschrieben. Bis 31.12.2026 war es
 * andersherum: Schrieben zwei Server-Instanzen gleichzeitig, lag unter der
 * Nummer am Ende der Eintrag des Verlierers und die Kette galt als
 * unterbrochen, obwohl niemand etwas verändert hatte.
 */
export async function recordProtocol(
  scopeId: string,
  input: {
    kind: ProtocolKind;
    actorEmail: string;
    actorName?: string;
    summary: string;
    refType?: string;
    refId?: string;
    digest?: string;
  },
): Promise<ProtocolEntry> {
  const at = new Date().toISOString();
  let entry: ProtocolEntry | null = null;
  let before: ProtocolEntry | undefined;
  await updateJson<Head>(headPath(scopeId), (cur) => {
    const seq = (cur?.seq || 0) + 1;
    const prev = cur?.checksum || genesis(scopeId);
    const core: Omit<ProtocolEntry, "checksum"> = {
      id: `${scopeId}:${seq}`,
      scopeId,
      seq,
      at,
      kind: input.kind,
      actorEmail: input.actorEmail.toLowerCase(),
      actorName: input.actorName,
      summary: input.summary,
      refType: input.refType,
      refId: input.refId,
      digest: input.digest,
      prev,
    };
    const checksum = sha256(`${prev}|${coreString(core)}`);
    entry = { ...core, checksum };
    before = cur?.last;
    return { seq, checksum, last: entry };
  });
  if (!entry) throw new Error("Protokoll-Eintrag konnte nicht geschrieben werden.");
  const made: ProtocolEntry = entry;
  await putJson(entryPath(scopeId, made.seq), made);
  // Der Vorgänger wurde beim Schreiben unterbrochen? Dann holt ihn der nächste Eintrag aus dem Kopf nach.
  if (before && !(await getJson(entryPath(scopeId, before.seq)))) await putJson(entryPath(scopeId, before.seq), before);
  return made;
}

/** Echte Einträge — die Kopf-Datei (head.json) trägt seq/checksum, ist aber kein Eintrag. */
function onlyEntries(all: ProtocolEntry[]): ProtocolEntry[] {
  const list = all.filter(
    (e) => typeof e.seq === "number" && typeof e.prev === "string" && typeof e.kind === "string",
  );
  const last = headOf(all)?.last;
  return last && !list.some((e) => e.seq === last.seq) ? [...list, last] : list;
}
const headOf = (all: unknown[]) => (all as (Partial<ProtocolEntry> & Partial<Head>)[]).find((e) => typeof e.seq === "number" && typeof e.checksum === "string" && !e.kind) as Head | undefined;

export async function listProtocol(scopeId: string, limit = 100): Promise<ProtocolEntry[]> {
  const all = await listJson<ProtocolEntry>(scopePrefix(scopeId));
  return onlyEntries(all)
    .sort((a, b) => b.seq - a.seq)
    .slice(0, limit);
}

export type ProtocolVerification = {
  valid: boolean;
  count: number;
  /** Zeitpunkt des ersten Eintrags — „lückenlos seit …". */
  since: string | null;
  brokenSeq?: number;
  /** Was nicht stimmt: davor fehlt etwas, oder der Eintrag selbst wurde geändert. */
  broken?: "luecke" | "inhalt";
  reason?: string;
};

/** Die ganze Kette nachrechnen — Bruchstelle wird konkret benannt. */
export async function verifyProtocol(scopeId: string): Promise<ProtocolVerification> {
  const first = await verifyOnce(scopeId);
  if (first.valid) return first;
  // Wird gerade geschrieben, kann ein Eintrag einen Augenblick fehlen: erst der zweite Blick zählt.
  await new Promise((r) => setTimeout(r, 300));
  return verifyOnce(scopeId);
}

async function verifyOnce(scopeId: string): Promise<ProtocolVerification> {
  const all = await listJson<ProtocolEntry>(scopePrefix(scopeId));
  const entries = onlyEntries(all).sort((a, b) => a.seq - b.seq);
  let prev = genesis(scopeId);
  for (const e of entries) {
    if (e.prev !== prev) {
      return {
        valid: false,
        count: entries.length,
        since: entries[0]?.at || null,
        brokenSeq: e.seq,
        broken: "luecke",
        reason: "Der Anschluss an den vorherigen Eintrag fehlt — ein Eintrag wurde entfernt oder umgeordnet.",
      };
    }
    if (sha256(`${prev}|${coreString(e)}`) !== e.checksum) {
      return {
        valid: false,
        count: entries.length,
        since: entries[0]?.at || null,
        brokenSeq: e.seq,
        broken: "inhalt",
        reason: "Die Prüfsumme dieses Eintrags stimmt nicht mehr — sein Inhalt wurde nachträglich verändert.",
      };
    }
    prev = e.checksum;
  }
  // Fehlt etwas am ENDE, stimmt jeder übrige Anschluss: das sieht nur der Vergleich mit dem Kopf.
  const head = headOf(all), top = entries[entries.length - 1]?.seq || 0;
  if (head && head.seq > top) {
    return { valid: false, count: entries.length, since: entries[0]?.at || null, brokenSeq: top + 1, reason: "Am Ende der Kette fehlen Einträge, sie wurden entfernt." };
  }
  return { valid: true, count: entries.length, since: entries[0]?.at || null };
}

/**
 * Schicht-Ereignis in die Kette schreiben (Start, Stopp, Unterschrift,
 * Änderung, Löschung, Freigabe). Fehler werden bewusst geschluckt —
 * das Protokoll darf den Start-Vorgang nie blockieren.
 */
export async function logShiftEvent(
  actor: { email: string; name: string },
  shift: Shift,
  kind: ProtocolKind,
  summary: string,
): Promise<ProtocolEntry | null> {
  try {
    const me = await findUser(actor.email);
    if (!me) return null;
    // Mehrere Arbeitgeber: Der Eintrag gehört in die Kette der Firma dieser Schicht.
    const scopeId = shift.companyId || (await protocolScopeForUser(me));
    return await recordProtocol(scopeId, {
      kind,
      actorEmail: actor.email,
      actorName: actor.name,
      summary,
      refType: "shift",
      refId: shift.id,
      digest: recordDigest(shift),
    });
  } catch {
    /* Protokoll-Fehler blockiert nie den Fachvorgang. */
    return null;
  }
}

/** Was die Person zum Nachprüfen sieht: laufende Nummer und kurze Prüfsumme. */
export const sealOf = (e: ProtocolEntry | null) => (e ? { seal: { no: e.seq, checksum: shortChecksum(e.checksum), at: e.at } } : {});

export type ShiftChain = "ok" | "abweichung" | "ohne-eintrag";
/**
 * Passt die Schicht noch zu ihrem jüngsten Eintrag in der Kette? Jeder Weg, der eine Schicht ändert, schreibt ihren Abdruck mit.
 * „abweichung" heißt: danach hat jemand am Datensatz etwas geändert, ohne dass es in der Kette steht. Schichten von vor dem
 * 31.12.2026 können abweichen, weil Fahrzeit, Abschluss und Freigabe eines Nachtrags damals noch nicht mitgeschrieben wurden.
 */
export function shiftChain(entries: ProtocolEntry[], shift: Shift): ShiftChain {
  let last: ProtocolEntry | undefined;
  for (const e of entries) if (e.refType === "shift" && e.refId === shift.id && e.digest && (!last || e.seq > last.seq)) last = e;
  return !last ? "ohne-eintrag" : last.digest === recordDigest(shift) ? "ok" : "abweichung";
}
