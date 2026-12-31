import Link from "next/link";
import { getServerT } from "@/lib/i18n/server";
import NeuLoginForm, { type LoginAngaben } from "./NeuLoginForm";
import NeuRahmen from "./NeuRahmen";

/**
 * Anmelden und Konto anlegen (Stefan, 30. und 31.12.2026), seit 31.12.2026 auf /login und /register.
 * Regeln von Stefan: nie ein Rand um Felder, kein Text über dem Feld (der Platzhalter steht im Feld und wandert beim Antippen klein nach oben links), flache Tasten, Überschrift und Untertitel in einer Zeile.
 * Der Rahmen steht in NeuRahmen.tsx, Adresse, Code, Einladung und Herkunft laufen in NeuLoginForm.tsx. Google und Apple gehen über /api/auth/oauth/….
 */
export default async function NeuLogin(angaben: LoginAngaben) {
  const { t } = await getServerT();
  // "[AGB](agb)" im Hinweis wird zum Verweis.
  const fein = t("auth.legalNote").split(/(\[[^\]]+\]\([a-z]+\))/).map((x, i) => { const m = x.match(/^\[([^\]]+)\]\(([a-z]+)\)$/); return m ? <Link key={i} prefetch={false} href={`/${m[2]}`}>{m[1]}</Link> : x; });
  return <NeuRahmen fein={fein}><NeuLoginForm {...angaben} /></NeuRahmen>;
}
