/**
 * Wunsch-Garantie (Stefan, 26.12.2026): freiwillig, einmalig bezahlt, 12 Monate. Wer sie hat, bekommt Änderungen
 * in Stundello eingebaut, die in den Rahmen passen. Der Rahmen steht wörtlich auf /garantie und wird von der KI
 * bei jedem Wunsch geprüft (lib/ai/wish-shape.ts). Sie endet von selbst, nichts verlängert sich.
 */
import { companyById } from "./company";
import { notifyUser } from "./notify";
import { updateJson } from "./store";
import { GARANTIE_MONATE } from "./tarif";
import type { Company } from "./types";

export const garantieAktiv = (c: Pick<Company, "garantie"> | null | undefined, jetzt = Date.now()): boolean =>
  Boolean(c?.garantie && new Date(c.garantie.bis).getTime() > jetzt);

const plusMonate = (iso: string, n: number) => {
  const d = new Date(iso);
  const tag = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(tag, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString();
};
const tagDe = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });

/** Nach der Zahlung freischalten. Derselbe Beleg zählt nur einmal; läuft sie noch, hängt das neue Jahr hinten dran. */
export async function garantieStarten(companyId: string, beleg: string): Promise<boolean> {
  let neu: string | null = null;
  await updateJson<Company>(`tmax/companies/${companyId}.json`, (cur) => {
    neu = null;
    if (!cur || cur.garantie?.belege?.includes(beleg)) return undefined;
    const jetzt = new Date().toISOString();
    const laeuft = garantieAktiv(cur);
    neu = plusMonate(laeuft ? cur.garantie!.bis : jetzt, GARANTIE_MONATE);
    return { ...cur, garantie: { seit: laeuft ? cur.garantie!.seit : jetzt, bis: neu, belege: [...(cur.garantie?.belege || []), beleg].slice(-20) } };
  });
  if (!neu) return false;
  const company = await companyById(companyId);
  if (company && beleg !== "demo")
    await notifyUser({ userEmail: company.ownerEmail, companyId, kind: "wish.status", title: "Deine Wunsch-Garantie läuft", body: `Bis ${tagDe(neu)} bauen wir deine Wünsche ein, wenn sie in den Rahmen passen. Schreib einfach auf, was dir fehlt.`, mail: true }).catch(() => undefined);
  return true;
}

/** 30 Tage vor dem Ende einmal Bescheid sagen, damit offene Wünsche noch rechtzeitig kommen. */
export async function garantieHinweis(company: Company): Promise<boolean> {
  const g = company.garantie;
  if (!g || !garantieAktiv(company) || new Date(g.bis).getTime() - Date.now() > 30 * 86_400_000 || g.hinweisAm === g.bis) return false;
  let dran = false;
  await updateJson<Company>(`tmax/companies/${company.id}.json`, (cur) => {
    dran = Boolean(cur?.garantie && cur.garantie.hinweisAm !== cur.garantie.bis);
    return dran ? { ...cur!, garantie: { ...cur!.garantie!, hinweisAm: cur!.garantie!.bis } } : undefined;
  });
  if (dran) await notifyUser({ userEmail: company.ownerEmail, companyId: company.id, kind: "wish.status", title: "Deine Wunsch-Garantie endet bald", body: `Sie läuft bis ${tagDe(g.bis)} und endet dann von selbst. Was bis dahin angenommen ist, bauen wir noch fertig.`, mail: true });
  return dran;
}
