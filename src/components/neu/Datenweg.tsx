"use client";

import { useState } from "react";
import SiteIcon from "@/components/site/SiteIcon";
import g from "./seite.module.css";
import s from "./buehnen.module.css";

/** Der Weg der Daten (Stefan, 31.12.2026): Eingabe, Speicher in Frankfurt, Ausgabe. Der Schalter zeigt, was passiert, wenn das Sprachmodell erlaubt ist. Alle Angaben wie in /datenschutz. */
export default function Datenweg() {
  const [an, setAn] = useState(false);
  return (
    <div className={`${g.buehne} ${s.wegB}`} data-ki={an || undefined} style={{ "--bild": "url(/media/gemalt/meer.webp)" } as React.CSSProperties}>
      <div className={s.weg}>
        <article><SiteIcon name="geraet" size={30} flach /><b>App und Browser</b><span>Zeiten, Pläne, Fotos, Nachrichten</span></article>
        <i className={s.bahn} aria-hidden><u /><u /><u /></i>
        <article data-kern><SiteIcon name="daten" size={30} flach /><b>Frankfurt am Main</b><span>Daten und Dateien</span></article>
        <i className={s.bahn} aria-hidden><u /><u /><u /></i>
        <article><SiteIcon name="dokumente" size={30} flach /><b>PDF und CSV</b><span>Stundenzettel, Lohn, Protokoll</span></article>
      </div>
      <i className={s.ast} aria-hidden><u /></i>
      <div className={s.modell}>
        <button type="button" role="switch" aria-checked={an} aria-label="Sprachmodell erlauben" onClick={() => setAn(!an)}><i /></button>
        <p><b>Sprachmodell {an ? "erlaubt" : "nicht erlaubt"}.</b> {an ? "Deine Frage, deine Anhänge und die nötigen Firmendaten gehen über Vercel an Anthropic in den USA." : "Nello antwortet nach festen Regeln auf unserem Server. Er fragt dich, bevor ein Sprachmodell genutzt wird."}</p>
      </div>
    </div>
  );
}
