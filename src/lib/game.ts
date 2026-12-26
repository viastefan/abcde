/**
 * Belohnungs-System (Stefan 11.12.2026, ausgebaut 13.12.2026).
 *
 * Gesetze:
 *  - Punkte gibt es NUR für echte, serverseitig geprüfte Ereignisse
 *    (Schicht abgeschlossen, pünktlich, Checkliste vollständig, gute
 *    Kontrolle, Bewertung einer abgenommenen Aufgabe, eingesprungen, Lob vom Kunden, Hilfe fürs Team:
 *    Schaden mit Foto, Übergabe-Notiz, Materialbedarf gemeldet).
 *  - Jede Buchung steht einzeln im Konto, idempotent über (Art, Bezug)
 *    und in einer Prüfsummen-Kette (sha256 über die vorige Buchung) —
 *    nachträgliches Ändern oder Löschen fällt auf.
 *  - Keine Abzüge — außer der Korrektur durch den Admin mit Grund (Audit)
 *    und der selbst gewählten, bestätigten Prämie.
 *  - Keine Rangliste, kein Vergleich. Punkte zählen Taten, keine Stunden.
 *  - Punkte verfallen nicht.
 *
 * Daten:
 *   tmax/game/ledger/<companyId>/<email>/<id>.json   Buchungen
 *   tmax/game/head/<companyId>/<email>.json          Ketten-Kopf (seq, hash, Schlüssel)
 *   tmax/game/trophies/<companyId>/<email>.json      erreichte Meilensteine
 *   tmax/game/settings/<companyId>.json              Einstellungen der Firma
 *   tmax/game/rewards/<companyId>/<id>.json          Prämien-Katalog
 *   tmax/game/redemptions/<companyId>/<id>.json      Einlösungen
 */
import { createHash, randomUUID } from "crypto";
import { getJson, listJson, putJson, updateJson } from "./store";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

