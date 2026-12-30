import Link from "next/link";
import NeuKopf from "@/components/neu/NeuKopf";
import NeuFuss from "@/components/neu/NeuFuss";
import Regie from "@/components/neu/Regie";
import SiteChat from "@/components/SiteChat";
import { getServerT } from "@/lib/i18n/server";
import { unterseite, type UnterName } from "./unterseiten";
import n from "./neu.module.css";
import s from "./unter.module.css";

/** Eine Unterseite im Stil der neuen Startseite: Kopf mit Himmel, ein Bild aus der App, wenige Punkte, Schluss, Fuß. Inhalte stehen in unterseiten.ts. */
export default async function NeuUnter({ name, nurInhalt = false }: { name: UnterName; nurInhalt?: boolean }) {
  const { t, lang } = await getServerT();
  const u = unterseite(name, t, lang);
  /* eslint-disable @next/next/no-img-element */
  const inhalt = (
    <>
      <section className={s.kopf}>
        <span className="hero-rauch" aria-hidden><i /><i /></span>
        <div className={s.innen}>
          <p className={s.marke}>{u.marke}{u.beta && <i>Beta</i>}</p>
          <h1>{u.h1[0]}{u.h1[1] && <> <span>{u.h1[1]}</span></>}</h1>
          <p>{u.satz}</p>
          <div className={s.tasten}>
            <Link prefetch={false} href={`/register?von=neu-${name}`} className={s.start}>{t("site.cta.start")}</Link>
            {u.zweite && <Link prefetch={false} href={u.zweite[0]} className={s.zweite}>{u.zweite[1]}</Link>}
          </div>
        </div>
        {u.bild && <div className={s.bild}><img src={`/media/neu/app/${u.bild}.webp`} alt="" width={1600} height={1000} /></div>}
      </section>
      {u.tarife && (
        <section className={s.rest}>
          <div className={s.tarife}>
            {u.tarife.map((x) => (
              <div key={x.name} className={s.tarif} data-vorn={x.vorn || undefined}>
                <small>{x.name}</small><strong>{x.preis}</strong><em>{x.je}</em><p>{x.text}</p>
                <Link prefetch={false} href={`/register?von=neu-${name}`} className={x.vorn ? s.zweite : s.start}>{t("site.cta.start")}</Link>
              </div>
            ))}
          </div>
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
        </section>
      )}
      {u.fragen && (
        <section className={s.rest}>
          {u.fragenTitel && <h2>{u.fragenTitel}</h2>}
          <div className={s.fragen}>{u.fragen.map(([f, a]) => <details key={f}><summary>{f}</summary><p>{a}</p></details>)}</div>
        </section>
      )}
      <section className={s.ende}>
        <h2>{t("site.finale.v5")}</h2>
        <div className={s.tasten}><Link prefetch={false} href={`/register?von=neu-${name}`} className={s.start}>{t("site.cta.start")}</Link></div>
      </section>
    </>
  );
  if (nurInhalt) return inhalt;
  return (
    <main className={n.seite}>
      {inhalt}
      <NeuKopf />
      <Regie />
      <div className="site-scope" style={{ display: "contents" }}><NeuFuss /><SiteChat neu /></div>
    </main>
  );
}
