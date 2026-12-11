"use client";

/**
 * „Tagesbericht anhören" — Live-Orchestrierung wie früher bei Festag
 * (Stefan, 11.12.2026, 20:29 + 20:30 Uhr): Während der Bericht
 * gesprochen wird, läuft der TEXT LIVE SICHTBAR über dem Eingabe-/
 * Aktionsbereich mit (gesprochener Teil kräftig, Rest leise), und die
 * IRIS bewegt sich dazu — speaking-Status mit lebendigem Pegel.
 * Text aus echten Daten (/api/daily-report), Stimme = Geräte-Stimme
 * (SpeechSynthesis, de-DE). Wort-Grenzen (onboundary) steuern die
 * Anzeige; ohne Boundary-Events läuft ein Zeit-Fallback im gleichen
 * Tempo. Zweiter Tipp stoppt alles.
 */
import { useEffect, useRef, useState } from "react";
import Iris from "./Iris";

export default function DailyReportButton() {
  const [state, setState] = useState<"idle" | "loading" | "speaking">("idle");
  const [supported, setSupported] = useState(false);
  const [text, setText] = useState("");
  const [shown, setShown] = useState(0);
  const [level, setLevel] = useState(0);
  const alive = useRef(true);
  const fallbackTimer = useRef<number | null>(null);
  const levelTimer = useRef<number | null>(null);

  useEffect(() => {
    alive.current = true;
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      alive.current = false;
      stopTimers();
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* nichts zu stoppen */
      }
    };
  }, []);

  function stopTimers() {
    if (fallbackTimer.current) window.clearInterval(fallbackTimer.current);
    if (levelTimer.current) window.clearInterval(levelTimer.current);
    fallbackTimer.current = null;
    levelTimer.current = null;
  }

  function stopAll(toIdle = true) {
    stopTimers();
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
    if (toIdle && alive.current) {
      setState("idle");
      setLevel(0);
    }
  }

  if (!supported) return null;

  async function toggle() {
    if (state === "speaking" || state === "loading") {
      stopAll();
      return;
    }
    setState("loading");
    const res = await fetch("/api/daily-report", { cache: "no-store" }).catch(() => null);
    const data = res?.ok ? await res.json().catch(() => null) : null;
    if (!alive.current) return;
    if (!data?.text) {
      setState("idle");
      return;
    }
    const full = String(data.text);
    setText(full);
    setShown(0);
    const utter = new SpeechSynthesisUtterance(full);
    utter.lang = "de-DE";
    utter.rate = 1.02;
    const voices = window.speechSynthesis.getVoices();
    const german = voices.find((v) => v.lang?.toLowerCase().startsWith("de"));
    if (german) utter.voice = german;
    let boundarySeen = false;
    utter.onboundary = (e) => {
      if (!alive.current) return;
      boundarySeen = true;
      if (typeof e.charIndex === "number") setShown(Math.min(full.length, e.charIndex + 1));
    };
    const finish = () => {
      if (!alive.current) return;
      stopTimers();
      setShown(full.length);
      setLevel(0);
      setState("idle");
    };
    utter.onend = finish;
    utter.onerror = finish;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setState("speaking");
    // Zeit-Fallback, falls keine Boundary-Events kommen: ~14 Zeichen/s.
    fallbackTimer.current = window.setInterval(() => {
      if (!alive.current || boundarySeen) return;
      setShown((v) => Math.min(full.length, v + 3));
    }, 210);
    // Iris-Pegel: lebendige Bewegung passend zur Sprache.
    const started = Date.now();
    levelTimer.current = window.setInterval(() => {
      if (!alive.current) return;
      const t = (Date.now() - started) / 1000;
      const v = 0.45 + 0.28 * Math.sin(t * 7.3) * Math.sin(t * 2.1) + 0.18 * Math.sin(t * 13.7);
      setLevel(Math.max(0.08, Math.min(1, v)));
    }, 90);
  }

  const speaking = state === "speaking" || state === "loading";

  return (
    <div className="flex flex-col items-start gap-2.5">
      {/* Live-Text über dem Aktionsbereich (Festag-Muster): Der
          gesprochene Teil steht kräftig da, der Rest leise dahinter —
          dazu die Iris in Bewegung. */}
      {speaking && text && (
        <div className="animate-rise flex w-full max-w-xl items-start gap-3.5 rounded-[22px] bg-white/75 p-4 shadow-pop backdrop-blur-xl">
          <span className="mt-0.5 shrink-0">
            <Iris state="speaking" level={level} size={40} />
          </span>
          <p className="min-w-0 flex-1 text-[15.5px] font-medium leading-[1.55] tracking-tight">
            <span>{text.slice(0, shown)}</span>
            <span className="text-faint">{text.slice(shown)}</span>
          </p>
        </div>
      )}
      <button
        type="button"
        onClick={() => void toggle()}
        aria-label={speaking ? "Tagesbericht stoppen" : "Tagesbericht anhören"}
        className="inline-flex items-center gap-2 rounded-full bg-fill px-4 py-2 text-[13.5px] font-semibold transition hover:bg-line"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M11 5 6 9H2v6h4l5 4V5Z" fill="currentColor" stroke="none" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          {speaking && <path d="M18.6 5.4a9 9 0 0 1 0 13.2" />}
        </svg>
        {state === "loading" ? "Bericht lädt …" : speaking ? "Stoppen" : "Tagesbericht anhören"}
      </button>
    </div>
  );
}
