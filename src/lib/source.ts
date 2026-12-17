/**
 * Herkunft des Besuchs (Lead-Messung — gleiches Muster wie forma-si.de
 * und Myulo, an Stundellos Datenmodell angepasst): Verweis-Adresse, erste
 * aufgerufene Seite und Kampagnen-Parameter werden einmal beim ersten
 * Laden im Browser erfasst (nur im Arbeitsspeicher — kein Cookie, kein
 * Browser-Speicher) und bei der Registrierung sowie beim Einladungs-
 * Beitritt mitgeschickt. Serverseitig wird jede Angabe bereinigt
 * (Längen-Kappen, nur Zeichenketten), bevor sie am Konto bzw. am
 * Beitritt landet. Ohne Angaben bleibt die Herkunft ehrlich leer
 * („direkt / unbekannt").
 */
import type { Source } from "./types";

export type { Source };

const CAPS = { referrer: 200, landing: 200, utm_source: 80, utm_medium: 80, utm_campaign: 120, cta: 40 } as const;

const EMPTY: Source = { referrer: "", landing: "", utm_source: "", utm_medium: "", utm_campaign: "" };

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  // Steuerzeichen raus, Rest auf die Kappe kürzen — Herkunfts-Angaben
  // sind Anzeige-Daten, keine Eingaben, denen man trauen müsste.
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

/** Eingehende Herkunfts-Angabe bereinigen; leer/ungültig → undefined. */
export function sanitizeSource(input: unknown): Source | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Record<string, unknown>;
  const source: Source = {
    referrer: clean(raw.referrer, CAPS.referrer),
    landing: clean(raw.landing, CAPS.landing),
    utm_source: clean(raw.utm_source, CAPS.utm_source),
    utm_medium: clean(raw.utm_medium, CAPS.utm_medium),
    utm_campaign: clean(raw.utm_campaign, CAPS.utm_campaign),
  };
  const cta = clean(raw.cta, CAPS.cta).replace(/[^a-z0-9-]/gi, "");
  if (cta) source.cta = cta;
  return Object.values(source).some(Boolean) ? source : undefined;
}

/** Steht in der Herkunft irgendeine Angabe? */
export function hasSource(source: Source | null | undefined): source is Source {
  return Boolean(source && Object.values(source).some(Boolean));
}

/**
 * Kurze Anzeige-Form für den Admin-Bereich, z. B.
 * „instagram.com · Kampagne: weihnachten". Leer, wenn nichts vorliegt.
 */
export function sourceLabel(source: Source | null | undefined): string {
  if (!hasSource(source)) return "";
  const parts: string[] = [];
  if (source.referrer) parts.push(source.referrer);
  else if (source.utm_source) parts.push(source.utm_source);
  if (source.utm_campaign) parts.push(`Kampagne: ${source.utm_campaign}`);
  else if (source.utm_medium) parts.push(source.utm_medium);
  if (source.cta) parts.push(`über ${source.cta}`);
  return parts.join(" · ");
}

/* ── Browser-Erfassung (nur clientseitig aufrufen) ───────────────────── */

let first: Source | null = null;

/**
 * Herkunft einmal beim ersten Laden erfassen und nur im Arbeitsspeicher
 * halten: Verweis (nur fremde Hosts), Einstiegsseite inkl. Query und die
 * UTM-Parameter; gclid/fbclid werden als google-ads/meta gedeutet.
 */
export function captureSource(): Source {
  if (first || typeof window === "undefined") return first ?? { ...EMPTY };
  const q = new URLSearchParams(window.location.search);
  let ref = "";
  try {
    const u = new URL(document.referrer);
    if (u.hostname !== window.location.hostname) ref = u.hostname + (u.pathname.length > 1 ? u.pathname : "");
  } catch {
    /* kein Verweis */
  }
  first = {
    referrer: ref.slice(0, CAPS.referrer),
    landing: (window.location.pathname + window.location.search).slice(0, CAPS.landing),
    utm_source: (q.get("utm_source") ?? (q.get("gclid") ? "google-ads" : q.get("fbclid") ? "meta" : "")).slice(0, CAPS.utm_source),
    utm_medium: (q.get("utm_medium") ?? "").slice(0, CAPS.utm_medium),
    utm_campaign: (q.get("utm_campaign") ?? "").slice(0, CAPS.utm_campaign),
  };
  return first;
}

/**
 * Herkunft plus der Website-Knopf, der in die Registrierung führte
 * (?von=preise, ?von=start …). Die erste Erfassung bleibt unverändert;
 * `cta` wird beim Absenden aus der aktuellen Adresse ergänzt — so ist
 * am Konto sichtbar, welche Seite den Kunden gebracht hat.
 */
export function captureSourceWithCta(): Source {
  const base = captureSource();
  if (typeof window === "undefined") return base;
  const von = new URLSearchParams(window.location.search).get("von");
  const cta = (von || "").replace(/[^a-z0-9-]/gi, "").slice(0, CAPS.cta);
  return cta ? { ...base, cta } : base;
}

/**
 * Herkunft als kompakte Query-Parameter (für die Social-Login-Links —
 * der OAuth-Start übernimmt sie ins State-Cookie, weil der Browser die
 * Erfassung über die Anbieter-Weiterleitung verliert).
 */
export function sourceQueryString(source: Source = captureSource()): string {
  const p = new URLSearchParams();
  if (source.referrer) p.set("ref", source.referrer);
  if (source.landing) p.set("land", source.landing);
  if (source.utm_source) p.set("us", source.utm_source);
  if (source.utm_medium) p.set("um", source.utm_medium);
  if (source.utm_campaign) p.set("uc", source.utm_campaign);
  if (source.cta) p.set("cta", source.cta);
  return p.toString();
}

/** Herkunft aus den kompakten Query-Parametern lesen (OAuth-Start). */
export function sourceFromQuery(params: URLSearchParams): Source | undefined {
  return sanitizeSource({
    referrer: params.get("ref") ?? "",
    landing: params.get("land") ?? "",
    utm_source: params.get("us") ?? "",
    utm_medium: params.get("um") ?? "",
    utm_campaign: params.get("uc") ?? "",
    cta: params.get("cta") ?? "",
  });
}

/* ── Transport durchs OAuth-State-Cookie (nur serverseitig) ──────────── */

/** Herkunft platzsparend ins State-Cookie packen (base64url-JSON). */
export function encodeSource(source: Source): string {
  return Buffer.from(JSON.stringify(source), "utf8").toString("base64url");
}

/** Herkunft aus dem State-Cookie lesen — kaputt/leer → undefined. */
export function decodeSource(value: string | undefined): Source | undefined {
  if (!value) return undefined;
  try {
    return sanitizeSource(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
  } catch {
    return undefined;
  }
}
