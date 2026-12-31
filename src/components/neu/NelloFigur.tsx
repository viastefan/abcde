import type { CSSProperties } from "react";
import NelloSeide from "./NelloSeide";
import s from "./nello.module.css";

/**
 * Nello als Figur (Stefan, 31.12.2026): ein Plüsch-S mit genau zwei Augen und ohne Mund. Er bekommt nie einen.
 * Körper, Augen und Arme sind einzelne Bilder aus Stefans Vorlagen, dadurch schwebt, blinzelt und winkt er ohne Film.
 * Spricht, lädt oder antwortet er, erscheint neben ihm die blaue Welle (NelloSeide).
 */
/* eslint-disable @next/next/no-img-element */
const Teil = ({ n, k = n, b, h }: { n: string; k?: string; b: number; h: number }) => <img className={s[k]} src={`/media/nello/${n}.webp`} alt="" width={b} height={h} loading="lazy" decoding="async" draggable={false} />;

/** Die ganze, bewegte Figur. `hoehe` in Pixeln, sonst über --h im Stil. */
export function NelloFigur({ hoehe, winkt }: { hoehe?: number; winkt?: boolean }) {
  return (
    <span className={s.figur} style={hoehe ? ({ "--h": `${hoehe}px` } as CSSProperties) : undefined} data-winkt={winkt || undefined} aria-hidden>
      <Teil n="hand" b={216} h={249} /><Teil n="koerper" b={908} h={1100} /><Teil n="arm" b={152} h={267} />
      <Teil n="auge-l" k="links" b={68} h={152} /><Teil n="auge-r" k="rechts" b={70} h={153} />
    </span>
  );
}

/** Kleines, ruhiges Bild neben dem Namen. */
export const NelloBild = ({ size }: { size: number }) => <img className={s.klein} src="/media/nello/klein.webp" alt="" width={size} height={size} decoding="async" draggable={false} />;

/** Nello lädt oder antwortet: das kleine Bild, daneben die blaue Welle. */
export const NelloSpricht = ({ size, rede, dauer }: { size: number; rede?: number; dauer?: number }) => <span className={s.paar} aria-hidden><NelloBild size={size} /><NelloSeide size={Math.round(size * 0.86)} rede={rede} dauer={dauer} /></span>;
