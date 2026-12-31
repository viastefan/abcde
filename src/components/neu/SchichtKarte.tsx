import GlasNadel from "./GlasNadel";
import s from "./schicht.module.css";

/** Die laufende Schicht, nachgebaut wie die Karte in der iPhone-App (public/media/neu/app/handy-heute.webp; Stefan, 31.12.2026: „hier besser wie in der App aussehen lassen"):
 *  weiße Karte mit grünem Schein, Bild des Objekts, Pause, laufende Uhr mit Pegel, Beenden, darunter die Karte mit der Glas-Nadel. Alle Maße in em. Bilder und Namen sind Beispiele. */
/* eslint-disable @next/next/no-img-element */
export default function SchichtKarte({ seit, beenden, ok, start }: { seit: string; beenden: string; ok: string; /** die Schicht beginnt gerade: Uhr bei 00:00, „Seit" mit dieser Uhrzeit */ start?: string }) {
  return (
    <div className={s.karte}>
      <header><img src="/media/neu/app/raum-empfang.webp?v=2" alt="" loading="lazy" draggable={false} /><b>Praxis Dr. Sommer</b><i /></header>
      <div className={s.zeile}>
        <span className={s.pause}><i /><i /></span>
        <span className={s.lauf}>
          <span className={s.pegel}><i /><i /><i /><i /></span>
          <span><b className={s.uhr}>{start ? "00:00" : "01:36"}:<u /></b><small>{seit.charAt(0).toUpperCase() + seit.slice(1)} {start ?? "06:02"}</small></span>
          <em>{beenden}</em>
        </span>
      </div>
      <div className={s.ort}><img src="/media/neu/karte.webp" alt="" loading="lazy" draggable={false} /><GlasNadel className={s.nadel} /><span><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2.6 6.4l2.2 2.2 4.6-4.9" /></svg>{ok}</span></div>
    </div>
  );
}
