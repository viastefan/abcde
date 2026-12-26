"use client";

import { useEffect, useRef, useState } from "react";
import Logo from "./Logo";
import { useT } from "@/lib/i18n/client";

/**
 * Desktop-Login, linke Bühne (Stefan, 13.12.2026 — „Motion-Design statt
 * Standbild"): eine ruhige, ~30 Sekunden lange Schleife im flachen 2D-
 * Motion-Design der echten App-Oberflächen. Sechs Szenen à 5 s:
 *   1 Anmelden (E-Mail → Code kommt → Code eingeben → drin)
 *   2 Start (Begrüßung, Team, Schicht-Karte)
 *   3 Schicht starten am Objekt (Standort-Hinweis, Timer läuft)
 *   4 Aufgaben: ein Bereich nach dem anderen wird grün
 *   5 Kontrolle: Foto, Zustand gut, Bericht entsteht
 *   6 Ruhe auf dem Schriftzug — dann von vorn
 * Texte nur, wie sie in der App stehen; keine Werbe-Sätze, kein Demo-
 * Konto als Bühne (ein normaler Ablauf mit erfundenen, neutralen Namen).
 * Keine Steuerung, kein Play-Knopf; bei „Bewegung reduzieren" steht ein
 * ruhiges Standbild (Szene 2). Nur transform/opacity, Apple-Kurve.
 */
const SCENE_MS = 5000;
const SCENES = 6;

export default function LoginMotion() {
  const [scene, setScene] = useState(1);
  const [loop, setLoop] = useState(0);
  const [still, setStill] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      setStill(true);
      setScene(2);
      return;
    }
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(() => {
        if (!document.hidden) {
          setScene((s) => {
            if (s >= SCENES) {
              setLoop((l) => l + 1);
              return 1;
            }
            return s + 1;
          });
        }
        next();
      }, SCENE_MS);
    };
    next();
    return () => clearTimeout(t);
  }, []);

  return (
    <div ref={root} className="lm-stage" aria-hidden>
      <div className="lm-canvas" key={`${loop}-${scene}`} data-still={still ? "1" : undefined}>
        {scene === 1 && <SceneLogin />}
        {scene === 2 && <SceneHome />}
        {scene === 3 && <SceneShift />}
        {scene === 4 && <SceneTasks />}
        {scene === 5 && <SceneCheck />}
        {scene === 6 && <SceneIris />}
      </div>
      <div className="lm-dots">
        {Array.from({ length: SCENES }, (_, i) => (
          <span key={i} className={i + 1 === scene ? "is-on" : ""} />
        ))}
      </div>
    </div>
  );
}

function useTyped(text: string, startMs: number, perChar = 55) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let i = 0;
    let iv: ReturnType<typeof setInterval>;
    const st = setTimeout(() => {
      iv = setInterval(() => {
        i += 1;
        setN(i);
        if (i >= text.length) clearInterval(iv);
      }, perChar);
    }, startMs);
    return () => {
      clearTimeout(st);
      clearInterval(iv);
    };
  }, [text, startMs, perChar]);
  return text.slice(0, n);
}

function Icon3d({ name, size = 30 }: { name: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/icons3d/${name}.png`} alt="" width={size} height={size} className="shrink-0" />;
}

function Check() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
      <path className="lm-tick" d="M4 12.5l5 5L20 6.5" />
    </svg>
  );
}

/* 1 — Anmelden: E-Mail tippen, Code kommt an, Code füllt sich, drin. */
function SceneLogin() {
  const { t } = useT();
  const mail = useTyped("anna.berger@glanzwerk.de", 250, 45);
  const code = useTyped("482913", 2650, 110);
  return (
    <div className="lm-col">
      <div className="lm-card lm-in" style={{ animationDelay: "0ms" }}>
        <p className="lm-h">{t("lm.welcome")}</p>
        <div className="lm-field">
          <span className="lm-label">{t("lm.email")}</span>
          <span className="lm-value">
            {mail}
            <span className="lm-caret" />
          </span>
        </div>
        <div className="lm-btn lm-press" style={{ animationDelay: "1500ms" }}>{t("lm.requestCode")}</div>
      </div>
      <div className="lm-toast lm-in" style={{ animationDelay: "1900ms" }}>
        <Icon3d name="glocke" size={26} />
        <span>{t("lm.yourCode")} <b>482 913</b></span>
      </div>
      <div className="lm-card lm-in" style={{ animationDelay: "2500ms" }}>
        <p className="lm-h lm-h-sm">{t("lm.enterCode")}</p>
        <div className="lm-otp">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={code[i] ? "is-filled" : ""}>{code[i] || ""}</span>
          ))}
        </div>
        <div className="lm-ok lm-in" style={{ animationDelay: "3500ms" }}>
          <span className="lm-ok-dot"><Check /></span>
          {t("lm.signedIn")}
        </div>
      </div>
    </div>
  );
}

/* 2 — Start: Begrüßung, Team da, Schicht-Karte. */
function SceneHome() {
  const { t } = useT();
  const team = [
    ["p03", "#4b79be"],
    ["p04", "#3f6fae"],
    ["p06", "#e0dfd9"],
  ];
  return (
    <div className="lm-col">
      <div className="lm-in" style={{ animationDelay: "0ms" }}>
        <p className="lm-hello">{t("lm.hello", { name: "Anna" })}</p>
      </div>
      <div className="lm-card lm-row lm-in" style={{ animationDelay: "350ms" }}>
        <Icon3d name="team" />
        <div className="lm-grow">
          <p className="lm-t">{t("lm.team")}</p>
          <p className="lm-s">{t("lm.onDuty")}</p>
        </div>
        <div className="lm-faces">
          {team.map(([n, c], i) => (
            <span key={n} className="lm-in" style={{ background: c, animationDelay: `${600 + i * 140}ms` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/kugel/${n}.webp`} alt="" draggable={false} />
            </span>
          ))}
        </div>
      </div>
      <div className="lm-card lm-in" style={{ animationDelay: "900ms" }}>
        <div className="lm-row">
          <Icon3d name="uhr" />
          <div className="lm-grow">
            <p className="lm-t">{t("lm.nextShift")}</p>
            <p className="lm-s">{t("lm.todayTime")}</p>
          </div>
        </div>
        <div className="lm-site">
          <span className="lm-pin" />
          Praxis am Lindenplatz
        </div>
      </div>
      <div className="lm-card lm-row lm-in" style={{ animationDelay: "1300ms" }}>
        <Icon3d name="aufgaben" />
        <div className="lm-grow">
          <p className="lm-t">{t("lm.tasks")}</p>
          <p className="lm-s">{t("lm.areasToday")}</p>
        </div>
      </div>
    </div>
  );
}

