/**
 * Gamification (große Funktion, Stefan 11.12.2026): Coins, Level,
 * Pokale, Meilenstein-Strecke und Prämien für Mitarbeiter — wie in
 * einem echten Spiel, aber ehrlich: Coins gibt es NUR für echte,
 * serverseitig geprüfte Leistungen (Schicht beendet, pünktlicher
 * Start, Aufgabe erledigt, Rundgang dokumentiert, starke Woche).
 * Jede Buchung steht einzeln im Coin-Konto (append-only Ledger,
 * idempotent über kind+refId — kein Doppel-Gutschreiben, kein
 * Fake-Zähler). Ton durchgehend positiv: Es gibt keine Minuspunkte
 * für Fehler, nur Plus für Leistung; die einzige negative Buchung
 * ist die selbst gewählte Prämien-Einlösung.
 *
 * Daten:
 *   tmax/game/ledger/<companyId>/<email>/<id>.json     Coin-Buchungen
 *   tmax/game/trophies/<companyId>/<email>.json        freigeschaltete Pokale
 *   tmax/game/rewards/<companyId>/<id>.json            Prämien (Admin)
 *   tmax/game/redemptions/<companyId>/<id>.json        Einlösungen
 */
import { randomUUID } from "crypto";
import { getJson, listJson, putJson } from "./store";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

export type CoinKind =
  | "schicht"
  | "puenktlich"
  | "aufgabe"
  | "rundgang"
  | "woche"
  | "praemie"
  | "praemie-rueck"
  | "historie"
  | "problem"
  | "nachweis";

export type CoinEntry = {
  id: string;
  companyId: string;
  userEmail: string;
  kind: CoinKind;
  coins: number;
  reason: string;
  refId?: string;
  at: string;
};

export const COIN_RULES = {
  schicht: 10,
  puenktlich: 5,
  aufgabe: 8,
  rundgang: 12,
  woche: 25,
  /** Problem gelöst (Bereichs-Sheet). */
  problem: 6,
  /** Bereich mit Nachweis-Foto erledigt. */
  nachweis: 2,
} as const;

export const ledgerPrefix = (companyId: string, email: string) =>
  `tmax/game/ledger/${companyId}/${enc(email)}/`;
export const ledgerPath = (companyId: string, email: string, id: string) =>
  `${ledgerPrefix(companyId, email)}${id}.json`;
export const trophyPath = (companyId: string, email: string) =>
  `tmax/game/trophies/${companyId}/${enc(email)}.json`;
export const rewardPrefix = (companyId: string) => `tmax/game/rewards/${companyId}/`;
export const rewardPath = (companyId: string, id: string) => `${rewardPrefix(companyId)}${id}.json`;
export const redemptionPrefix = (companyId: string) => `tmax/game/redemptions/${companyId}/`;
export const redemptionPath = (companyId: string, id: string) =>
  `${redemptionPrefix(companyId)}${id}.json`;

export async function listLedger(companyId: string, email: string): Promise<CoinEntry[]> {
  const all = await listJson<CoinEntry>(ledgerPrefix(companyId, email));
  return all.sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
}

export function balanceOf(entries: CoinEntry[]): number {
  return entries.reduce((sum, e) => sum + e.coins, 0);
}

export function lifetimeOf(entries: CoinEntry[]): number {
  return entries.reduce((sum, e) => sum + (e.coins > 0 ? e.coins : 0), 0);
}

/* ── Level ─────────────────────────────────────────────────────── */

export const LEVELS: { at: number; name: string }[] = [
  { at: 0, name: "Neuling" },
  { at: 100, name: "Anpacker" },
  { at: 250, name: "Routinier" },
  { at: 500, name: "Zuverlässige Kraft" },
  { at: 900, name: "Profi" },
  { at: 1500, name: "Experte" },
  { at: 2400, name: "Meister" },
  { at: 3600, name: "Top-Kraft" },
  { at: 5200, name: "Champion" },
  { at: 7500, name: "Legende" },
];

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

