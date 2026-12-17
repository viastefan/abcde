"use client";

import { useEffect, useState } from "react";
import SuccessSeal from "./SuccessSeal";
import ObjectIcon from "./ObjectIcon";
import { useT } from "@/lib/i18n/client";

/**
 * Schichtende (neu Stefan, 15.12.2026, gleich wie in der App): nur Glas über
 * allem, kein Kasten. Die Iris kreist kurz und wird zum Haken aus Punkten,
 * darunter „Schicht beendet" Buchstabe für Buchstabe, der Satz, dann Objekt und
 * Zeit und der echte Protokoll-Eintrag mit Nummer und Prüfsumme. Ausgelöst per
 * „schifta:schichtende" (detail: { satz, offline?, dur?, where?, seal? }).
 * Tipp oder „Feierabend" schließt, sonst nach 9 Sekunden.
 */
type End = { satz: string; offline?: boolean; dur?: string; where?: string; seal?: { no: number; checksum: string } };
export default function ShiftEndOverlay() {
  const { t } = useT();
  const [data, setData] = useState<End | null>(null);
  const [gone, setGone] = useState(true);
  const [fading, setFading] = useState(false);
  const [early, setEarly] = useState(0);

  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    const on = (e: Event) => {
      const d = (e as CustomEvent<End>).detail;
      if (!d?.satz) return;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      setFading(false);
      setGone(false);
      setData(d);
      setEarly(0);
      // Früher fertig als geplant und alles erledigt? Das verdient ein Lob.
      if (!d.offline)
        void fetch("/api/timesheet?mine=1", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => {
            const done = ((j?.rows || []) as { status: string; endAt?: string; early?: number }[]).filter((r) => r.status === "done" && r.endAt).sort((a, b) => b.endAt!.localeCompare(a.endAt!))[0];
            if (done?.early) setEarly(done.early);
          })
          .catch(() => undefined);
      t1 = window.setTimeout(() => setFading(true), 9000);
      t2 = window.setTimeout(() => {
        setGone(true);
        setData(null);
      }, 9600);
    };
    window.addEventListener("schifta:schichtende", on);
    return () => {
      window.removeEventListener("schifta:schichtende", on);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (gone || !data) return null;
  const close = () => {
    setFading(true);
    window.setTimeout(() => {
      setGone(true);
      setData(null);
    }, 350);
  };
  const title = t("se.title");
  return (
    <div className={`se ${fading ? "is-out" : ""}`} role="status" aria-live="polite" onClick={close}>
      <div className="se-in">
        <SuccessSeal size={132} />
        <h2 aria-label={title}>
          {title.split(" ").map((w, i) => (
            <span key={i} aria-hidden>
              {[...w].map((c, k) => (
                <i key={k} style={{ ["--n" as string]: i * 7 + k }}>{c}</i>
              ))}
            </span>
          ))}
        </h2>
        <p className="se-line">{data.satz}</p>
        {early > 0 && <p className="se-early">{t("se.early", { n: early })}</p>}
        {data.dur && (
          <div className="se-fact">
            {data.where && <ObjectIcon name={data.where} size={46} />}
            <p className="min-w-0 flex-1"><b>{data.where || t("shift.shift")}</b>{t("se.worked")}</p>
            <strong>{data.dur}</strong>
          </div>
        )}
        <div className="se-proof">
          <span aria-hidden>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 2.6 4.6 5.4v6.1c0 4.7 3.1 8.3 7.4 9.9 4.3-1.6 7.4-5.2 7.4-9.9V5.4L12 2.6Z" fill="currentColor" /><path d="m8.4 12.1 2.6 2.6 4.8-5.1" stroke="var(--color-paper)" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <div className="min-w-0 flex-1">
            <b>{data.offline ? t("se.saving") : t("se.sealed")}</b>
            <p>{data.offline ? t("shiftEnd.securingSub") : t("se.sealedSub")}</p>
            {data.seal && (
              <dl>
                <dt>{t("se.no", { n: data.seal.no })}</dt>
                <dd>{t("se.sum")} <code>{data.seal.checksum.toUpperCase().match(/.{1,4}/g)?.join(" ")}</code></dd>
              </dl>
            )}
          </div>
        </div>
        <button type="button" onClick={close}>{t("se.done")}</button>
      </div>
    </div>
  );
}
