import GlasNadel from "./GlasNadel";
import s from "./streifen.module.css";

/** Karte mit Beispiel wie in der App (Stefan, 31.12.2026: „immer die echte Karte"): eine eigene Karte aus echten Straßendaten (scripts/neu/karte.py), sie liegt bei uns.
 *  Mit Google verbindet sich hier nichts, auch nicht nach der Cookie-Wahl (31.12.2026). Darüber läuft die Szene aus der App: das Gebiet um das Objekt, die Glas-Nadel, und wer ankommt, wird bestätigt. */
export default function NeuOrt() {
  return (
    <div className={s.stadt}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={s.karteBild} src="/media/neu/karte.webp" alt="" width={860} height={700} loading="lazy" decoding="async" draggable={false} />
      <small className={s.quelleKarte}>© OpenStreetMap</small>
      <div className={s.zone} aria-hidden><i /><u /><GlasNadel /></div>
    </div>
  );
}
