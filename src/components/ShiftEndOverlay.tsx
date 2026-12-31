"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Schichtende: dieselbe Karte in der Mitte wie „Schicht beenden", nur mit Haken (Stefan, 31.12.2026, 23:09: „hat alles Nello und sieht Kacke aus").
 * Kein Nello, keine dunkle oder blaue Taste, kein ganzer Bildschirm. Ausgelöst per „schifta:schichtende" (detail: { satz, offline?, dur?, where?,
 * seal? }). Tipp oder „Feierabend" schließt, sonst nach 9 Sekunden. Vorbild: ShiftEndOverlay.swift.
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
  return (
    <div className={`sc-back se ${fading ? "is-out" : ""}`} role="status" aria-live="polite" onClick={close}>
      <div className="sc ec">
        <svg className="se-check" width="60" height="46" viewBox="0 0 60 46" fill="none" aria-hidden><path d="M5 24.5 22 41 55 5" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" pathLength={1} /></svg>
        <header>
          <b>{t("se.title")}</b>
          {data.where && <span>{data.where}</span>}
        </header>
        {data.dur && <p className="ec-time">{data.dur}</p>}
        <p className="se-line">{data.offline ? t("shiftEnd.securingSub") : data.satz}</p>
        {early > 0 && <p className="se-line">{t("se.early", { n: early })}</p>}
        {data.seal && <p className="se-line is-klein" title={`${t("se.sum")} ${data.seal.checksum.toUpperCase()}`}>{t("se.sealed")}, {t("se.no", { n: data.seal.no })}</p>}
        <div className="nf-keys is-eine"><button type="button" onClick={close}>{t("se.done")}</button></div>
      </div>
    </div>
  );
}
