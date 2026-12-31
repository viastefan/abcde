import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import Inhalt from "./Inhalt";
import s from "./lesen.module.css";

/**
 * Bausteine für alles zum Lesen (Stefan, 31.12.2026): Wissen, Hilfe, Städte, Datenschutz, AGB. Links das Verzeichnis, rechts eine ruhige Spalte.
 * App-Ansichten stehen als Telefon auf einem gemalten Bild, Fotos füllen den Rahmen. Welches gemalte Bild kommt, hängt nur an der Adresse des Beitrags und bleibt so gleich.
 */
export const anker = (h: string) => h.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const GEMALT = ["falte-1", "seide", "falte-3", "perle", "falte-2", "luft", "falte-4", "morgen", "quelle", "rose", "nebel", "segel"];
const wahl = (t: string) => GEMALT[[...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % GEMALT.length];

export function Lesen({ kapitel, name = "Auf dieser Seite", neben, children }: { kapitel?: { id: string; h: string }[]; name?: string; neben?: ReactNode; children: ReactNode }) {
  return <div className={s.lesen} data-breit={!kapitel?.length || undefined}>{!!kapitel?.length && <aside className={s.neben}><Inhalt kapitel={kapitel} name={name} />{neben}</aside>}<div className={s.prosa}>{children}</div></div>;
}

/** Bild eines Beitrags. `gross` ist das Bild unter der Überschrift. */
export function Bild({ src, name, gross }: { src: string; name: string; gross?: boolean }) {
  const app = src.startsWith("/screens/") || src.endsWith("-h.jpg") || src.startsWith("/media/mockups/ki");
  return (
    <span className={s.bild} data-app={app || undefined} data-gross={gross || undefined} style={app ? ({ "--bild": `url(/media/gemalt/${wahl(name)}.webp)` } as CSSProperties) : undefined} aria-hidden>
      <Image src={src} alt="" width={app ? 390 : 1600} height={app ? 844 : 1067} sizes={app ? "300px" : gross ? "(max-width: 820px) 100vw, 1320px" : "(max-width: 820px) 100vw, 440px"} priority={gross} />
    </span>
  );
}

export type Beitrag = { href: string; h: string; p?: string; bild?: string; unter?: ReactNode };
/** Karten zu weiteren Beiträgen. */
export function Beitraege({ liste, zu }: { liste: Beitrag[]; /** ab dem zehnten verborgen */ zu?: boolean }) {
  return <ul className={s.beitraege} data-zu={zu || undefined}>{liste.map((b) => <li key={b.href}><Link prefetch={false} href={b.href}>{b.bild && <Bild src={b.bild} name={b.href} />}<div><h3>{b.h}</h3>{b.p && <p>{b.p}</p>}{b.unter && <small>{b.unter}</small>}</div></Link></li>)}</ul>;
}

/** Zeile unter dem Satz im Kopf: Datum, Lesezeit, Thema. */
export const Zeile = ({ children }: { children: ReactNode }) => <p className={s.zeile}>{children}</p>;

export { s as lesen };
