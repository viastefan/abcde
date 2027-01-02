/**
 * Schaden der Versicherung melden (Stefan, 02.01.2027). Die Leitung hält fest, was passiert ist (was, wann, wo, welche Versicherung),
 * bekommt daraus eine fertige Meldung zum Weiterleiten und führt den Stand: Entwurf, gemeldet, in Prüfung, reguliert, abgelehnt.
 *
 * Die App verschickt nichts an Dritte: die Meldung ist ein Text, den die Leitung selbst teilt (Mail, Portal der Versicherung).
 * Sie ist keine Rechtsauskunft und behauptet nicht, was wem bis wann gemeldet werden muss: das steht im Versicherungsvertrag.
 * Fotos bleiben auf dem Gerät und gehen erst beim Teilen mit; der Vorgang merkt sich nur ihre Zahl.
 * Nichts davon geht an ein Sprachmodell oder einen Konnektor.
 */
import { randomUUID } from "crypto";
import { recordAudit } from "./audit";
import { berlinDateStr } from "./planist";
import { getJson, listJson, putJson } from "./store";
import type { Company, StoredUser } from "./types";

export const CLAIM_KINDS = ["sach", "glas", "schluessel", "person", "fahrzeug", "andere"] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];
export const CLAIM_KIND_LABEL: Record<ClaimKind, string> = {
  sach: "Sachschaden beim Kunden",
  glas: "Glasschaden",
  schluessel: "Schlüssel verloren",
  person: "Person verletzt",
  fahrzeug: "Fahrzeug",
  andere: "Anderer Schaden",
};

export const CLAIM_STATES = ["entwurf", "gemeldet", "pruefung", "reguliert", "abgelehnt"] as const;
export type ClaimState = (typeof CLAIM_STATES)[number];
export const CLAIM_STATE_LABEL: Record<ClaimState, string> = {
  entwurf: "Entwurf",
  gemeldet: "Gemeldet",
  pruefung: "In Prüfung",
  reguliert: "Reguliert",
  abgelehnt: "Abgelehnt",
};

export type Claim = {
  id: string;
  companyId: string;
  kind: ClaimKind;
  what: string;
  /** Schadentag YYYY-MM-DD, Uhrzeit HH:MM freiwillig. */
  day: string;
  time?: string;
  site?: string;
  where?: string;
  /** Wem der Schaden entstanden ist, z. B. der Kunde. */
  harmed?: string;
  /** Geschätzte Höhe in Euro, freiwillig. */
  amount?: number;
  /** Versicherung aus der Liste der Firma (lib/staff.ts) oder frei eingetragen. */
  policyId?: string;
  insurer?: string;
  policyNumber?: string;
  /** Schadennummer, sobald die Versicherung eine vergibt. */
  claimNumber?: string;
  photos?: number;
  status: ClaimState;
  at: string;
  byEmail: string;
  byName: string;
  updatedAt: string;
  history: { at: string; status: ClaimState; byName: string; note?: string }[];
};

export class ClaimError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const path = (cid: string, id: string) => `tmax/claims/${cid}/${id}.json`;
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/[ \t]+/g, " ").slice(0, max) : "");
const okId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,80}$/.test(v);

export async function listClaims(cid: string): Promise<Claim[]> {
  return (await listJson<Claim>(`tmax/claims/${cid}/`)).sort((a, b) => b.at.localeCompare(a.at));
}
export const getClaim = (cid: string, id: string) => (okId(id) ? getJson<Claim>(path(cid, id)) : Promise.resolve(null));

