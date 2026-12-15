"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Ausprobieren ohne Konto: Rolle wählen, dann läuft die echte App im Rahmen,
 * am Rechner als Mac- oder Handy-Ansicht, auf dem Handy im ganzen Fenster.
 * Jeder Besucher hat seinen eigenen Raum (lib/demo-room).
 */
type Role = "lead" | "worker" | "free";
const ROLES: { id: Role; als: string; ton: string }[] = [{ id: "lead", als: "leitung", ton: "kupfer" }, { id: "worker", als: "mitarbeiter", ton: "blau" }, { id: "free", als: "frei", ton: "violett" }];
const SIZE = { mac: { w: 1360, h: 850 }, handy: { w: 390, h: 800 } };

export default function Probieren({ testflight }: { testflight: string }) {
  const { t } = useT();
  const [role, setRole] = useState<Role>("lead");
  const [view, setView] = useState<"mac" | "handy">("mac");
  const [run, setRun] = useState<null | { n: number; fresh: boolean }>(null);
  const [box, setBox] = useState(0);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("als");
    const hit = ROLES.find((r) => r.als === q);
    if (hit) setRole(hit.id);
    void fetch("/api/auth/demo").catch(() => undefined);
  }, []);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cur = ROLES.find((r) => r.id === role)!;
  const size = SIZE[view];
  const scale = box ? Math.min(1, view === "mac" ? box / size.w : 720 / size.h) : 0;
  const url = (embed: boolean, fresh = false) => `/demo-start?as=${role}${embed ? "&ganz=1" : ""}${fresh ? "&neu=1" : ""}`;
  const choose = (r: Role) => { setRole(r); setRun((x) => (x ? { n: x.n + 1, fresh: false } : x)); window.history.replaceState(null, "", `/probieren?als=${ROLES.find((y) => y.id === r)!.als}`); };

  return (
    <section className="pb site-keep">
      <h1>{t("site.pb.h")} <span>{t("site.pb.p")}</span></h1>
      <div className="pb-bar">
        <div className="pb-seg" role="tablist" aria-label={t("site.pb.who")}>{ROLES.map((r) => <button key={r.id} type="button" role="tab" aria-selected={role === r.id} onClick={() => choose(r.id)}>{t(`site.pb.${r.id}`)}</button>)}</div>
        <div className="pb-seg is-view" role="tablist" aria-label={t("site.pb.view")}>{(["mac", "handy"] as const).map((v) => <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}>{t(`site.pb.${v}`)}</button>)}</div>
      </div>

      <div className={`pb-stage flaeche flaeche-${cur.ton}`}>
        <div ref={stage} className="pb-fit">
          <div className={`pb-frame is-${view}`} style={{ width: size.w * scale, height: size.h * scale }}>
            {run ? (
              <iframe key={`${role}${run.n}`} src={url(true, run.fresh)} title={t("site.demo.frame")} allow="camera; fullscreen" style={{ width: size.w, height: size.h, transform: `scale(${scale})` }} />
            ) : (
              <button type="button" className="pb-poster" onClick={() => setRun({ n: 0, fresh: false })} aria-label={t("site.demo.start")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/media/probieren/${role}-${view}.jpg`} alt="" />
                <span><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.5v13l11-6.5z" /></svg>{t("site.demo.start")}</span>
              </button>
            )}
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="pb-mob" src={`/media/probieren/${role}-handy.jpg`} alt="" />
        <a className="pb-open" href={url(false)}>{t("site.pb.open")}</a>
      </div>

      <div className="pb-under">
        <ol>{[1, 2, 3].map((n) => <li key={n}>{t(`site.pb.${role}.${n}`)}</li>)}</ol>
        <div className="pb-keys">
          <a href={url(false)} className="site-btn">{t("site.pb.full")}</a>
          {run && <button type="button" className="book-call-btn" onClick={() => setRun({ n: run.n + 1, fresh: true })}>{t("site.pb.reset")}</button>}
        </div>
      </div>

      <div className="pb-phone">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png?v=62" alt="" width={84} height={84} />
        <div><h2>{t("site.pb.tf.h")}</h2><p>{t(testflight ? "site.pb.tf.on" : "site.pb.tf.off")}</p></div>
        {testflight ? <a href={testflight} className="site-btn">{t("site.pb.tf.cta")}</a> : <Link href="/kontakt" className="site-btn">{t("site.pb.tf.ask")}</Link>}
      </div>
    </section>
  );
}
