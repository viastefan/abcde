import type { CSSProperties } from "react";
import s from "./ziffern.module.css";

/** Rollende Ziffern: Jede Stelle ist eine Walze 0 bis 9, beim Wechsel dreht sie sich auf den neuen Wert. Vorlesen lassen wir den ganzen Wert (aria-label am Behälter). Stellen zählen von rechts, damit beim Wachsen der Zahl nichts springt. */
export default function Ziffern({ wert, className }: { wert: string; className?: string }) {
  const z = [...wert];
  return (
    <span className={`${s.zahl} ${className ?? ""}`} role="text" aria-label={wert}>
      {z.map((c, i) => /\d/.test(c)
        ? <span key={`z${z.length - i}`} aria-hidden style={{ "--z": Number(c), "--n": z.length - i } as CSSProperties}><i>{Array.from({ length: 10 }, (_, k) => <var key={k}>{k}</var>)}</i></span>
        : <u key={`t${z.length - i}`} aria-hidden>{c}</u>)}
    </span>
  );
}
