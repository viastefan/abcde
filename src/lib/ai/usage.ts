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
    return { count: (cur?.count || 0) + 1 };
  });
  return counted;
}

export async function usedToday(companyId: string): Promise<number> {
  return (await getJson<{ count: number }>(usagePath(companyId)))?.count || 0;
}
