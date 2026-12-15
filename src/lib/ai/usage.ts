/**
 * Tageskontingent der KI je Firma (Kosten-Schutz): gezählt wird jeder
 * Aufruf, der ans Sprachmodell geht — atomar über updateJson, damit
 * parallele Anfragen das Limit nicht überholen.
 */
import { getJson, updateJson } from "../store";

function berlinDay(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
}
export function usagePath(companyId: string): string {
  return `tmax/ai-usage/${companyId}/${berlinDay()}.json`;
}

/** true = gezählt (unter dem Limit), false = Kontingent aufgebraucht. */
export async function takeAiCall(companyId: string, limit: number): Promise<boolean> {
  let counted = false;
  await updateJson<{ count: number }>(usagePath(companyId), (cur) => {
    counted = false;
    if ((cur?.count || 0) >= limit) return undefined;
    counted = true;
    return { ...(cur || {}), count: (cur?.count || 0) + 1 };
  });
  return counted;
}

/* ── Messen (wie Festag/Claude): Tokens, Kosten, Aufgabe ──────────── */

export type UsageKind = "ask" | "plan" | "nachtrag" | "wunsch" | "beleg" | "import" | "sonst";

export type UsageDay = {
  count: number;
  /** Tatsächlich ans Modell gegangene Aufrufe (mit Antwort). */
  calls?: number;
  tokensIn?: number;
  tokensOut?: number;
  /** Kosten in Hundertstel-Cent (ganzzahlig, damit nichts rundet). */
  costMilli?: number;
  byKind?: Partial<Record<UsageKind, number>>;
};

/** Listenpreise je 1 Mio. Tokens in USD-Cent (Ein-, Ausgabe, Zwischenspeicher
 *  lesen, schreiben): Haiku 5.5, Sonnet 5.5, Opus 5.5. Stand 15.12.2026. */
const PRICE: Record<string, [number, number, number, number]> = {
  leicht: [10, 50, 1, 12.5],
  standard: [200, 1000, 10, 250],
  tief: [400, 2000, 20, 500],
};

/** Zeichnet einen fertigen Modellaufruf auf (nie Inhalt, nur Zahlen). */
export async function recordUsage(
  companyId: string,
  kind: UsageKind,
  tier: string,
  usage: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } | undefined,
): Promise<void> {
  const hit = usage?.cache_read_input_tokens || 0;
  const put = usage?.cache_creation_input_tokens || 0;
  const tin = usage?.input_tokens || 0;
  const tout = usage?.output_tokens || 0;
  const [pin, pout, phit, pput] = PRICE[tier] || PRICE.standard;
  // Cent je Token = Preis/1e6; in Hundertstel-Cent ×100.
  const milli = Math.round(((tin * pin + tout * pout + hit * phit + put * pput) / 1_000_000) * 100);
  await updateJson<UsageDay>(usagePath(companyId), (cur) => {
    const d: UsageDay = { count: 0, ...(cur || {}) };
    d.calls = (d.calls || 0) + 1;
    d.tokensIn = (d.tokensIn || 0) + tin + hit + put;
    d.tokensOut = (d.tokensOut || 0) + tout;
    d.costMilli = (d.costMilli || 0) + milli;
    d.byKind = { ...(d.byKind || {}), [kind]: ((d.byKind || {})[kind] || 0) + 1 };
    return d;
  }).catch(() => undefined);
}

/** Die letzten `days` Tage (ältester zuerst), Tage ohne Nutzung als 0. */
export async function usageHistory(companyId: string, days = 30): Promise<{ day: string; data: UsageDay }[]> {
  const out: { day: string; data: UsageDay }[] = [];
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
  const now = Date.now();
  const reads: Promise<void>[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = fmt.format(new Date(now - i * 86_400_000));
    const slot = { day, data: { count: 0 } as UsageDay };
    out.push(slot);
    reads.push(
      getJson<UsageDay>(`tmax/ai-usage/${companyId}/${day}.json`).then((d) => {
        if (d) slot.data = d;
      }).catch(() => undefined),
    );
  }
  await Promise.all(reads);
  return out;
}

export async function usedToday(companyId: string): Promise<number> {
  return (await getJson<{ count: number }>(usagePath(companyId)))?.count || 0;
}