export function levelFor(lifetime: number): LevelInfo {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (lifetime >= LEVELS[i].at) idx = i;
  const cur = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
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

/* ── Pokale ────────────────────────────────────────────────────── */

export type TrophyDef = {
  id: string;
  title: string;
  hint: string;
  /** Glyphe (reines Text-/SVG-freies Zeichen aus der Pokal-Familie). */
  glyph: string;
  check: (s: GameStats) => boolean;
};

export type GameStats = {
  schichten: number;
  aufgaben: number;
  rundgaenge: number;
  puenktlich: number;
  lifetime: number;
  starkeWoche: boolean;
};

function isoWeekKey(iso: string): string {
  const d = new Date(iso);
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function statsOf(entries: CoinEntry[]): GameStats {
  const byWeek = new Map<string, number>();
  let schichten = 0;
  let aufgaben = 0;
  let rundgaenge = 0;
  let puenktlich = 0;
  for (const e of entries) {
    if (e.kind === "schicht") {
      schichten++;
      const k = isoWeekKey(e.at);
      byWeek.set(k, (byWeek.get(k) || 0) + 1);
    } else if (e.kind === "aufgabe") aufgaben++;
    else if (e.kind === "rundgang") rundgaenge++;
    else if (e.kind === "puenktlich") puenktlich++;
  }
  return {
    schichten,
    aufgaben,
    rundgaenge,
    puenktlich,
    lifetime: lifetimeOf(entries),
    starkeWoche: [...byWeek.values()].some((n) => n >= 5),
  };
}

export const TROPHIES: TrophyDef[] = [
  { id: "erste-schicht", title: "Erste Schicht", hint: "Schließe deine erste Schicht ab.", glyph: "★", check: (s) => s.schichten >= 1 },
  { id: "zehn-schichten", title: "10 Schichten", hint: "Schließe 10 Schichten ab.", glyph: "✦", check: (s) => s.schichten >= 10 },
  { id: "fuenfzig-schichten", title: "50 Schichten", hint: "Schließe 50 Schichten ab.", glyph: "✶", check: (s) => s.schichten >= 50 },
  { id: "erste-aufgabe", title: "Erste Aufgabe", hint: "Erledige deine erste Aufgabe.", glyph: "✓", check: (s) => s.aufgaben >= 1 },
  { id: "hundert-aufgaben", title: "100 Aufgaben", hint: "Erledige 100 Aufgaben.", glyph: "⬢", check: (s) => s.aufgaben >= 100 },
  { id: "rundgang-profi", title: "Rundgang-Profi", hint: "Dokumentiere 10 Rundgänge.", glyph: "◎", check: (s) => s.rundgaenge >= 10 },
  { id: "starke-woche", title: "Starke Woche", hint: "5 Schichten in einer Woche.", glyph: "♦", check: (s) => s.starkeWoche },
  { id: "puenktlichkeits-star", title: "Pünktlichkeits-Star", hint: "10× pünktlich gestartet.", glyph: "✚", check: (s) => s.puenktlich >= 10 },
  { id: "muenzsammler", title: "Münzsammler", hint: "Verdiene insgesamt 1.000 Coins.", glyph: "⬣", check: (s) => s.lifetime >= 1000 },
];

type TrophyDoc = { unlocked: { id: string; at: string }[] };

export async function trophyDoc(companyId: string, email: string): Promise<TrophyDoc> {
  return (await getJson<TrophyDoc>(trophyPath(companyId, email))) || { unlocked: [] };
}

/** Prüft alle Pokale gegen die aktuellen Stats; speichert neue und gibt sie zurück. */
export async function refreshTrophies(
  companyId: string,
  email: string,
  entries: CoinEntry[],
): Promise<TrophyDef[]> {
  const doc = await trophyDoc(companyId, email);
  const have = new Set(doc.unlocked.map((u) => u.id));
  const stats = statsOf(entries);
  const fresh: TrophyDef[] = [];
  for (const t of TROPHIES) {
    if (!have.has(t.id) && t.check(stats)) {
      doc.unlocked.push({ id: t.id, at: new Date().toISOString() });
      fresh.push(t);
    }
  }
  if (fresh.length) await putJson(trophyPath(companyId, email), doc);
  return fresh;
}

/* ── Coins vergeben ────────────────────────────────────────────── */

export type AwardFeedback = {
  coinsAwarded: number;
  balance: number;
  lifetime: number;
  level: LevelInfo;
  levelUp: boolean;
  newTrophies: { id: string; title: string }[];
};

/**
 * Schreibt EINE Coin-Buchung — idempotent über (kind, refId):
 * dieselbe Leistung wird nie zweimal gutgeschrieben. Aktualisiert
 * danach die Pokale und meldet Level-Aufstiege zurück (für die
 * positive Rückmeldung direkt in der App).
 */
export async function awardCoins(opts: {
  companyId: string;
  userEmail: string;
  kind: CoinKind;
  coins: number;
  reason: string;
  refId?: string;
  at?: string;
}): Promise<AwardFeedback> {
  const email = opts.userEmail.toLowerCase();
  let entries = await listLedger(opts.companyId, email);
  const before = levelFor(lifetimeOf(entries));
  const dupe = opts.refId
    ? entries.find((e) => e.kind === opts.kind && e.refId === opts.refId)
    : undefined;
  let awarded = 0;
  if (!dupe && opts.coins !== 0) {
    const entry: CoinEntry = {
      id: randomUUID(),
      companyId: opts.companyId,
      userEmail: email,
      kind: opts.kind,
      coins: opts.coins,
      reason: opts.reason,
      refId: opts.refId,
      at: opts.at || new Date().toISOString(),
    };
    await putJson(ledgerPath(opts.companyId, email, entry.id), entry);
    entries = [entry, ...entries];
    awarded = opts.coins;
  }
  const fresh = await refreshTrophies(opts.companyId, email, entries);
  const lifetime = lifetimeOf(entries);
  const level = levelFor(lifetime);
  return {
    coinsAwarded: awarded,
    balance: balanceOf(entries),
    lifetime,
    level,
    levelUp: level.level > before.level,
    newTrophies: fresh.map((t) => ({ id: t.id, title: t.title })),
  };
}

/**
 * Ereignis-Bündel zum Schichtende: Schicht-Coins + ggf. Pünktlichkeits-
 * Bonus + ggf. Wochen-Bonus (5. Schicht der Woche). Gibt das summierte
 * Feedback zurück.
 */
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
    coins: COIN_RULES.schicht,
    reason: "Schicht abgeschlossen — starke Arbeit!",
    refId: opts.shiftId,
    at: opts.at,
  });
  let total = first.coinsAwarded;
  let last = first;
  if (opts.onTime) {
    last = await awardCoins({
      companyId: opts.companyId,
      userEmail: opts.userEmail,
      kind: "puenktlich",
      coins: COIN_RULES.puenktlich,
      reason: "Pünktlich gestartet — weiter so!",
      refId: opts.shiftId,
      at: opts.at,
    });
    total += last.coinsAwarded;
  }
  // Wochen-Bonus: steht nach dieser Buchung die 5. Schicht der Woche?
  const entries = await listLedger(opts.companyId, opts.userEmail);
  const weekKey = isoWeekKey(opts.at || new Date().toISOString());
  const inWeek = entries.filter((e) => e.kind === "schicht" && isoWeekKey(e.at) === weekKey).length;
  if (inWeek >= 5) {
    last = await awardCoins({
      companyId: opts.companyId,
      userEmail: opts.userEmail,
      kind: "woche",
      coins: COIN_RULES.woche,
      reason: "Starke Woche — 5 Schichten geschafft!",
      refId: `woche:${weekKey}`,
      at: opts.at,
    });
    total += last.coinsAwarded;
  }
  const trophies = [...first.newTrophies, ...last.newTrophies.filter(
    (t) => !first.newTrophies.some((f) => f.id === t.id),
  )];
  return { ...last, coinsAwarded: total, newTrophies: trophies, levelUp: last.levelUp || first.levelUp };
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

