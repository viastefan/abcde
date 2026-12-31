import type { CSSProperties } from "react";
import type { Wer } from "@/lib/nello3d";
import NelloHuelle from "./NelloHuelle";
import NelloRaum from "./NelloRaum";
import NelloSeide from "./NelloSeide";
import s from "./nello.module.css";

/**
 * Nello als Figur (Stefan, 31.12.2026): ein Plüsch-S mit genau zwei Augen und ohne Mund. Er bekommt nie einen.
 * Körper, Augen und Arme sind einzelne Bilder aus Stefans Vorlagen, dadurch schwebt, blinzelt und winkt er ohne Film.
 * Fürs Sprechen, Laden und Antworten steht die blaue Welle (NelloSeide), nie ein Mund.
 */
/* eslint-disable @next/next/no-img-element */
const Teil = ({ n, k = n, b, h }: { n: string; k?: string; b: number; h: number }) => <img className={s[k]} src={`/media/nello/${n}.webp`} alt="" width={b} height={h} loading="lazy" decoding="async" draggable={false} />;

/** Die ganze, bewegte Figur. `hoehe` in Pixeln, sonst über --h im Stil. `raum`: als 3D-Figur; die Bilder stehen, bis sie fertig ist. */
export function NelloFigur({ hoehe, winkt, raum }: { hoehe?: number; winkt?: boolean; raum?: { redet?: boolean; satz?: number; wandert?: boolean; wer?: Wer; danach?: Wer } }) {
  return (
    <NelloHuelle className={s.figur} style={hoehe ? ({ "--h": `${hoehe}px` } as CSSProperties) : undefined} data-winkt={winkt || undefined}>
      <Teil n="hand" b={216} h={249} /><Teil n="koerper" b={908} h={1100} /><Teil n="arm" b={152} h={267} />
      <Teil n="auge-l" k="links" b={68} h={152} /><Teil n="auge-r" k="rechts" b={70} h={153} />
      {raum && <NelloRaum winkt={winkt} {...raum} />}
    </NelloHuelle>
  );
}

/** Kleines, ruhiges Bild neben dem Namen. */
export const NelloBild = ({ size }: { size: number }) => <img className={s.klein} src="/media/nello/klein.webp" alt="" width={size} height={size} decoding="async" draggable={false} />;

/** Nello schaut nach: Die blaue Welle zieht sich zusammen, teilt sich in drei Punkte und fließt wieder zurück. Daneben schimmert der Satz in Silber, als lädt er gerade (Stefan, 31.12.2026). */
export const NelloDenkt = ({ text }: { text: string }) => <span className={s.denkt}><span className={s.form} aria-hidden><i><NelloSeide size={20} /></i><u /><u /><u /></span><span className={s.lauftext}>{text}</span></span>;
