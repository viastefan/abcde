import { krumen } from "@/lib/ld";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import SiteIcon from "@/components/site/SiteIcon";
import NeuChat from "./NeuChat";
import NeuFuss from "./NeuFuss";
import NeuKopf from "./NeuKopf";
import NeuAbschluss from "./NeuAbschluss";
import Regie from "./Regie";
import n from "./neu.module.css";
import s from "./seite.module.css";

/**
 * Bausteine aller Unterseiten (Stefan, 31.12.2026: „im absoluten neuen krassen Stil", dabei seriös). Jede Seite behält ihren eigenen Inhalt in app/<seite>/page.tsx und setzt ihn aus diesen Teilen zusammen.
 * Regeln: kein Schildchen über der H1 und kein Himmel dahinter; Überschrift links, Satz und Tasten rechts, darunter EINE große ruhige Bühne mit einer Szene, die es nur auf dieser Seite gibt.
 * Abschnitte wechseln Weiß und Grau, der Abstand ist überall gleich (--halb oben und unten). Keine Linien, keine Ränder. Papier nur auf Farbe. Bildfelder in Karten haben genau 6px Rand.
 */
/** `krume` = [Pfad, Name] der Seite: daraus wird die Brotkrumen-Angabe für Suchmaschinen und KI-Suchen (Start › Seite). */
export function Seite({ ld, krume, schluss = true, children }: { ld?: unknown; krume?: [pfad: string, name: string]; schluss?: boolean; children: ReactNode }) {
  return (
    <main className={`${n.seite} ${s.seite}`}>
      {ld ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} /> : null}
      {krume ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(krumen(...krume)) }} /> : null}
      {children}
      <Suspense>{schluss && <NeuAbschluss />}</Suspense>
      <NeuKopf />
      <Regie />
      <Suspense><div className="site-scope" style={{ display: "contents" }}><NeuFuss /><NeuChat /></div></Suspense>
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

/** Die Bühne: eine große ruhige Fläche, grau auf Weiß, weiß auf Grau. */
export function Buehne({ hoch, dunkel, children, ...rest }: { hoch?: boolean; dunkel?: boolean; children?: ReactNode } & { "aria-hidden"?: boolean }) {
  return <div className={s.buehne} data-hoch={hoch || undefined} data-dunkel={dunkel || undefined} {...rest}>{children}</div>;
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
/** Karten: Überschrift und Satz oben links, darunter das eingelassene Zeichen oder das Bildfeld (Stefan, 31.12.2026: „h3 t2 Stapel oben links, Grafik darunter"). */
export function Karten({ karten, spalten = 3 }: { karten: Karte[]; spalten?: 2 | 3 | 4 }) {
  return (
    <div className={s.karten} data-n={spalten}>
      {karten.map((k) => {
        const drin = <><div><h3>{k.h}</h3><p>{k.p}</p>{k.unter}</div>{k.bild ? <div className={s.feld} aria-hidden>{k.bild}</div> : k.z ? <i className={s.zeichen}><SiteIcon name={k.z} size={30} flach /></i> : null}</>;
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
