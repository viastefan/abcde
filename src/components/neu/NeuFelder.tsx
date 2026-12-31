"use client";

import { useState, type Ref } from "react";
import s from "./login.module.css";

/** Teile der Seiten im Stil der Anmeldung: rote Meldung und Code-Feld. Anmeldung, Einladung und KI-Verbindung nutzen dieselben. */

/** Rotes Feld mit kleinem Zeichen, klappt auf und schüttelt kurz (Stefan, 31.12.2026). Der Rahmen mit role="alert" steht immer da, damit Vorleseprogramme die Meldung mitbekommen. */
export const Meldung = ({ text }: { text: string }) => <div className={s.fehler} role="alert" data-an={text ? "" : undefined}>{text && <p key={text}><svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9" pathLength={1} /><path d="M12 7.6v5.2" pathLength={1} /><path d="M12 16.3v.1" /></svg><span>{text}</span></p>}</div>;

/** Ein einziges echtes Feld über den sechs Mulden: so füllen iPhone und Android den Code aus der Mail von selbst ein. */
export function Pin({ code, setzen, falsch, laeuft, wort, feld, auto = "one-time-code", ...rest }: { code: string; setzen: (c: string) => void; falsch?: boolean; laeuft?: boolean; wort: string; feld?: Ref<HTMLInputElement>; auto?: string; name?: string; autoFocus?: boolean }) {
  const [fokus, setFokus] = useState(false);
  return (
    <label className={s.pin} data-fokus={fokus || undefined} data-falsch={falsch ? "" : undefined} data-laeuft={laeuft || undefined}>
      {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} data-dran={i === Math.min(code.length, 5) || undefined} aria-hidden>{code[i] && <b>{code[i]}</b>}</i>)}
      <input ref={feld} type="text" inputMode="numeric" enterKeyHint="done" autoComplete={auto} aria-label={wort} value={code} onChange={(e) => setzen(e.target.value.replace(/\D/g, "").slice(0, 6))} onFocus={() => setFokus(true)} onBlur={() => setFokus(false)} {...rest} />
    </label>
  );
}
