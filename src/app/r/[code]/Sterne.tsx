"use client";

import { useState } from "react";
import { BAD_TAGS, GOOD_TAGS, type RatingTag } from "@/lib/rating-tags";
import s from "./schild.module.css";

/** Weicher Stern, eigene Zeichnung: runde Spitzen wie die Punkte im Code. */
export const STERN = "M12 2.6c.5 0 .95.28 1.17.73l2.35 4.76 5.25.76c1.07.16 1.5 1.47.72 2.23l-3.8 3.7.9 5.23c.18 1.07-.94 1.88-1.9 1.38L12 18.92l-4.69 2.47c-.96.5-2.08-.31-1.9-1.38l.9-5.23-3.8-3.7c-.78-.76-.35-2.07.72-2.23l5.25-.76 2.35-4.76c.22-.45.67-.73 1.17-.73z";

/**
 * Sterne am Raum-Schild (Stefan, 28.12.2026, 14:26). Ein Tipp genügt und ist schon gespeichert. Danach klappt auf, was gut war oder
 * gefehlt hat; auch das speichert sich von selbst. Wer noch einmal tippt, ändert seine Bewertung von heute.
 */
export default function Sterne({ t, start, sende }: { t: (k: string) => string; start: number; sende: (b: { stars: number; tags: RatingTag[]; text: string }) => Promise<string> }) {
  const [n, setN] = useState(0), [tags, setTags] = useState<RatingTag[]>([]), [text, setText] = useState(""), [fertig, setFertig] = useState(false), [err, setErr] = useState("");
  const jetzt = n || start, gut = jetzt >= 4;
  async function los(stars: number, mit: RatingTag[], satz: string) {
    setErr(await sende({ stars, tags: mit, text: satz }));
  }
  function tippe(i: number) {
    const mit = (i >= 4) === gut ? tags : [];
    setN(i); setTags(mit); setFertig(false);
    void los(i, mit, text);
  }
  function chip(x: RatingTag) {
    const mit = tags.includes(x) ? tags.filter((y) => y !== x) : [...tags, x];
    setTags(mit);
    void los(jetzt, mit, text);
  }
  return (
    <section className={s.teil}>
      <h2>{t(jetzt ? (gut ? "rs.r.thanksGood" : "rs.r.thanksBad") : "rs.r.ask")}</h2>
      <div className={s.sterne} role="radiogroup" aria-label={t("rs.r.ask")} data-an={jetzt > 0}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={jetzt === i} aria-label={t("rs.r.of").replace("{n}", String(i))} data-voll={i <= jetzt} onClick={() => tippe(i)} style={{ ["--i" as string]: i }}>
            <svg viewBox="0 0 24 24" aria-hidden><path d={STERN} /></svg>
          </button>
        ))}
      </div>
      {n > 0 && (
        <div className={s.mehr} key={String(gut)}>
          <div className={s.chips}>{(gut ? GOOD_TAGS : BAD_TAGS).map((x) => <button key={x} type="button" aria-pressed={tags.includes(x)} onClick={() => chip(x)}>{t(`rt.${x}`)}</button>)}</div>
          {fertig ? <p className={s.klein} role="status">{t("rs.r.kept")}</p> : (
            <form className={s.satz} onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; setFertig(true); void los(jetzt, tags, text); }}>
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder={t("rs.r.say")} aria-label={t("rs.r.say")} enterKeyHint="send" />
              {text.trim() && <button type="submit">{t("rs.r.send")}</button>}
            </form>
          )}
        </div>
      )}
      {err && <p className={s.err} role="alert">{err}</p>}
    </section>
  );
}