/** Arten, deren Punkte der Admin einstellt (echte Ereignisse). */
export const EVENT_KINDS = [
  "schicht",
  "puenktlich",
  "checkliste",
  "kontrolle",
  "eingesprungen",
  "kunde",
  "schaden",
  "uebergabe",
  "material",
  "rundgang",
  "bewertung",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export type CoinKind =
  | EventKind
  | "korrektur"
  | "praemie"
  | "praemie-rueck"
  // Alt-Buchungen (vor 13.12.2026) bleiben lesbar:
  | "aufgabe"
  | "woche"
  | "historie"
  // Bereichs-Sheet: Problem gelöst, Bereich mit Nachweis-Foto erledigt.
  | "problem"
  | "nachweis";

export const KIND_LABEL: Record<EventKind, string> = {
  schicht: "Schicht abgeschlossen",
  puenktlich: "Pünktlich gestartet",
  checkliste: "Checkliste vollständig",
  kontrolle: "Gute Kontrolle",
  eingesprungen: "Eingesprungen",
  kunde: "Lob vom Kunden",
  schaden: "Schaden mit Foto gemeldet",
  uebergabe: "Übergabe-Notiz geschrieben",
  material: "Materialbedarf gemeldet",
  rundgang: "Rundgang dokumentiert",
  bewertung: "Aufgabe abgenommen, bei 5 Sternen",
};

export type CoinEntry = {
  id: string;
  companyId: string;
  userEmail: string;
  kind: CoinKind;
  coins: number;
  reason: string;
  refId?: string;
  at: string;
  /** Laufende Nummer in der Kette (ab 13.12.2026). */
  seq?: number;
  prevHash?: string;
  hash?: string;
  /** Bei Korrekturen: wer korrigiert hat. */
  byEmail?: string;
};

/* ── Einstellungen ─────────────────────────────────────────────── */

export type LevelDef = { at: number; name: string };

export type GameSettings = {
  enabled: boolean;
  points: Record<EventKind, number>;
  levels: LevelDef[];
  /** Anteil erledigter Bereiche, ab dem eine Kontrolle „gut" ist (0.5–1). */
  inspectionMin: number;
  updatedAt?: string;
  updatedBy?: string;
};

export const DEFAULT_POINTS: Record<EventKind, number> = {
  schicht: 10,
  puenktlich: 5,
  checkliste: 8,
  kontrolle: 15,
  eingesprungen: 20,
  kunde: 15,
  schaden: 5,
  uebergabe: 3,
  material: 3,
  rundgang: 12,
  bewertung: 10,
};

/** Anteil der Punkte für eine abgenommene Aufgabe je Sternzahl: 5 Sterne bringen alles, 1 und 2 nichts. Abzüge gibt es nie. */
export const STAR_SHARE: Record<number, number> = { 5: 1, 4: 0.7, 3: 0.4, 2: 0, 1: 0 };

export const DEFAULT_LEVELS: LevelDef[] = [
  { at: 0, name: "Starter" },
  { at: 150, name: "Verlässlich" },
  { at: 400, name: "Stütze des Teams" },
  { at: 900, name: "Objekt-Profi" },
  { at: 1800, name: "Team-Star" },
];

/** Alt-Export für bestehende Aufrufer (Aufgaben, Rundgänge). */
export const COIN_RULES = {
  schicht: DEFAULT_POINTS.schicht,
  puenktlich: DEFAULT_POINTS.puenktlich,
  aufgabe: DEFAULT_POINTS.checkliste,
  rundgang: DEFAULT_POINTS.rundgang,
  /** Problem gelöst (Bereichs-Sheet). */
  problem: 6,
  /** Bereich mit Nachweis-Foto erledigt. */
  nachweis: 2,
} as const;

const settingsPath = (companyId: string) => `tmax/game/settings/${companyId}.json`;

export async function gameSettings(companyId: string): Promise<GameSettings> {
  const raw = await getJson<Partial<GameSettings>>(settingsPath(companyId));
  return normalizeSettings(raw || {});
}

export function normalizeSettings(raw: Partial<GameSettings>): GameSettings {
  const points = { ...DEFAULT_POINTS };
  for (const k of EVENT_KINDS) {
    const v = Number(raw.points?.[k]);
    if (raw.points && k in raw.points && Number.isFinite(v) && v >= 0 && v <= 1000) points[k] = Math.round(v);
  }
  let levels = Array.isArray(raw.levels) ? raw.levels : DEFAULT_LEVELS;
  levels = levels
    .map((l) => ({ at: Math.max(0, Math.round(Number(l.at) || 0)), name: String(l.name || "").trim().slice(0, 40) }))
    .filter((l) => l.name);
  if (levels.length < 2) levels = DEFAULT_LEVELS;
  levels = [...levels].sort((a, b) => a.at - b.at);
  levels[0] = { ...levels[0], at: 0 };
  const min = Number(raw.inspectionMin);
  return {
    enabled: raw.enabled !== false,
    points,
    levels: levels.slice(0, 8),
    inspectionMin: Number.isFinite(min) && min >= 0.5 && min <= 1 ? min : 0.9,
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
  };
}

export async function saveGameSettings(companyId: string, next: Partial<GameSettings>): Promise<GameSettings> {
  const clean = normalizeSettings(next);
  await putJson(settingsPath(companyId), clean);
  return clean;
}

/* ── Pfade ─────────────────────────────────────────────────────── */

export const ledgerPrefix = (companyId: string, email: string) =>
  `tmax/game/ledger/${companyId}/${enc(email)}/`;
export const ledgerPath = (companyId: string, email: string, id: string) =>
  `${ledgerPrefix(companyId, email)}${id}.json`;
const headPath = (companyId: string, email: string) => `tmax/game/head/${companyId}/${enc(email)}.json`;
export const trophyPath = (companyId: string, email: string) =>
  `tmax/game/trophies/${companyId}/${enc(email)}.json`;
export const rewardPrefix = (companyId: string) => `tmax/game/rewards/${companyId}/`;
export const rewardPath = (companyId: string, id: string) => `${rewardPrefix(companyId)}${id}.json`;
export const redemptionPrefix = (companyId: string) => `tmax/game/redemptions/${companyId}/`;
export const redemptionPath = (companyId: string, id: string) =>
  `${redemptionPrefix(companyId)}${id}.json`;

export async function listLedger(companyId: string, email: string): Promise<CoinEntry[]> {
  const all = await listJson<CoinEntry>(ledgerPrefix(companyId, email));
  return all.sort((a, b) => b.at.localeCompare(a.at) || (b.seq || 0) - (a.seq || 0) || b.id.localeCompare(a.id));
}

export function balanceOf(entries: CoinEntry[]): number {
  return entries.reduce((sum, e) => sum + e.coins, 0);
}

/** Verdiente Punkte (fürs Level): Ereignisse + Korrekturen, ohne Prämien. */
export function lifetimeOf(entries: CoinEntry[]): number {
  return entries.reduce((sum, e) => (e.kind === "praemie" || e.kind === "praemie-rueck" ? sum : sum + e.coins), 0);
}

/* ── Prüfsummen-Kette ──────────────────────────────────────────── */

function entryHash(e: CoinEntry, prevHash: string): string {
  const canon = JSON.stringify([e.id, e.companyId, e.userEmail, e.kind, e.coins, e.reason, e.refId || "", e.at, e.seq, prevHash]);
  return createHash("sha256").update(canon).digest("hex");
}

export type ChainCheck = { ok: boolean; checked: number; legacy: number; broken: number };

/** Kette prüfen: jede Buchung mit Prüfsumme muss zu ihrer Vorgängerin passen, ohne Lücke. */
export function verifyLedger(entries: CoinEntry[]): ChainCheck {
  const chained = entries.filter((e) => typeof e.seq === "number" && e.hash).sort((a, b) => a.seq! - b.seq!);
  let prev = "";
  let broken = 0;
  chained.forEach((e, i) => {
    if (e.seq !== i + 1 || e.prevHash !== prev || entryHash(e, prev) !== e.hash) broken++;
    prev = e.hash!;
  });
  return { ok: broken === 0, checked: chained.length, legacy: entries.length - chained.length, broken };
}

type Head = { seq: number; hash: string; keys: string[] };

/**
 * EINE Buchung anhängen — atomar über den Ketten-Kopf: dieselbe
 * (Art, Bezug)-Kombination wird nie zweimal gebucht, auch nicht bei
 * zwei gleichzeitigen Anfragen. Gibt null zurück, wenn es sie schon gab.
 */
async function appendEntry(base: CoinEntry, existing: CoinEntry[]): Promise<CoinEntry | null> {
  const key = base.refId ? `${base.kind}|${base.refId}` : "";
  // Alt-Buchungen ohne Kopf: ihre Schlüssel einmalig übernehmen.
  const legacyKeys = existing.filter((e) => e.refId).map((e) => `${e.kind === "aufgabe" ? "checkliste" : e.kind}|${e.refId}`);
  let entry: CoinEntry | null = null;
  await updateJson<Head>(headPath(base.companyId, base.userEmail), (cur) => {
    const head: Head = cur || { seq: 0, hash: "", keys: legacyKeys };
    if (key && head.keys.includes(key)) return undefined;
    const draft: CoinEntry = { ...base, seq: head.seq + 1, prevHash: head.hash };
    draft.hash = entryHash(draft, head.hash);
    entry = draft;
    return { seq: draft.seq!, hash: draft.hash, keys: key ? [...head.keys, key] : head.keys };
  });
  const done = entry as CoinEntry | null;
  if (done) await putJson(ledgerPath(base.companyId, base.userEmail, done.id), done);
  return done;
}

/* ── Level ─────────────────────────────────────────────────────── */

export type LevelInfo = {
  level: number;
  name: string;
  from: number;
  nextAt: number | null;
  nextName: string | null;
  /** 0..1 Fortschritt zum nächsten Level. */
  progress: number;
  toGo: number;
};

export function levelFor(lifetime: number, levels: LevelDef[] = DEFAULT_LEVELS): LevelInfo {
  let idx = 0;
  for (let i = 0; i < levels.length; i++) if (lifetime >= levels[i].at) idx = i;
  const cur = levels[idx];
  const next = levels[idx + 1] || null;
  return {
    level: idx + 1,
    name: cur.name,
    from: cur.at,
    nextAt: next ? next.at : null,
    nextName: next ? next.name : null,
    progress: next ? Math.min(1, Math.max(0, (lifetime - cur.at) / (next.at - cur.at))) : 1,
    toGo: next ? Math.max(0, next.at - lifetime) : 0,
  };
}

/* ── Meilensteine ──────────────────────────────────────────────── */

export type GameStats = { schichten: number; firstShiftAt: string | null; lifetime: number };

export type TrophyDef = {
  id: string;
  title: string;
  hint: string;
  glyph: string;
  check: (s: GameStats) => boolean;
};

export function statsOf(entries: CoinEntry[]): GameStats {
  const shifts = entries.filter((e) => e.kind === "schicht");
  const first = shifts.map((e) => e.at).sort()[0] || null;
  return { schichten: shifts.length, firstShiftAt: first, lifetime: lifetimeOf(entries) };
}

const YEAR = 365 * 86400_000;

export const TROPHIES: TrophyDef[] = [
  { id: "erste-schicht", title: "Erste Schicht", hint: "Deine erste abgeschlossene Schicht.", glyph: "1", check: (s) => s.schichten >= 1 },
  { id: "zehn-schichten", title: "10 Schichten", hint: "Zehn abgeschlossene Schichten.", glyph: "10", check: (s) => s.schichten >= 10 },
  { id: "fuenfzig-schichten", title: "50 Schichten", hint: "Fünfzig abgeschlossene Schichten.", glyph: "50", check: (s) => s.schichten >= 50 },
  { id: "hundert-schichten", title: "100 Schichten", hint: "Hundert abgeschlossene Schichten.", glyph: "100", check: (s) => s.schichten >= 100 },
  {
    id: "ein-jahr",
    title: "Ein Jahr dabei",
    hint: "Ein Jahr seit deiner ersten Schicht.",
    glyph: "1J",
    check: (s) => Boolean(s.firstShiftAt && Date.now() - Date.parse(s.firstShiftAt) >= YEAR),
  },
];

type TrophyDoc = { unlocked: { id: string; at: string }[] };

export async function trophyDoc(companyId: string, email: string): Promise<TrophyDoc> {
  return (await getJson<TrophyDoc>(trophyPath(companyId, email))) || { unlocked: [] };
}

/** Meilensteine gegen den aktuellen Stand prüfen; neue speichern und zurückgeben. */
export async function refreshTrophies(companyId: string, email: string, entries: CoinEntry[]): Promise<TrophyDef[]> {
  const stats = statsOf(entries);
  const fresh: TrophyDef[] = [];
  await updateJson<TrophyDoc>(trophyPath(companyId, email), (cur) => {
    const doc = cur || { unlocked: [] };
    const have = new Set(doc.unlocked.map((u) => u.id));
    for (const t of TROPHIES) {
      if (!have.has(t.id) && t.check(stats)) {
        doc.unlocked.push({ id: t.id, at: new Date().toISOString() });
        fresh.push(t);
      }
    }
    return fresh.length ? doc : undefined;
  });
  return fresh;
}

/* ── Punkte vergeben ───────────────────────────────────────────── */

export type AwardFeedback = {
  coinsAwarded: number;
  balance: number;
  lifetime: number;
  level: LevelInfo;
  levelUp: boolean;
  newTrophies: { id: string; title: string }[];
};

/**
 * Schreibt EINE Buchung — idempotent über (kind, refId). Für echte
 * Ereignisse gilt der Punktwert aus den Firmen-Einstellungen (der
 * übergebene Wert ist nur für Korrektur und Prämie maßgeblich); ist das
 * System ausgeschaltet, wird für Ereignisse nichts gebucht.
 */
export async function awardCoins(opts: {
  companyId: string;
  userEmail: string;
  kind: CoinKind;
  coins: number;
  reason: string;
  refId?: string;
  at?: string;
  byEmail?: string;
  /** Anteil vom eingestellten Punktwert (0 bis 1), z. B. nach Sternen. */
  share?: number;
}): Promise<AwardFeedback> {
  const email = opts.userEmail.toLowerCase();
  const settings = await gameSettings(opts.companyId);
  let entries = await listLedger(opts.companyId, email);
  const before = levelFor(lifetimeOf(entries), settings.levels);
  const kind: CoinKind = opts.kind === "aufgabe" ? "checkliste" : opts.kind;
  const isEvent = (EVENT_KINDS as readonly string[]).includes(kind);
  const coins = isEvent ? (settings.enabled ? Math.round(settings.points[kind as EventKind] * Math.min(1, Math.max(0, opts.share ?? 1))) : 0) : Math.round(opts.coins);
  let awarded = 0;
  if (coins !== 0) {
    const entry = await appendEntry(
      {
        id: randomUUID(),
        companyId: opts.companyId,
        userEmail: email,
        kind,
        coins,
        reason: opts.reason.slice(0, 200),
        refId: opts.refId,
        at: opts.at || new Date().toISOString(),
        ...(opts.byEmail ? { byEmail: opts.byEmail.toLowerCase() } : {}),
      },
      entries,
    );
    if (entry) {
      entries = [entry, ...entries];
      awarded = coins;
    }
  }
  const fresh = await refreshTrophies(opts.companyId, email, entries);
  const lifetime = lifetimeOf(entries);
  const level = levelFor(lifetime, settings.levels);
  return {
    coinsAwarded: awarded,
    balance: balanceOf(entries),
    lifetime,
    level,
    levelUp: level.level > before.level,
    newTrophies: fresh.map((t) => ({ id: t.id, title: t.title })),
  };
}

/** Schichtende: Punkte für die Schicht und, wenn pünktlich, für den Start. */
export async function awardShiftDone(opts: {
  companyId: string;
  userEmail: string;
  shiftId: string;
  onTime: boolean;
  at?: string;
}): Promise<AwardFeedback> {
  const first = await awardCoins({
    companyId: opts.companyId,
    userEmail: opts.userEmail,
    kind: "schicht",
    coins: DEFAULT_POINTS.schicht,
    reason: "Schicht abgeschlossen",
    refId: opts.shiftId,
    at: opts.at,
  });
  if (!opts.onTime) return first;
  const second = await awardCoins({
    companyId: opts.companyId,
    userEmail: opts.userEmail,
    kind: "puenktlich",
    coins: DEFAULT_POINTS.puenktlich,
    reason: "Pünktlich gestartet",
    refId: opts.shiftId,
    at: opts.at,
  });
  return {
    ...second,
    coinsAwarded: first.coinsAwarded + second.coinsAwarded,
    levelUp: first.levelUp || second.levelUp,
    newTrophies: [...first.newTrophies, ...second.newTrophies.filter((t) => !first.newTrophies.some((f) => f.id === t.id))],
  };
}

/** Ereignis vergeben, ohne den aufrufenden Ablauf je zu blockieren (mit Tages-Deckel). */
export async function awardSafe(
  opts: Parameters<typeof awardCoins>[0] & { dailyCap?: number },
): Promise<AwardFeedback | null> {
  try {
    if (opts.dailyCap) {
      const today = new Date().toISOString().slice(0, 10);
      const n = (await listLedger(opts.companyId, opts.userEmail)).filter((e) => e.kind === opts.kind && e.at.slice(0, 10) === today).length;
      if (n >= opts.dailyCap) return null;
    }
    return await awardCoins(opts);
  } catch {
    return null;
  }
}

/* ── Prämien & Einlösungen ─────────────────────────────────────── */

export type GameReward = {
  id: string;
  companyId: string;
  title: string;
  description?: string;
  cost: number;
  active: boolean;
  createdBy: string;
  createdAt: string;
};

/**
 * Ablauf: angefragt → (Admin bestätigt: Punkte werden gebucht) aktiv →
 * (Admin markiert) eingelöst. Oder: angefragt → abgelehnt (mit Nachricht).
 */
export type Redemption = {
  id: string;
  companyId: string;
  rewardId: string;
  title: string;
  cost: number;
  userEmail: string;
  userName: string;
  status: "angefragt" | "aktiv" | "eingeloest" | "abgelehnt";
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  message?: string;
  usedAt?: string;
};

export async function listRewards(companyId: string): Promise<GameReward[]> {
  const all = await listJson<GameReward>(rewardPrefix(companyId));
  return all.sort((a, b) => a.cost - b.cost || a.title.localeCompare(b.title));
}

export async function listRedemptions(companyId: string): Promise<Redemption[]> {
  const all = await listJson<Redemption>(redemptionPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Punkte, die in offenen Anfragen stecken und noch nicht gebucht sind. */
export function reservedOf(redemptions: Redemption[], entries: CoinEntry[], email: string): number {
  const charged = new Set(entries.filter((e) => e.kind === "praemie").map((e) => e.refId));
  return redemptions
    .filter((r) => r.userEmail === email.toLowerCase() && r.status === "angefragt" && !charged.has(r.id))
    .reduce((s, r) => s + r.cost, 0);
}

/** Eine Prämie laden (oder null). */
export async function getRewardSafe(companyId: string, id: string): Promise<GameReward | null> {
  if (!id || id.includes("/") || id.includes("..")) return null;
  return getJson<GameReward>(rewardPath(companyId, id));
}

/* ── Weg (Level-Stationen) ─────────────────────────────────────── */

export type PathStation = { key: string; label: string; sub: string; reached: boolean; current: boolean };

export function pathStations(lifetime: number, levels: LevelDef[] = DEFAULT_LEVELS): PathStation[] {
  const stations = levels.map((l, i) => ({
    key: `level-${i + 1}`,
    label: l.name,
    sub: `${l.at} Punkte`,
    reached: lifetime >= l.at,
    current: false,
  }));
  const firstOpen = stations.findIndex((s) => !s.reached);
  if (firstOpen >= 0) stations[firstOpen].current = true;
  return stations;
}


/* ── Zuverlässigkeits-Bonus (14.12.2026) ─────────────────────────────────
   Der Admin würdigt Verlässlichkeit (z. B. „im Monat nie krank, jeden Tag
   da“) mit einem Bonus: Prozent auf den Lohn, ein freier Tag oder Punkte.
   Jeder Bonus ist ein eigener Datensatz und steht im Verlauf (Audit) und
   bei der Person. */
export type BonusKind = "prozent" | "freier-tag" | "punkte";
export type GameBonus = {
  id: string;
  companyId: string;
  userEmail: string;
  userName: string;
  /** Monat, für den der Bonus gilt (YYYY-MM). */
  month: string;
  kind: BonusKind;
  /** Prozent (bei „prozent“), Punkte (bei „punkte“), sonst 1. */
  value: number;
  reason: string;
  byEmail: string;
  at: string;
};
export const bonusPrefix = (companyId: string) => `tmax/game/bonus/${companyId}/`;
export const bonusPath = (companyId: string, id: string) => `${bonusPrefix(companyId)}${id}.json`;
export async function listBonuses(companyId: string): Promise<GameBonus[]> {
  const all = await listJson<GameBonus>(bonusPrefix(companyId));
  return all.sort((a, b) => b.at.localeCompare(a.at));
}
export function bonusLabel(b: Pick<GameBonus, "kind" | "value">): string {
  if (b.kind === "prozent") return `${String(b.value).replace(".", ",")} % Bonus`;
  if (b.kind === "freier-tag") return "Ein freier Tag";
  return `${b.value} Punkte`;
}
