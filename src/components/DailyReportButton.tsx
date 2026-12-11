"use client";

/**
 * „Tagesbericht anhören": Holt den Berichtstext aus echten Daten
 * (/api/daily-report) und liest ihn mit der Geräte-Stimme vor
 * (SpeechSynthesis, de-DE). Läuft jederzeit auf Knopfdruck; ein
 * zweiter Tipp stoppt. Ohne Sprach-Unterstützung bleibt der Knopf
 * ehrlich weg.
 */
import { useEffect, useRef, useState } from "react";

export default function DailyReportButton() {
  const [state, setState] = useState<"idle" | "loading" | "speaking">("idle");
  const [supported, setSupported] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      alive.current = false;
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* nichts zu stoppen */
      }
    };
  }, []);

  if (!supported) return null;

  async function toggle() {
    if (state === "speaking") {
      window.speechSynthesis.cancel();
      setState("idle");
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
    const utter = new SpeechSynthesisUtterance(data.text as string);
    utter.lang = "de-DE";
    utter.rate = 1.02;
    const voices = window.speechSynthesis.getVoices();
    const german = voices.find((v) => v.lang?.toLowerCase().startsWith("de"));
    if (german) utter.voice = german;
    utter.onend = () => alive.current && setState("idle");
    utter.onerror = () => alive.current && setState("idle");
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setState("speaking");
  }

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      aria-label={state === "speaking" ? "Tagesbericht stoppen" : "Tagesbericht anhören"}
      className="inline-flex items-center gap-2 rounded-full bg-fill px-4 py-2 text-[13.5px] font-semibold transition hover:bg-line"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M11 5 6 9H2v6h4l5 4V5Z" fill="currentColor" stroke="none" />
        {state === "speaking" ? (
          <>
            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
            <path d="M18.6 5.4a9 9 0 0 1 0 13.2" />
          </>
        ) : (
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
        )}
      </svg>
      {state === "loading" ? "Bericht lädt …" : state === "speaking" ? "Stoppen" : "Tagesbericht anhören"}
    </button>
  );
}
