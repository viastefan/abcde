import Link from "next/link";
import { AppleMark, PlayMark } from "@/components/StoreBadges";
import { APPSTORE_DA, APPSTORE_URL, PLAY_DA, PLAY_URL } from "@/lib/stores";
import { getServerT } from "@/lib/i18n/server";
import s from "./kopf.module.css";

/** App-Hinweis der neuen Startseite, Aufbau wie auf der alten (AppStoreBar): gemalter Himmel, Telefon, App-Zeichen, zwei Läden. Ohne Store-Adresse steht „Bald" da und die Läden sind keine Links. Bewegung: Regie.tsx */
/* eslint-disable @next/next/no-img-element */
export default async function NeuAppHinweis() {
  const { t } = await getServerT();
  const titel = t(APPSTORE_DA ? "site.stores.title" : "site.stores.bald.title");
  const laden = [["apple", APPSTORE_DA, APPSTORE_URL, <AppleMark key="a" size={17} />], ["play", PLAY_DA, PLAY_URL, <PlayMark key="p" size={16} />]] as const;
  return (
    <aside className={s.app} data-neu-app aria-label={titel} suppressHydrationWarning>
      <span className={s.himmel} aria-hidden><img data-spaeter="/media/neu/app/handy-schicht.webp?v=6" alt="" suppressHydrationWarning /></span>
      <img className={s.zeichen} src="/icons/apple-touch-icon.png?v=101" alt="" width={44} height={44} />
      <b>{titel}</b>
      <p>{t(APPSTORE_DA ? "site.stores.sub" : "site.stores.bald.sub")}</p>
      <div className={s.laden}>
        {laden.map(([k, da, url, z]) => da
          ? <Link key={k} prefetch={false} href={url}>{z}{t(`site.stores.${k}.b`)}</Link>
          : <span key={k} aria-label={t(`site.stores.bald.${k}`)}>{z}{t(`site.stores.${k}.b`)}</span>)}
      </div>
      <button type="button" aria-label={t("site.stores.close")}><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M2 2l8 8M10 2l-8 8" /></svg></button>
    </aside>
  );
}
