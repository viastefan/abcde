import Link from "next/link";
import { SFlach } from "@/components/Logo";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import s from "./login.module.css";

/**
 * Anmelden im neuen Stil (Entwurf, Stefan, 30. und 31.12.2026): links nur das Nötige, rechts ein ruhiges Feld mit Seide und der App.
 * Regeln von Stefan: nie ein Rand um Felder, kein Text über dem Feld (der Platzhalter steht im Feld und wandert beim Antippen klein nach oben links), flache Tasten, Überschrift und Untertitel in einer Zeile.
 * Das Formular meldet nicht selbst an: es übergibt die Adresse an die bisherige Seite /login (dort als „id" vorbelegt). Google und Apple gehen über die bestehenden Wege /api/auth/oauth/….
 */
export default async function NeuLogin() {
  const { t } = await getServerT();
  // "[AGB](agb)" im Hinweis wird zum Verweis.
  const fein = t("auth.legalNote").split(/(\[[^\]]+\]\([a-z]+\))/).map((x, i) => { const m = x.match(/^\[([^\]]+)\]\(([a-z]+)\)$/); return m ? <Link key={i} prefetch={false} href={`/${m[2]}`}>{m[1]}</Link> : x; });
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className={s.login}>
      <div className={s.links}>
        <Link prefetch={false} href="/neu" className={s.marke} aria-label={BRAND.name}><SFlach /><b>{BRAND.name.toLowerCase()}</b></Link>
        <form className={s.form} action="/login" method="get">
          <h1>{t("auth.tWelcomeBack")} <span>{t("auth.tNoPassword")} {t("auth.tCodeOnly")}</span></h1>
          <div className={s.wege}>
            <a href="/api/auth/oauth/google?from=login">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" /><path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" /></svg>
              <span>{t("auth.google")}</span><i aria-hidden />
            </a>
            <a href="/api/auth/oauth/apple?from=login">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden><path d="M17.05 12.54c-.03-2.6 2.12-3.85 2.22-3.91-1.21-1.77-3.09-2.01-3.76-2.04-1.6-.16-3.12.94-3.93.94-.81 0-2.06-.92-3.39-.89-1.74.03-3.35 1.01-4.25 2.57-1.81 3.14-.46 7.79 1.3 10.34.86 1.25 1.89 2.65 3.24 2.6 1.3-.05 1.79-.84 3.36-.84 1.57 0 2.01.84 3.39.81 1.4-.03 2.29-1.27 3.14-2.53.99-1.45 1.4-2.85 1.42-2.92-.03-.01-2.72-1.04-2.74-4.13ZM14.46 4.9c.72-.87 1.2-2.08 1.07-3.28-1.03.04-2.28.69-3.02 1.55-.66.77-1.24 2-1.09 3.17 1.15.09 2.33-.58 3.04-1.44Z" /></svg>
              <span>{t("auth.apple")}</span><i aria-hidden />
            </a>
          </div>
          <p className={s.oder}>{t("auth.orEmail")}</p>
          <label className={s.feld}><input type="email" name="id" autoComplete="email" required placeholder=" " /><span>{t("auth.email")}</span></label>
          <button type="submit">{t("auth.requestCode")}</button>
          <Link prefetch={false} href="/register?von=neu-login">{t("auth.newHere")}</Link>
          <Link prefetch={false} href="/demo-start" className={s.leise}>{t("auth.demoNoAccount")}</Link>
        </form>
        <p className={s.fein}>{fein}</p>
      </div>
      <div className={s.rechts} aria-hidden>
        <p>{t("auth.startSub")}</p>
        <div className={s.schirm}><img src="/media/neu/app/heute.webp" alt="" width={1600} height={1000} /></div>
      </div>
    </div>
  );
}
