import s from "./buehnen.module.css";

/** Kleine Karte auf einem Foto: Gesicht, Einsatzort, wer und wann. Beispiele. */
export default function AufFoto({ wer: [k, h, p] }: { wer: string[] }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <div className={s.auffoto}><div className={s.beleg}><img src={`/kugel/${k}.webp`} alt="" loading="lazy" /><span><b>{h}</b><small>{p}</small></span></div></div>;
}
