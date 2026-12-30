import Link from "next/link";
import NeuKopf from "@/components/neu/NeuKopf";
import NeuFuss from "@/components/neu/NeuFuss";
import Regie from "@/components/neu/Regie";
import NeuChat from "@/components/neu/NeuChat";
import NeuTarife from "./NeuTarife";
import NeuLogin from "./NeuLogin";
import KiKarten from "@/components/site/KiKarten";
import NeuDocs from "./NeuDocs";
import { DOC_GROUPS } from "@/lib/docs";
import { SeideAn } from "./Kugel";
import KiRollen from "@/components/site/KiRollen";
import AvenIntro from "@/components/site/AvenIntro";
import { KiKopf, KiTag } from "@/components/site/KiNeu";
import KiMehr from "@/components/site/KiMehr";
import UnternehmenInhalt from "@/components/site/UnternehmenInhalt";
import SiteSchild from "@/components/site/SiteSchild";
import { signQr } from "@/lib/signs-qr";
import { SITE_URL } from "@/lib/siteurl";
import { TARIFE, euro, proKopf } from "@/lib/tarif";
import { SFlach } from "@/components/Logo";
import StoreBadges from "@/components/StoreBadges";
import { getServerT } from "@/lib/i18n/server";
import { unterseite, type UnterName } from "./unterseiten";
import n from "./neu.module.css";
import s from "./unter.module.css";

/** Eine Unterseite im Stil der neuen Startseite: Kopf mit Himmel, ein Bild aus der App, wenige Punkte, Schluss, Fuß. Inhalte stehen in unterseiten.ts. */
export default async function NeuUnter({ name, nurInhalt = false }: { name: UnterName; nurInhalt?: boolean }) {
  if (name === "login") return <NeuLogin />;
  const { t, lang } = await getServerT();
  const u = unterseite(name, t, lang);
  /* eslint-disable @next/next/no-img-element */
  const kurz = name === "docs" ? (
    <NeuDocs gruppen={DOC_GROUPS.map((g) => ({ id: g.id, titel: g.title, satz: g.blurb, seiten: g.pages.map((p) => ({ slug: p.slug, titel: p.title, satz: p.intro })) }))} />
  ) : (
    <>
      <section className={s.kopf}>
        <span className="hero-rauch" aria-hidden><i /><i /></span>
        <div className={s.innen}>
          <p className={s.marke}>{u.marke}{u.beta && <i>Beta</i>}</p>
          <h1>{u.h1[0]}{u.h1[1] && <> <span>{u.h1[1]}</span></>}</h1>
          <p>{u.satz}</p>
          <div className={s.tasten}>
            <Link prefetch={false} href="/neu/login" className={s.start}>{t("site.cta.start")}</Link>
            {u.zweite && <Link prefetch={false} href={u.zweite[0]} className={s.zweite}>{u.zweite[1]}</Link>}
          </div>
        </div>
        {u.bild && <div className={s.bild}><img src={`/media/neu/app/${u.bild}.webp`} alt="" width={1600} height={1000} /></div>}
      </section>
      {u.tarife && <section className={s.rest}><NeuTarife tarife={u.tarife} hinweis={u.tarifHinweis} wahl={u.tarifWahl} start={t("site.cta.start")} beliebt={t("site.preise.popular")} /></section>}
      {u.tabelle && (
        <section className={s.rest}>
          <div className={s.tabelle}>{u.tabelle.map(([a, b, c]) => <div key={a}><b>{a}</b><span>{b}</span><strong>{c}</strong></div>)}</div>
        </section>
      )}
      {u.liste && (
        <section className={s.rest}>
          <div className={s.liste}>{u.liste.map(([a, b, href]) => <Link key={href} prefetch={false} href={href}><b>{a}</b><span>{b}</span></Link>)}</div>
        </section>
      )}
      {u.wege && (
        <section className={s.rest}>
          <div className={s.wege}>{u.wege.map(([k, w, href]) => <a key={k} href={href}><small>{k}</small><b>{w}</b></a>)}</div>
        </section>
      )}
      {u.punkte.length > 0 && (
        <section className={s.rest}>
          {u.titel && <h2>{u.titel}</h2>}
          <ul className={s.punkte}>{u.punkte.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ul>
          {u.mehr && <div className={s.mehr}>{u.mehr.map(([href, w]) => <Link key={href} prefetch={false} href={href}>{w}</Link>)}</div>}
        </section>
      )}
      {u.fragen && (
        <section className={s.rest}>
          {u.fragenTitel && <h2>{u.fragenTitel}</h2>}
          <div className={s.fragen}>{u.fragen.map(([f, a]) => <details key={f}><summary>{f}</summary><p>{a}</p></details>)}</div>
        </section>
      )}
      {name === "funktionen" && <div className={s.schild}><SiteSchild qr={signQr(`${SITE_URL}/r/muster`)} /></div>}
      {/* Schluss wie die Anmeldekarte bei patreon.com (Stefan, 30.12.2026): Foto über die ganze Breite, darauf eine weiße Karte. */}
      <section className={s.ende}>
        <img src="/photos/neu/team-eingang.webp?v=1" alt="" loading="lazy" />
        <div className={s.karte}>
          <span className={s.zeichen}><SFlach /></span>
          <h2>{t("site.finale.v5")}</h2>
          <Link prefetch={false} href="/neu/login" className={s.voll}>{t("site.cta.start")}</Link>
          <Link prefetch={false} href="/neu/login" className={s.schon}>{t("site.nav.login")}</Link>
          <StoreBadges ganz />
        </div>
      </section>
    </>
  );
  // Die Nello-Seite bleibt wie auf der bisherigen Website (Stefan, 30.12.2026, 20 Uhr: "schon so übernehmen"): dieselben Abschnitte, nur Kopf und Fuß sind neu.
  const alt = name === "ki" || name === "unternehmen";
  const inhalt = !alt ? kurz : name === "unternehmen" ? (
    <div className={`site-scope bg-paper text-ink ${s.alt}`}><main className="w-full"><UnternehmenInhalt /></main></div>
  ) : (
    <div className={`site-scope bg-paper text-ink ${s.alt}`}>
      <main className="w-full"><SeideAn>
        <KiKopf seide />
        <KiTag />
        <KiRollen />
        <KiKarten />
        <AvenIntro titel="site.kx.film" />
        <KiMehr tarif={TARIFE.ultra.name} preise={{ free: TARIFE.free.name, team: TARIFE.team.name, ultra: TARIFE.ultra.name, teamP: euro(proKopf("team") ?? 0), ultraP: euro(proKopf("ultra") ?? 0) }} />
      </SeideAn></main>
    </div>
  );
  if (nurInhalt) return inhalt;
  const Rahmen = alt ? "div" : "main";
  return (
    <Rahmen className={n.seite}>
      {inhalt}
      <NeuKopf />
      <Regie />
      <div className="site-scope" style={{ display: "contents" }}><NeuFuss /><NeuChat /></div>
    </Rahmen>
  );
}
