import Link from "next/link";
import { SFlach } from "@/components/Logo";
import { BRAND } from "@/lib/brand";
import { getServerT } from "@/lib/i18n/server";
import s from "./login.module.css";

/**
 * Anmelden im neuen Stil (Entwurf, Stefan, 30.12.2026): links nur das Nötige, rechts ein ruhiges Feld mit Seide und der App.
 * Das Formular meldet nicht selbst an: es übergibt die Adresse an die bisherige Seite /login (dort als „id" vorbelegt), Code und Anmeldung laufen weiter über AuthForm.
 */
export default async function NeuLogin() {
  const { t } = await getServerT();
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className={s.login}>
      <div className={s.links}>
        <Link prefetch={false} href="/neu" className={s.marke} aria-label={BRAND.name}><SFlach /><b>{BRAND.name.toLowerCase()}</b></Link>
        <form className={s.form} action="/login" method="get">
          <h1>{t("auth.tWelcomeBack")}</h1>
          <p>{t("auth.tNoPassword")} {t("auth.tCodeOnly")}</p>
          <label><span>{t("auth.email")}</span><input type="email" name="id" autoComplete="email" required placeholder={t("auth.email")} /></label>
          <button type="submit">{t("auth.requestCode")}</button>
          <Link prefetch={false} href="/register?von=neu-login">{t("auth.newHere")}</Link>
          <Link prefetch={false} href="/demo-start" className={s.leise}>{t("auth.demoNoAccount")}</Link>
        </form>
        <p className={s.fein}><Link prefetch={false} href="/datenschutz">{t("auth.privacy")}</Link><Link prefetch={false} href="/impressum">{t("auth.imprint")}</Link></p>
      </div>
      <div className={s.rechts} aria-hidden>
        <p>{t("auth.startSub")}</p>
        <div className={s.schirm}><img src="/media/neu/app/heute.webp" alt="" width={1600} height={1000} /></div>
      </div>
    </div>
  );
}
