import { createHash, verify as check, X509Certificate } from "crypto";
import { recordAudit } from "./audit";
import { liveSub } from "./billing";
import { companyById, saveCompanyTarif } from "./company";
import { getJson, putJson } from "./store";
import type { TarifId } from "./tarif";
import type { Company } from "./types";

/**
 * Tarif über den App Store (Stefan, 31.12.2026, 12:04: „dass man die dort im Chat gleich buchen könnte, so über den App Store, da eine
 * Logik dahinter einbauen").
 *
 * So läuft es: Die App kauft mit StoreKit 2 und schickt den von Apple unterschriebenen Kauf hierher (`POST /api/company/appstore`). Der
 * Server prüft Kette, Unterschrift, App und Firma selbst und schaltet dann die ganze Firma frei. Verlängert, gekündigt oder erstattet
 * meldet Apple an `POST /api/billing/appstore`. Bleibt eine Meldung aus, endet der Tarif drei Tage nach dem bezahlten Zeitraum.
 *
 * Der App Store kennt keinen Preis je Mitarbeiter. Deshalb gibt es Größen: „bis 5 Mitarbeitende". Welche es wirklich gibt und was sie
 * kosten, legt Stefan in App Store Connect an; angeboten wird nur, was dort steht. Produkte und Weg: docs/app-store-tarife.md.
 */
export const APP_BUNDLE = "de.stundello.app";
export const APP_GROESSEN: Record<"team" | "ultra", number[]> = { team: [3, 5, 10, 15, 20, 30, 50, 100], ultra: [10, 15, 20, 30, 50, 100] };
/** So lange gilt der Tarif nach dem bezahlten Zeitraum weiter, falls Apple noch versucht abzubuchen. */
export const APP_KULANZ_MS = 3 * 86_400_000;

/** Fingerabdruck von „Apple Root CA - G3" (support.apple.com, Liste der Stammzertifikate, geprüft 31.12.2026). */
const APPLE_ROOT = "63343ABFB89A6A03EBB57E9B3F5FA7BE7C4F5C756F3017B3A8C488C3653E9179";
/** Merkmale der Zertifikate, mit denen Apple Käufe unterschreibt (1.2.840.113635.100.6.11.1 und .6.2.1). */
const LEAF_MARK = Buffer.from("060a2a864886f7636406" + "0b01", "hex");
const MIDDLE_MARK = Buffer.from("060a2a864886f7636406" + "0201", "hex");

export type AppInterval = "month" | "year";
export const appProdukt = (tarif: "team" | "ultra", bis: number, interval: AppInterval) => `de.stundello.${tarif === "team" ? "plus" : "ultra"}.${bis}.${interval === "year" ? "jahr" : "monat"}`;
export function produktVon(id: string): { tarif: "team" | "ultra"; bis: number; interval: AppInterval } | null {
  const m = /^de\.stundello\.(plus|ultra)\.(\d{1,4})\.(monat|jahr)$/.exec(id);
  return m ? { tarif: m[1] === "plus" ? "team" : "ultra", bis: Number(m[2]), interval: m[3] === "jahr" ? "year" : "month" } : null;
}