export type Redemption = {
  id: string;
  companyId: string;
  rewardId: string;
  title: string;
  cost: number;
  userEmail: string;
  userName: string;
  status: "angefragt" | "eingeloest" | "abgelehnt";
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
};

export async function listRewards(companyId: string): Promise<GameReward[]> {
  const all = await listJson<GameReward>(rewardPrefix(companyId));
  return all.sort((a, b) => a.cost - b.cost || a.title.localeCompare(b.title));
}

export async function listRedemptions(companyId: string): Promise<Redemption[]> {
  const all = await listJson<Redemption>(redemptionPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Meilenstein-Strecke: Stationen aus Level-Schwellen + Pokalen. */
export type PathStation = {
  key: string;
  label: string;
  sub: string;
  reached: boolean;
  current: boolean;
};

export function pathStations(lifetime: number, unlockedIds: Set<string>): PathStation[] {
  const stations: PathStation[] = LEVELS.slice(1).map((l, i) => ({
    key: `level-${i + 2}`,
    label: `Level ${i + 2} · ${l.name}`,
    sub: `${l.at} Coins`,
    reached: lifetime >= l.at,
    current: false,
  }));
  for (const t of TROPHIES) {
    stations.push({
      key: `pokal-${t.id}`,
      label: `Pokal · ${t.title}`,
      sub: t.hint,
      reached: unlockedIds.has(t.id),
      current: false,
    });
  }
  // Reihenfolge: Level-Stationen nach Schwelle, Pokale ans Ende —
  // „aktuell" ist die erste nicht erreichte Station.
  const firstOpen = stations.findIndex((s) => !s.reached);
  if (firstOpen >= 0) stations[firstOpen].current = true;
  return stations;
}

/** Eine Prämie laden (oder null). */
export async function getRewardSafe(companyId: string, id: string): Promise<GameReward | null> {
  if (!id || id.includes("/") || id.includes("..")) return null;
  return getJson<GameReward>(rewardPath(companyId, id));
}
