"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";
import AiControl from "./AiControl";
import Iris from "./Iris";
import { useSpeechInput } from "@/lib/useSpeechInput";
import { DETAIL_BACK_EVENT, hasDetailBack } from "@/lib/detail-nav";

/**
 * KI-Eingabefeld unten (Stefan, 13.12.2026: „wie bei festag.app mobil,
 * Logik dahinter für Schifta"): eine ruhige Glas-Pille über dem
 * Home-Indikator — Feld, Mikrofon, Senden. Gesendet öffnet sich die
 * KI im Sheet und fragt den Satz sofort. Was sie darf, entscheidet der
 * Server nach Tarif (lib/ai/plan.ts): Free fragt und sieht nach, Plus
 * legt Einsätze, Aufgaben und Nachrichten an, Ultra plant ganze
 * Zeiträume. Verändernde Schritte brauchen immer „Ausführen“.
 */
const HINTS = ["Wer arbeitet heute?", "Welche Aufgaben sind offen?", "Plane Maria morgen 8 bis 12 Uhr ein", "Schreib dem Team eine Nachricht"];

export default function AppComposer({ isAdmin }: { isAdmin: boolean }) {
  const [text, setText] = useState("");
  const [focus, setFocus] = useState(false);
  const [asked, setAsked] = useState<string | null>(null);
  const [hint, setHint] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  // In einer Detail-Ansicht (Aufgabe, Panel) steht das Feld nicht im Weg.
  const [inDetail, setInDetail] = useState(false);
  useEffect(() => {
    setInDetail(hasDetailBack());
    const on = (e: Event) => setInDetail(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(DETAIL_BACK_EVENT, on);
    window.addEventListener("schifta:detail-open", on);
    return () => {
      window.removeEventListener(DETAIL_BACK_EVENT, on);
      window.removeEventListener("schifta:detail-open", on);
    };
  }, []);

  useEffect(() => {
    if (focus || text) return;
    const iv = window.setInterval(() => setHint((h) => (h + 1) % HINTS.length), 3600);
    return () => window.clearInterval(iv);
  }, [focus, text]);

  const base = useRef("");
  const speech = useSpeechInput({
    onInterim: (t) => setText(base.current ? `${base.current} ${t}` : t),
    onFinal: (t) => {
      const next = base.current ? `${base.current} ${t}` : t;
      base.current = next;
      setText(next);
    },
  });

  const send = () => {
    const v = text.trim();
    if (!v) {
      inputRef.current?.focus();
      return;
    }
    setAsked(v);
    setText("");
    base.current = "";
    inputRef.current?.blur();
  };

  if (inDetail && !asked) return null;
  return (
    <>
      <div aria-hidden className="h-24 lg:hidden" />
      <div className={`app-composer ${focus || text ? "is-open" : ""}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="app-composer-pill"
        >
          <span aria-hidden className="grid shrink-0 place-items-center pl-3">
            <Iris size={26} tone="grau" />
          </span>
          <span className="relative min-w-0 flex-1">
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => setFocus(true)}
              onBlur={() => setFocus(false)}
              aria-label="KI fragen oder steuern"
              enterKeyHint="send"
              className="w-full bg-transparent py-3 pl-2.5 text-[16px] font-medium outline-none"
            />
            {!text && (
              <span key={hint} className="app-composer-hint pointer-events-none absolute inset-y-0 left-2.5 right-1 block truncate text-[16px] font-medium leading-[48px] text-faint">
                {HINTS[hint]}
              </span>
            )}
          </span>
          {speech.supported && (
            <button
              type="button"
              onClick={() => {
                if (speech.listening) speech.stop();
                else {
                  base.current = text.trim();
                  speech.start();
                }
              }}
              aria-label={speech.listening ? "Diktat beenden" : "Diktieren"}
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-90 ${speech.listening ? "text-live" : "text-soft"}`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="9" y="3" width="6" height="12" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            </button>
          )}
          <button type="submit" aria-label="Senden" className={`app-composer-send ${text.trim() ? "is-ready" : ""}`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
            </svg>
          </button>
        </form>
      </div>
      <Sheet open={asked !== null} onClose={() => setAsked(null)} label="Mit KI steuern" title="Mit KI steuern">
        <h2 className="mb-4 text-[24px] font-bold tracking-[-0.02em]">Mit KI steuern</h2>
        {asked !== null && <AiControl key={asked} isAdmin={isAdmin} initial={asked} />}
      </Sheet>
    </>
  );
}
