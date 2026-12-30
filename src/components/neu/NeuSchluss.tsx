import Link from "next/link";
import SiteSchild from "@/components/site/SiteSchild";
import AgentKopieren from "@/components/site/AgentKopieren";
import { getServerT } from "@/lib/i18n/server";
import type { SignQr } from "@/lib/signs-qr";
import s from "./abschnitte.module.css";

/** Schluss der neuen Startseite: das Türschild mit echtem QR-Code (SiteSchild, führt auf das Muster), darunter groß der letzte Satz mit Start und „Agent verbinden". */
export default async function NeuSchluss({ qr }: { qr: SignQr }) {
  const { t } = await getServerT();
  return (
    <>
      <div className={s.schild}><SiteSchild qr={qr} /></div>
      <section className={s.schluss} aria-labelledby="neu-schluss">
        <h2 id="neu-schluss">{t("site.finale.v5")}</h2>
        <div className={s.tasten}>
          <Link prefetch={false} href="/register?von=neu" className={s.start}>{t("site.cta.start")}</Link>
          {/* eslint-disable @next/next/no-img-element */}
          <AgentKopieren className={`${s.zweite} ${s.agent}`} vorn={<span aria-hidden>{["claude-glyph.png", "chatgpt.svg", "gemini.svg"].map((n) => <img key={n} src={`/connectors/${n}`} alt="" />)}</span>} />
        </div>
      </section>
    </>
  );
}
