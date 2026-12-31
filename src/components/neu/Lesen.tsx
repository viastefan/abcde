import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import Iphone from "@/components/site/Iphone";
import Inhalt from "./Inhalt";
import s from "./lesen.module.css";

/**
 * Bausteine für alles zum Lesen (Stefan, 31.12.2026): Wissen, Hilfe, Städte, Datenschutz, AGB. Links das Verzeichnis, rechts eine ruhige Spalte.
 * App-Ansichten stehen als Telefon auf dem unteren Rand der ruhigen Fläche, Fotos füllen den Rahmen (Stefan, 31.12.2026: „ohne so viel Hintergründe ruhiger, besser").
 */
export const anker = (h: string) => h.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function Lesen({ kapitel, name = "Auf dieser Seite", neben, gross, children }: { /** Rechtstexte: jeder Abschnitt als eigenes Feld mit großer Überschrift */ gross?: boolean; kapitel?: { id: string; h: string }[]; name?: string; neben?: ReactNode; children: ReactNode }) {
  return <div className={s.lesen} data-breit={!kapitel?.length || undefined} data-gross={gross || undefined}>{!!kapitel?.length && <aside className={s.neben}><Inhalt kapitel={kapitel} name={name} />{neben}</aside>}<div className={s.prosa}>{children}</div></div>;
}

/** Beiträge und Hilfeartikel mit App-Ansicht zeigen die passende neue Aufnahme aus public/media/neu/app: ohne Uhrzeile und Kamera, Rand nur fein weiß (Stefan, 31.12.2026). */
const ANSICHT: Record<string, string> = {
  "objekt-oder-zugang-beenden": "objekte", "einladung-mit-code": "team", "beanstandungen-melden-und-nachbessern": "aufgaben", "standort-im-einsatz": "live", "standort-pflicht-beim-schichtstart": "freigaben", "schicht-starten-mit-nachfrage": "heute",
  "schicht-starten": "heute", standort: "objekte", "was-ist-aven": "nello", "plaene-mit-aven": "antwort", "aufgaben-rundgaenge": "aufgaben", stundenzettel: "zettel", verfuegbarkeiten: "woche", "auto-einteilung": "plan", "team-rollen": "live",
};
/** Bildlage je Foto, einmal für alle Seiten: Links und rechts zählt am Handy, oben und unten am Rechner. So bleiben Köpfe und Hände im Bild. Ohne Eintrag gilt die Mitte. */
const LAGE: Record<string, string> = {
  "boden-saugen-1": "50% 85%", "fenster-reinigung-1": "80% 45%", "reinigungswagen-1": "50% 56%", "team-einsatz-2": "50% 60%", "glas-reinigung-1": "60% 22%", "kueche-reinigung-1": "100% 10%", "sanitaer-detail-1": "50% 45%",
  "hotel-reinigung-1": "36% 42%", "boden-reinigung-1": "15% 12%", "team-einsatz-fenster": "42% 32%", "restaurant-reinigung-1": "72% 40%", "buero-kunde-1": "68% 12%", "team-einsatz-1": "50% 80%", "material-1": "8% 90%",
  "laptop-terrasse": "85% 60%", "schicht-start-polo": "55% 15%", "team-buero-neu": "88% 10%", "team-eingang": "72% 50%", "schicht-start-mann": "50% 5%", "team-handy": "54% 5%",
};
/** Bild eines Beitrags: Fotos füllen das Feld, App-Ansichten stehen auf dem unteren Rand. `name` ist die Adresse oder Kennung, `gross` das Bild unter der Überschrift. */
export function Bild({ src, name, gross }: { src: string; name: string; gross?: boolean }) {
  const kurz = name.split("/").pop() ?? "", handy = /^\/(screens|media\/mockups)\//.test(src) || src.endsWith("-h.jpg"), fenster = !handy && /^\/media\/(buehne|funktionen)\//.test(src);
  return (
    <span className={s.bild} data-app={handy ? "handy" : fenster ? "fenster" : undefined} data-gross={gross || undefined} aria-hidden>
      {handy ? <span className={s.geraet}><Iphone src={ANSICHT[kurz] ? `/media/neu/app/handy-${ANSICHT[kurz]}.webp?v=6` : src} /></span> : <Image src={src} alt="" width={1600} height={fenster ? 1000 : 1067} sizes={gross ? "(max-width: 820px) 100vw, 1320px" : "(max-width: 820px) 100vw, 440px"} priority={gross} style={{ objectPosition: LAGE[src.split("/").pop()!.replace(/\.\w+$/, "")] }} />}
    </span>
  );
}

export type Beitrag = { href: string; h: string; p?: string; bild?: string; unter?: ReactNode };
/** Karten zu weiteren Beiträgen: Text oben links, das Bild darunter. */
export function Beitraege({ liste }: { liste: Beitrag[] }) {
  return <ul className={s.beitraege}>{liste.map((b) => <li key={b.href}><Link prefetch={false} href={b.href}><div><h3>{b.h}</h3>{b.p && <p>{b.p}</p>}{b.unter && <small>{b.unter}</small>}</div>{b.bild && <Bild src={b.bild} name={b.href} />}</Link></li>)}</ul>;
}

/** Zeile unter dem Satz im Kopf: Datum, Lesezeit, Thema. */
export const Zeile = ({ children }: { children: ReactNode }) => <p className={s.zeile}>{children}</p>;

export { s as lesen };
