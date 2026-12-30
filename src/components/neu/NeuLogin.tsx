import Link from "next/link";
import { getServerT } from "@/lib/i18n/server";
import NeuLoginForm, { NeuLoginMarke, type LoginAngaben } from "./NeuLoginForm";
import s from "./login.module.css";

/**
 * Anmelden und Konto anlegen (Stefan, 30. und 31.12.2026), seit 31.12.2026 auf /login und /register: links nur das Nötige, rechts ein ruhiges Feld mit Seide und der App.
 * Regeln von Stefan: nie ein Rand um Felder, kein Text über dem Feld (der Platzhalter steht im Feld und wandert beim Antippen klein nach oben links), flache Tasten, Überschrift und Untertitel in einer Zeile.
 * Adresse, Code, Einladung und Herkunft laufen in NeuLoginForm.tsx. Google und Apple gehen über /api/auth/oauth/….
 */
export default async function NeuLogin(angaben: LoginAngaben) {
  const { t } = await getServerT();
  // "[AGB](agb)" im Hinweis wird zum Verweis.
  const fein = t("auth.legalNote").split(/(\[[^\]]+\]\([a-z]+\))/).map((x, i) => { const m = x.match(/^\[([^\]]+)\]\(([a-z]+)\)$/); return m ? <Link key={i} prefetch={false} href={`/${m[2]}`}>{m[1]}</Link> : x; });
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className={s.login}>
      <div className={s.links}>
        <NeuLoginMarke />
        <NeuLoginForm {...angaben} />
        <p className={s.fein}>{fein}</p>
      </div>
      <div className={s.rechts} aria-hidden>
        <p>{t("auth.startSub")}</p>
        <div className={s.schirm}><img src="/media/neu/app/heute.webp?v=2" alt="" width={1600} height={1000} /></div>
      </div>
    </div>
  );
}
