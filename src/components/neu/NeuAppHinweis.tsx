import Link from "next/link";
import { AppleMark, PlayMark } from "@/components/StoreBadges";
import { APPSTORE_DA, APPSTORE_URL, PLAY_DA, PLAY_URL } from "@/lib/stores";
import { getServerT } from "@/lib/i18n/server";
import s from "./kopf.module.css";

/** App-Hinweis der neuen Startseite: Glaskarte mit dem Telefon darin (löst dort AppStoreBar ab). Solange keine Store-Adresse gesetzt ist, steht „Bald" da. Bewegung: Regie.tsx */
export default async function NeuAppHinweis() {
  const { t } = await getServerT();
  const da = APPSTORE_DA || PLAY_DA, titel = t(APPSTORE_DA ? "site.stores.title" : "site.stores.bald.title");
  const laden = [["apple", APPSTORE_DA, APPSTORE_URL, <AppleMark key="a" size={16} />], ["play", PLAY_DA, PLAY_URL, <PlayMark key="p" size={15} />]] as const;
  return (
    <aside className={s.app} data-neu-app aria-label={titel}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span className={s.telefon} aria-hidden><img src="/media/neu/app/handy-heute.webp?v=1" alt="" /></span>
      <div>
        <b>{titel}</b>
        <p>{t(APPSTORE_DA ? "site.stores.sub" : "site.stores.bald.sub")}</p>
        <div className={s.laden}>
          {da ? laden.filter((l) => l[1]).map(([k, , url, z]) => <Link key={k} prefetch={false} href={url}>{z}{t(`site.stores.${k}.b`)}</Link>)
            : <Link prefetch={false} href="/register?von=app">{t("site.neu.web")}</Link>}
          {!da && <span aria-hidden><AppleMark size={16} /><PlayMark size={15} /></span>}
        </div>
      </div>
      <button type="button" aria-label={t("site.stores.close")}><svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M2 2l8 8M10 2l-8 8" /></svg></button>
    </aside>
  );
}