/** Kennzeichen der Firma, das die App beim Kauf mitgibt: so zählt ein Kauf nur für die Firma, für die er gemacht wurde. */
export function firmaToken(companyId: string): string {
  const h = createHash("sha256").update(`stundello-appstore:${companyId}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Was die App zum Kaufen braucht: die passende Größe je Tarif und Zeitraum. */
export function appRegal(company: Company, mitarbeiter: number) {
  const of = (tarif: "team" | "ultra", interval: AppInterval) => {
    const bis = APP_GROESSEN[tarif].find((n) => n >= mitarbeiter);
    return bis ? { id: appProdukt(tarif, bis, interval), bis } : null;
  };
  return {
    token: firmaToken(company.id),
    month: { team: of("team", "month"), ultra: of("ultra", "month") },
    year: { team: of("team", "year"), ultra: of("ultra", "year") },
    aktiv: appAktiv(company) ? { produkt: company.appstore!.productId, bis: company.appstore!.seats, ende: company.appstore!.expiresAt } : null,
  };
}

export const appAktiv = (company: Pick<Company, "appstore">, now = Date.now()) => Boolean(company.appstore && !company.appstore.ended && Date.parse(company.appstore.expiresAt) + APP_KULANZ_MS > now);

/**
 * Prüft einen von Apple unterschriebenen Text (JWS) und gibt den Inhalt zurück, sonst null. `root` ist nur für die Prüfung mit eigener Kette
 * offen (scripts/appstore-check.ts), im Betrieb gilt immer Apples Stamm.
 */
export function appleInhalt<T = Record<string, unknown>>(jws: unknown, root = APPLE_ROOT): T | null {
  try {
    if (typeof jws !== "string" || jws.length > 60_000) return null;
    const [head, body, sig, rest] = jws.split(".");
    if (!head || !body || !sig || rest !== undefined) return null;
    const h = JSON.parse(Buffer.from(head, "base64url").toString("utf8")) as { alg?: string; x5c?: string[] };
    if (h.alg !== "ES256" || !Array.isArray(h.x5c) || h.x5c.length !== 3) return null;
    const [leaf, middle, top] = h.x5c.map((c) => new X509Certificate(Buffer.from(c, "base64")));
    if (top.fingerprint256.replace(/:/g, "") !== root) return null;
    if (!top.verify(top.publicKey) || !middle.verify(top.publicKey) || !leaf.verify(middle.publicKey)) return null;
    if (!middle.checkIssued(top) || !leaf.checkIssued(middle)) return null;
    if (!leaf.raw.includes(LEAF_MARK) || !middle.raw.includes(MIDDLE_MARK)) return null;
    if (!check("sha256", Buffer.from(`${head}.${body}`), { key: leaf.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url"))) return null;
    const inhalt = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T & { signedDate?: number };
    // Gültig muss die Kette an dem Tag gewesen sein, an dem Apple unterschrieben hat: alte Käufe bleiben so prüfbar.
    const at = Number(inhalt.signedDate) || Date.now();
    if (at > Date.now() + 5 * 60_000) return null;
    for (const c of [leaf, middle, top]) if (Date.parse(c.validFrom) > at || Date.parse(c.validTo) < at) return null;
    return inhalt;
  } catch {
    return null;
  }
}

export type AppKauf = {
  bundleId?: string; productId?: string; transactionId?: string; originalTransactionId?: string; expiresDate?: number; revocationDate?: number;
  appAccountToken?: string; environment?: string; isUpgraded?: boolean; signedDate?: number;
};

export type KaufUrteil = { ok: true; next: NonNullable<Company["appstore"]>; tarif: TarifId } | { ok: false; why: "fremd" | "produkt" | "abgelaufen" | "alt" };

/** Was ein geprüfter Kauf für diese Firma bedeutet. Ohne Zugriff auf Daten, damit es sich prüfen lässt. */
export function urteil(company: Company, k: AppKauf, now = Date.now()): KaufUrteil {
  const p = produktVon(k.productId || "");
  if (k.bundleId !== APP_BUNDLE || !k.originalTransactionId || (k.appAccountToken || "").toLowerCase() !== firmaToken(company.id)) return { ok: false, why: "fremd" };
  if (!p || !k.expiresDate) return { ok: false, why: "produkt" };
  const had = company.appstore;
  // Beim Wechsel von Plus auf Ultra bleibt der alte Kauf im Beleg stehen: er zählt nicht mehr.
  if (k.isUpgraded) return { ok: false, why: "alt" };
  if (had && had.originalTransactionId === k.originalTransactionId && !k.revocationDate && k.expiresDate < Date.parse(had.expiresAt)) return { ok: false, why: "alt" };
  const next = {
    originalTransactionId: k.originalTransactionId, productId: k.productId!, interval: p.interval, seats: p.bis,
    expiresAt: new Date(k.expiresDate).toISOString(), environment: k.environment || "Production", updatedAt: new Date(now).toISOString(),
  };
  if (k.revocationDate || k.expiresDate + APP_KULANZ_MS <= now) return { ok: false, why: "abgelaufen" };
  return { ok: true, next, tarif: p.tarif };
}

const indexPath = (original: string) => `tmax/appstore/${original.replace(/[^0-9A-Za-z]/g, "")}.json`;

/** Kauf eintragen und die Firma freischalten. */
export async function kaufEintragen(company: Company, k: AppKauf): Promise<KaufUrteil> {
  const u = urteil(company, k);
  if (!u.ok) return u;
  // Schon genau so eingetragen (die App meldet beim Öffnen noch einmal): nichts schreiben, das kostet nur.
  const had = company.appstore;
  if (had && !had.ended && had.productId === u.next.productId && had.expiresAt === u.next.expiresAt && company.tarif === u.tarif) return u;
  await saveCompanyTarif(company, u.tarif, { appstore: u.next });
  if (had?.originalTransactionId !== u.next.originalTransactionId) await putJson(indexPath(u.next.originalTransactionId), { companyId: company.id });
  await recordAudit({
    actorEmail: company.ownerEmail, actorName: company.name, action: "company.tarif", targetEmail: company.ownerEmail,
    summary: `Tarif über den App Store: ${u.tarif === "ultra" ? "Ultra" : "Plus"}, bis ${u.next.seats} Mitarbeitende (Firma ${company.name})`,
  });
  return u;
}

/** Das App-Store-Abo ist zu Ende: zurück auf Free, außer es läuft inzwischen eines über Stripe. */
export async function appEnde(company: Company, now = Date.now()): Promise<boolean> {
  if (!company.appstore || company.appstore.ended || company.demo) return false;
  const ended = { ...company.appstore, ended: new Date(now).toISOString() };
  await saveCompanyTarif(company, liveSub(company) ? company.tarif || "free" : "free", { appstore: ended });
  return true;
}

/** Meldung von Apple (App Store Server Notifications, Version 2). */
export async function appleMeldung(signedPayload: unknown): Promise<"ungültig" | "ohne Firma" | "ok"> {
  const n = appleInhalt<{ notificationType?: string; data?: { bundleId?: string; signedTransactionInfo?: string } }>(signedPayload);
  if (!n) return "ungültig";
  const k = n.data?.signedTransactionInfo ? appleInhalt<AppKauf>(n.data.signedTransactionInfo) : null;
  if (!k?.originalTransactionId || n.data?.bundleId !== APP_BUNDLE) return "ohne Firma";
  const at = await getJson<{ companyId?: string }>(indexPath(k.originalTransactionId));
  const company = at?.companyId ? await companyById(at.companyId) : null;
  if (!company) return "ohne Firma";
  if (["EXPIRED", "REFUND", "REVOKE", "GRACE_PERIOD_EXPIRED"].includes(n.notificationType || "")) {
    if (company.appstore?.originalTransactionId === k.originalTransactionId) await appEnde(company);
    return "ok";
  }
  await kaufEintragen(company, k);
  return "ok";
}
