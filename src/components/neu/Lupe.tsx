"use client";

import { Fragment, useRef, type PointerEvent } from "react";
import g from "./seite.module.css";
import s from "./recht.module.css";

/** Kopfbühne für /datenschutz (Stefan, 31.12.2026): große Wörter liegen als graue Balken da, lesbar sind sie nur unter dem Wassertropfen. Er wandert von selbst und folgt der Maus. */
export default function Lupe({ worte, satz }: { worte: string[]; satz: string }) {
  const h = useRef<HTMLDivElement>(null);
  const folgen = (e: PointerEvent) => { const el = h.current; if (!el || e.pointerType !== "mouse") return; const r = el.getBoundingClientRect(); el.dataset.hand = ""; el.style.setProperty("--x", `${e.clientX - r.left}px`); el.style.setProperty("--y", `${e.clientY - r.top}px`); };
  const text = worte.map((w) => <Fragment key={w}><span>{w}</span> </Fragment>);
  return (
    <div ref={h} className={`${g.buehne} ${s.lupe}`} onPointerMove={folgen} onPointerLeave={() => { const el = h.current; if (el) { delete el.dataset.hand; el.style.removeProperty("--x"); el.style.removeProperty("--y"); } }}>
      <small>{satz}</small>
      <p className={s.zu} aria-hidden>{text}</p><p className={s.klar}>{text}</p><i aria-hidden />
    </div>
  );
}