/* 3 — Schicht starten am Objekt, Timer läuft. */
function SceneShift() {
  const { t } = useT();
  const [sec, setSec] = useState(0);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    const st = setTimeout(() => setRunning(true), 1500);
    return () => clearTimeout(st);
  }, []);
  useEffect(() => {
    if (!running) return;
    const iv = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(iv);
  }, [running]);
  const mm = String(Math.floor(sec / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return (
    <div className="lm-col">
      <div className="lm-card lm-in" style={{ animationDelay: "0ms" }}>
        <div className="lm-row">
          <Icon3d name="uhr" />
          <div className="lm-grow">
            <p className="lm-t">Praxis am Lindenplatz</p>
            <p className="lm-s">{t("lm.time")}</p>
          </div>
        </div>
        <div className="lm-loc lm-in" style={{ animationDelay: "700ms" }}>
          <span className="lm-pin" />
          {t("lm.onSite")}
        </div>
        <div className={`lm-timer ${running ? "is-running" : ""}`}>
          <span className="lm-live" />
          00:{mm}:{ss}
        </div>
        <div className={`lm-btn lm-press ${running ? "is-done" : ""}`} style={{ animationDelay: "1300ms" }}>
          {running ? t("lm.running") : t("lm.start")}
        </div>
      </div>
    </div>
  );
}

/* 4 — Aufgaben: Bereich für Bereich wird grün. */
function SceneTasks() {
  const { t } = useT();
  const areas = [t("lm.area1"), t("lm.area2"), t("lm.area3"), t("lm.area4")];
  return (
    <div className="lm-col">
      <div className="lm-card lm-in" style={{ animationDelay: "0ms" }}>
        <div className="lm-row">
          <Icon3d name="aufgaben" />
          <div className="lm-grow">
            <p className="lm-t">{t("lm.tasks")}</p>
            <p className="lm-s">Praxis am Lindenplatz</p>
          </div>
        </div>
        <div className="lm-bar"><span className="lm-bar-fill" /></div>
        <ul className="lm-list">
          {areas.map((a, i) => (
            <li key={a} className="lm-area" style={{ ["--d" as string]: `${700 + i * 850}ms` }}>
              <span className="lm-box"><Check /></span>
              {a}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* 5 — Kontrolle: Foto, Zustand gut, Bericht entsteht. */
function SceneCheck() {
  const { t } = useT();
  return (
    <div className="lm-col">
      <div className="lm-card lm-in" style={{ animationDelay: "0ms" }}>
        <div className="lm-row">
          <Icon3d name="kontrolle" />
          <div className="lm-grow">
            <p className="lm-t">{t("lm.check")}</p>
            <p className="lm-s">{t("lm.area3")}</p>
          </div>
        </div>
        <div className="lm-photo lm-in" style={{ animationDelay: "500ms" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/photos/objekt-bad.jpg" alt="" />
        </div>
        <div className="lm-chip lm-in" style={{ animationDelay: "1400ms" }}>
          <span className="lm-ok-dot"><Check /></span>
          {t("lm.good")}
        </div>
      </div>
      <div className="lm-card lm-row lm-in" style={{ animationDelay: "2300ms" }}>
        <Icon3d name="dokumente" />
        <div className="lm-grow">
          <p className="lm-t">{t("lm.report")}</p>
          <p className="lm-s">{t("lm.siteToday")}</p>
        </div>
      </div>
    </div>
  );
}

/* 6 — Ruhiger Abschluss auf dem Schriftzug. */
function SceneIris() {
  return (
    <div className="lm-iris">
      <div className="lm-in lm-word" style={{ animationDelay: "100ms" }}><Logo size={52} /></div>
    </div>
  );
}
