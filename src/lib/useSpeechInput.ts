"use client";

/**
 * Spracheingabe (Stefan, #128 — Ende-zu-Ende): Geteilter Hook für
 * alle KI-Eingaben. Nutzt die SpeechRecognition des Browsers
 * (Chrome/Safari), Sprache de-DE, mit Zwischenergebnissen, damit das
 * Transkript live im Feld mitläuft. Ehrliche Fehlertexte statt
 * stiller Ausfälle: blockiertes Mikrofon ist der häufigste Fall;
 * Browser ohne Erkennung werden offen benannt (Firefox kann es
 * nicht) — dann bleibt Tippen der Weg.
 */
import { useEffect, useRef, useState } from "react";

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

function speechCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useSpeechInput(opts: {
  onInterim?: (text: string) => void;
  onFinal?: (text: string) => void;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const recRef = useRef<SpeechRec | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    setSupported(Boolean(speechCtor()));
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        /* bereits beendet */
      }
      recRef.current = null;
    };
  }, []);

  function stop() {
    try {
      recRef.current?.stop();
    } catch {
      /* bereits beendet */
    }
    recRef.current = null;
    setListening(false);
  }

  function start() {
    setError("");
    const Ctor = speechCtor();
    if (!Ctor) {
      setError("Dieser Browser kann keine Sprache erkennen (Chrome oder Safari können es) — bitte tippen.");
      return;
    }
    if (recRef.current) {
      stop();
      return;
    }
    try {
      const rec = new Ctor();
      recRef.current = rec;
      rec.lang = "de-DE";
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (e) => {
        let interim = "";
        let finalText = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0]?.transcript || "";
          else interim += r[0]?.transcript || "";
        }
        if (finalText.trim()) optsRef.current.onFinal?.(finalText.trim());
        else if (interim.trim()) optsRef.current.onInterim?.(interim.trim());
      };
      rec.onerror = (e) => {
        const code = e?.error || "";
        if (code === "not-allowed" || code === "service-not-allowed") {
          setError("Mikrofon ist blockiert — bitte im Browser erlauben und noch einmal tippen.");
        } else if (code === "no-speech") {
          setError("Nichts gehört — bitte noch einmal sprechen.");
        } else if (code === "audio-capture") {
          setError("Kein Mikrofon gefunden.");
        } else if (code === "network") {
          setError("Spracheingabe braucht eine Internetverbindung.");
        } else if (code !== "aborted") {
          setError("Spracheingabe hat nicht geklappt — bitte tippen.");
        }
        if (recRef.current === rec) recRef.current = null;
        setListening(false);
      };
      rec.onend = () => {
        if (recRef.current === rec) recRef.current = null;
        setListening(false);
      };
      rec.start();
      setListening(true);
    } catch {
      setError("Spracheingabe hat nicht geklappt — bitte tippen.");
      setListening(false);
    }
  }

  return { supported, listening, error, start, stop, clearError: () => setError("") };
}
