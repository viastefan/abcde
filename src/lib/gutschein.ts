import { cookies } from "next/headers";
import { updateJson } from "./store";
import { istStartGutschein, START_GUTSCHEIN } from "./tarif";
import type { Company, StoredUser } from "./types";

/**
 * Den Start-Gutschein festhalten (Stefan, 31.12.2026: „dann auch wirklich im System festhalten“).
 * Wer den QR-Code von /reinigung scannt oder „Gutschein sichern“ antippt, kommt über /gutschein/GLASKLAR: Das Cookie merkt sich den Code 90 Tage, bis die Firma angelegt ist.
 * Beim Anmelden geht er aufs Konto über (wer am Handy in der App weitermacht, hat das Cookie dort nicht), danach steht er an der Firma und wird beim ersten Abo eingelöst (lib/billing.ts). Es enthält nur den Code, keine Kennung der Person.
 */
export const GUTSCHEIN_COOKIE = "stundello_gutschein";
export const GUTSCHEIN_TAGE = 90;

/** Gemerkter Gutschein, vom Konto oder aus dem Browser, geprüft gegen den gültigen Code. */
export async function gemerkterGutschein(user?: Pick<StoredUser, "gutschein"> | null): Promise<StoredUser["gutschein"]> {
  if (istStartGutschein(user?.gutschein?.code)) return user!.gutschein;
  return istStartGutschein((await cookies()).get(GUTSCHEIN_COOKIE)?.value) ? { code: START_GUTSCHEIN.code, seit: new Date().toISOString() } : undefined;
}

/** Hat die Firma noch keinen Gutschein und noch nie gebucht, den gemerkten an ihr festhalten. */
export async function gutscheinAnFirma(company: Company, user?: StoredUser | null): Promise<Company> {
  if (company.gutschein || company.billing?.subscriptionId) return company;
  const gutschein = await gemerkterGutschein(user);
  if (!gutschein) return company;
  await updateJson<Company>(`tmax/companies/${company.id}.json`, (cur) => (cur && !cur.gutschein ? { ...cur, gutschein } : undefined));
  return { ...company, gutschein };
}
