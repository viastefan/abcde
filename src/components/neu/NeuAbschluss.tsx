import Link from "next/link";
import { AppleMark, PlayMark } from "@/components/StoreBadges";
import { SFlach } from "@/components/Logo";
import { getServerT } from "@/lib/i18n/server";
import { APPSTORE_DA, PLAY_DA } from "@/lib/stores";
import Gesichter from "./Gesichter";
import s from "./abschluss.module.css";

/**
 * Schluss aller Unterseiten (Stefan, 31.12.2026: „generell mit Bild, ganz, das hier ist gut, aber das Pop-up muss geiler werden"; „Probier's einfach." bleibt der Startseite):
 * echtes Landschaftsfoto über die volle Breite, Dolomiten im Abendlicht, genau in der Mitte ein Fenster aus klarem Glas („lieber ein echtes Bild, editorial, Landschaft"). Darin kommt das Team gerade an: erst Lena, dann Marco, beide mit bestätigtem Ort, dann zählt die Uhr. Reines CSS.
 */
export default async function NeuAbschluss() {
  const { t } = await getServerT();
  const ganz = t("site.finale.v5"), i = ganz.indexOf(". ") + 1;
  const da: [string, string, string][] = [["Lena", "Praxis Dr. Sommer", "06:02"], ["Marco", "Büro am Stadtpark", "06:05"]];
  return (
    <section className={s.schluss} data-satt aria-labelledby="abschluss">
      {/* Foto: David Marcu, unsplash.com/photos/CaQ_KITtnVY (Unsplash-Lizenz: gewerblich frei, Nennung nicht nötig) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <picture><source media="(max-width: 560px)" srcSet="/media/neu/alpen-m.webp?v=1" /><img src="/media/neu/alpen.webp?v=1" alt="" width={2400} height={1450} loading="lazy" decoding="async" /></picture>
      <div className={s.fenster}>
        <div className={s.live} aria-hidden>
          <header><SFlach /><b>Stundello</b><span><u />{t("site.neu.z.live")}</span></header>
          {da.map(([n, o, z], k) => <div key={n} data-k={k}><Gesichter wer={[n]} size={36} /><span><b>{n} Beispiel</b><small>{o}</small></span><time>{z}</time><i><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path pathLength={1} d="M2.5 6.4l2.3 2.3 4.7-5" /></svg></i></div>)}
        </div>
        <h2 id="abschluss">{ganz.slice(0, i)} <span>{ganz.slice(i).trim()}</span></h2>
        <div className={s.tasten}><Link prefetch={false} href="/register?von=schluss">{t("site.cta.start")}</Link><Link prefetch={false} href="/login">{t("site.cta.login")}</Link></div>
        <p className={s.laden}><span><AppleMark size={15} />{t(APPSTORE_DA ? "site.stores.apple.b" : "site.stores.bald.apple")}</span><span><PlayMark size={14} />{t(PLAY_DA ? "site.stores.play.b" : "site.stores.bald.play")}</span></p>
      </div>
    </section>
  );
}
