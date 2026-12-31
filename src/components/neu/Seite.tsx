import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import SiteIcon from "@/components/site/SiteIcon";
import NeuChat from "./NeuChat";
import NeuFuss from "./NeuFuss";
import NeuKopf from "./NeuKopf";
import NeuSchluss from "./NeuSchluss";
import Regie from "./Regie";
import n from "./neu.module.css";
import s from "./seite.module.css";

/**
 * Bausteine aller Unterseiten (Stefan, 31.12.2026: „im absoluten neuen krassen Stil", dabei seriös). Jede Seite behält ihren eigenen Inhalt in app/<seite>/page.tsx und setzt ihn aus diesen Teilen zusammen.
 * Regeln: kein Schildchen über der H1 und kein Himmel dahinter; Überschrift links, Satz und Tasten rechts, darunter EINE große farbige Bühne mit einer Szene, die es nur auf dieser Seite gibt.
 * Abschnitte wechseln Weiß und Grau, der Abstand ist überall gleich (--halb oben und unten). Keine Linien, keine Ränder. Papier nur auf Farbe. Bildfelder in Karten haben genau 6px Rand.
 */
export function Seite({ ld, schluss = true, ohneFacher, children }: { ld?: unknown; schluss?: boolean; /** auf der Preisseite steht der Kartenfächer nicht noch einmal */ ohneFacher?: boolean; children: ReactNode }) {
  return (
    <main className={`${n.seite} ${s.seite}`}>
      {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} /> : null}
      {children}
      {schluss && <div className={s.schluss} data-ohne={ohneFacher || undefined}><NeuSchluss /></div>}
      <NeuKopf />
      <Regie />
      <div className="site-scope" style={{ display: "contents" }}><NeuFuss /><NeuChat /></div>
    </main>
  );
}

/** Taste: [Ziel, Wort]. Die erste ist blau, die zweite grau. */
export type Taste = [string, string];
export function Tasten({ liste, children }: { liste?: Taste[]; children?: ReactNode }) {
  return <div className={s.tasten}>{liste?.map(([href, w], i) => <Link key={href} prefetch={false} href={href} className={i ? s.zweite : s.start}>{w}</Link>)}{children}</div>;
}

/** Kopf jeder Unterseite. `grau` ist der zweite, graue Satz der H1. */
export function Kopf({ h1, grau, satz, tasten, mehr, children }: { h1: ReactNode; grau?: ReactNode; satz?: ReactNode; tasten?: Taste[]; mehr?: ReactNode; children?: ReactNode }) {
  return (
    <header className={s.kopf}>
      <div className={s.titel}>
        <h1>{h1}{grau && <> <span>{grau}</span></>}</h1>
        <div>{satz && <p>{satz}</p>}{(tasten || mehr) && <Tasten liste={tasten}>{mehr}</Tasten>}</div>
      </div>
      {children}
    </header>
  );
}

/** Die farbige Bühne. `bild` ist ein gemaltes Bild aus public/media/gemalt. */
export function Buehne({ bild = "seide", lage = "50% 50%", hoch, dunkel, children, ...rest }: { bild?: string; lage?: string; hoch?: boolean; dunkel?: boolean; children?: ReactNode } & { "aria-hidden"?: boolean }) {
  return <div className={s.buehne} data-hoch={hoch || undefined} data-dunkel={dunkel || undefined} style={{ "--bild": `url(/media/gemalt/${bild}.webp)`, "--lage": lage } as CSSProperties} {...rest}>{children}</div>;
}

/** Ein Abschnitt. `grau` legt ihn auf Hellgrau, die Karten darin werden weiß. */
export function Teil({ h, hell, p, grau, id, children }: { h?: ReactNode; /** zweiter, grauer Satz der H2 */ hell?: ReactNode; p?: ReactNode; grau?: boolean; id?: string; children?: ReactNode }) {
  return (
    <section className={s.teil} data-grau={grau || undefined} id={id}>
      {h && <h2>{h}{hell && <> <span>{hell}</span></>}</h2>}
      {p && <p className={s.vor}>{p}</p>}
      {children}
    </section>
  );
}

export type Karte = { z?: string; h: string; p: ReactNode; href?: string; bild?: ReactNode; breit?: boolean; unter?: ReactNode };
/** Karten mit eingelassenem Zeichen oder mit Bildfeld (6px Rand). */
export function Karten({ karten, spalten = 3 }: { karten: Karte[]; spalten?: 2 | 3 | 4 }) {
  return (
    <div className={s.karten} data-n={spalten}>
      {karten.map((k) => {
        const drin = <>{k.bild ? <div className={s.feld} aria-hidden>{k.bild}</div> : k.z ? <i className={s.zeichen}><SiteIcon name={k.z} size={30} flach /></i> : null}<div><h3>{k.h}</h3><p>{k.p}</p>{k.unter}</div></>;
        const a = { className: s.karte, "data-bild": k.bild ? true : undefined, "data-breit": k.breit || undefined };
        return k.href ? <Link key={k.h} prefetch={false} href={k.href} {...a}>{drin}</Link> : <article key={k.h} {...a}>{drin}</article>;
      })}
    </div>
  );
}

/** Fragen: links die Überschrift, rechts die Antworten zum Aufklappen. */
export function Fragen({ h, fragen, grau, children }: { h: ReactNode; fragen: [string, ReactNode][]; grau?: boolean; children?: ReactNode }) {
  return (
    <section className={s.teil} data-grau={grau || undefined} data-fragen>
      <h2>{h}</h2>
      <div className={s.fragen}>
        {fragen.map(([f, a]) => <details key={f}><summary>{f}<i aria-hidden /></summary><div><p>{a}</p></div></details>)}
        {children}
      </div>
    </section>
  );
}

/** Verweise als ruhige Zeile unter einem Abschnitt. */
export function Mehr({ links }: { links: Taste[] }) {
  return <div className={s.mehr}>{links.map(([href, w]) => <Link key={href} prefetch={false} href={href}>{w}</Link>)}</div>;
}

export { s as seite };