/** Anlegen oder ändern. Ändern geht, solange der Vorgang nicht abgeschlossen ist. */
export async function saveClaim(company: Company, me: StoredUser, raw: Record<string, unknown>, today = berlinDateStr(new Date())): Promise<Claim> {
  const old = okId(raw.id) ? await getClaim(company.id, raw.id) : null;
  if (raw.id && !old) throw new ClaimError("Diesen Vorgang gibt es nicht mehr.", 404);
  if (old && (old.status === "reguliert" || old.status === "abgelehnt")) throw new ClaimError("Der Vorgang ist abgeschlossen und bleibt, wie er ist.", 409);
  const what = txt(raw.what, 1200), day = txt(raw.day, 10), time = txt(raw.time, 5);
  if (what.length < 5) throw new ClaimError("Schreib kurz, was passiert ist.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T12:00:00Z`))) throw new ClaimError("Wann ist es passiert?");
  if (day > today) throw new ClaimError("Der Schadentag liegt in der Zukunft.");
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new ClaimError("Bitte prüfe die Uhrzeit.");
  const kind = CLAIM_KINDS.includes(raw.kind as ClaimKind) ? (raw.kind as ClaimKind) : "andere";
  const amountRaw = typeof raw.amount === "string" ? Number(raw.amount.replace(/\./g, "").replace(",", ".")) : typeof raw.amount === "number" ? raw.amount : NaN;
  const amount = Number.isFinite(amountRaw) && amountRaw > 0 && amountRaw < 100_000_000 ? Math.round(amountRaw * 100) / 100 : undefined;
  const photos = typeof raw.photos === "number" && raw.photos > 0 ? Math.min(20, Math.round(raw.photos)) : undefined;
  const site = txt(raw.site, 120), where = txt(raw.where, 160), harmed = txt(raw.harmed, 160), insurer = txt(raw.insurer, 80), policyNumber = txt(raw.policyNumber, 40), policyId = txt(raw.policyId, 40);
  const at = new Date().toISOString();
  const next: Claim = {
    id: old?.id || randomUUID(), companyId: company.id, kind, what, day, ...(time ? { time } : {}),
    ...(site ? { site } : {}), ...(where ? { where } : {}), ...(harmed ? { harmed } : {}), ...(amount ? { amount } : {}),
    ...(policyId ? { policyId } : {}), ...(insurer ? { insurer } : {}), ...(policyNumber ? { policyNumber } : {}),
    ...(old?.claimNumber ? { claimNumber: old.claimNumber } : {}), ...(photos ? { photos } : old?.photos ? { photos: old.photos } : {}),
    status: old?.status || "entwurf", at: old?.at || at, byEmail: old?.byEmail || me.email.toLowerCase(), byName: old?.byName || me.name, updatedAt: at,
    history: old?.history || [{ at, status: "entwurf", byName: me.name }],
  };
  await putJson(path(company.id, next.id), next);
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, companyId: company.id, action: "staff.firm", summary: old ? "Schadenmeldung geändert." : `Schadenmeldung angelegt: ${CLAIM_KIND_LABEL[kind]}.` });
  return next;
}

/** Stand setzen, mit Datum, wer es war und einer kurzen Notiz. */
export async function setClaimState(company: Company, me: StoredUser, raw: Record<string, unknown>): Promise<Claim> {
  const cur = okId(raw.id) ? await getClaim(company.id, raw.id) : null;
  if (!cur) throw new ClaimError("Diesen Vorgang gibt es nicht mehr.", 404);
  const status = CLAIM_STATES.includes(raw.status as ClaimState) ? (raw.status as ClaimState) : null;
  if (!status) throw new ClaimError("Welcher Stand?");
  const note = txt(raw.note, 300), claimNumber = txt(raw.claimNumber, 40), at = new Date().toISOString();
  const next: Claim = {
    ...cur, status, updatedAt: at, ...(claimNumber ? { claimNumber } : {}),
    history: [...cur.history, { at, status, byName: me.name, ...(note ? { note } : {}) }].slice(-40),
  };
  await putJson(path(company.id, cur.id), next);
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, companyId: company.id, action: "staff.firm", summary: `Schadenmeldung: ${CLAIM_STATE_LABEL[status]}.` });
  return next;
}

const dayDe = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

/** Die fertige Meldung als Text: zum Teilen, Kopieren, Einfügen ins Portal der Versicherung. Feste Zeilen, kein Sprachmodell. */
export function claimReport(company: Pick<Company, "name">, c: Claim, firm?: { betriebsnummer?: string }): string {
  const rows: [string, string | undefined][] = [
    ["Versicherungsnehmer", company.name],
    ["Versicherung", c.insurer],
    ["Vertragsnummer", c.policyNumber],
    ["Schadennummer", c.claimNumber],
    ["Art des Schadens", CLAIM_KIND_LABEL[c.kind]],
    ["Schadentag", `${dayDe(c.day)}${c.time ? `, ${c.time} Uhr` : ""}`],
    ["Schadenort", [c.site, c.where].filter(Boolean).join(", ") || undefined],
    ["Geschädigt", c.harmed],
    ["Geschätzte Höhe", c.amount ? euro(c.amount) : undefined],
    ["Fotos", c.photos ? `${c.photos} ${c.photos === 1 ? "Foto liegt" : "Fotos liegen"} bei` : undefined],
    ["Gemeldet von", c.byName],
    ["Betriebsnummer", c.kind === "person" ? firm?.betriebsnummer || undefined : undefined],
  ];
  const head = rows.filter((r): r is [string, string] => Boolean(r[1])).map(([k, v]) => `${k}: ${v}`).join("\n");
  return `Schadenmeldung\n\n${head}\n\nWas ist passiert:\n${c.what}\n\nErstellt am ${dayDe(berlinDateStr(new Date()))} mit Stundello. Bitte vor dem Absenden prüfen.`;
}
