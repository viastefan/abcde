import Link from "next/link";
import AgentKopieren from "@/components/site/AgentKopieren";
import { getServerT } from "@/lib/i18n/server";
import type { SignQr } from "@/lib/signs-qr";
import s from "./abschnitte.module.css";

/** Schluss der neuen Startseite: groß der letzte Satz mit Start und „Agent verbinden". Das Türschild steht seit 30.12.2026 (Stefan: "auf Unterseite, nicht auf Startseite") auf /neu/funktionen. */
export default async function NeuSchluss(_: { qr?: SignQr }) {
  const { t } = await getServerT();
  return (
    <>
      <section className={s.schluss} aria-labelledby="neu-schluss">
        <h2 id="neu-schluss">{t("site.neu.fuer.a")} <span>{t("site.neu.fuer.b")}</span> <Link prefetch={false} href="/register?von=schluss" className={s.probier}>{t("site.neu.probier")}</Link></h2>
        <div className={s.tasten}>
          <Link prefetch={false} href="/register?von=schluss" className={s.start}>{t("site.cta.start")}</Link>
          {/* eslint-disable @next/next/no-img-element */}
          <AgentKopieren className={`${s.zweite} ${s.agent}`} vorn={<span aria-hidden>{["claude-glyph.png", "chatgpt.svg", "gemini.svg"].map((n) => <img key={n} src={`/connectors/${n}`} alt="" />)}</span>} />
        </div>
      </section>
    </>
  );
}
