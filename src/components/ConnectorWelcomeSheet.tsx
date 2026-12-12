"use client";

import { useEffect, useState } from "react";
import Sheet from "./Sheet";

/**
 * Willkommens-Sheet „Konnektor wählen" (Stefan, 12.12.2026,
 * 11:57 Uhr): NEUE Accounts (Admin wie Mitarbeiter, Einstieg per
 * Einladungs-Link) sehen beim ERSTEN Öffnen EIN modernes Sheet:
 * wenig Inhalt, prägnant — Konnektor mit ECHTEM Logo wählen, dann
 * VERBINDEN. Die Wege sind die besprochenen KI-Anbindungen:
 * Claude per MCP, Master-Prompt für ChatGPT & Co., eigener
 * API-Schlüssel (BYOK). „Verbinden" führt direkt in die
 * Einstellungen → Konnektoren, wo der gewählte Weg eingerichtet
 * wird. Erscheint nur, wenn noch NICHTS verbunden ist, und nur
 * einmal (localStorage-Marke); „Später" schliesst es endgültig.
 */

const SEEN_KEY = "schifta:connector-welcome-seen";

type Choice = "claude" | "andere" | "byok";

const CHOICES: { id: Choice; name: string; hint: string }[] = [
  { id: "claude", name: "Claude", hint: "Per MCP verbinden" },
  { id: "andere", name: "ChatGPT & Co.", hint: "Master-Prompt für jede KI" },
  { id: "byok", name: "Eigener Schlüssel", hint: "Dein API-Schlüssel (BYOK)" },
];

function ChoiceIcon({ id }: { id: Choice }) {
  if (id === "claude") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src="/connectors/claude-glyph.png" alt="" aria-hidden className="h-7 w-7 object-contain" />
    );
  }
  if (id === "andere") {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-ink">
        <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      </svg>
    );
  }
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-ink">
      <circle cx="7.5" cy="15.5" r="4.5" />
      <path d="M11 12l9.5-9.5M17 4l3 3M14.5 6.5l2.5 2.5" />
    </svg>
  );
}

export default function ConnectorWelcomeSheet({ onConnect, userEmail }: { onConnect: () => void; userEmail: string }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Choice>("claude");

  useEffect(() => {
    let cancelled = false;
    let onTourDone: (() => void) | null = null;
    void (async () => {
      try {
        if (localStorage.getItem(SEEN_KEY)) return;
      } catch {
        return;
      }
      const res = await fetch("/api/connectors", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const d = await res.json().catch(() => null);
      if (!d) return;
      const hasToken = Array.isArray(d.tokens) && d.tokens.some((t: { active?: boolean }) => t.active);
      const hasByok = Boolean(d.byok?.set);
      if (hasToken || hasByok) {
        try {
          localStorage.setItem(SEEN_KEY, "1");
        } catch {
          /* ignorieren */
        }
        return;
      }
      // Reihenfolge (Stefan, 12.12.2026, 20:41 Uhr): Läuft die Einführung
      // noch (oder steht sie noch aus), wartet dieses Sheet, bis sie
      // beendet ist — sonst lagen zwei Erst-Einstiege übereinander.
      let tourDone = true;
      try {
        tourDone = Boolean(localStorage.getItem(`schifta-onboarding-${userEmail.toLowerCase()}`));
      } catch {
        /* ohne Speicher gibt es auch keine Einführung */
      }
      if (tourDone) {
        // Erst nach dem Lade-Splash zeigen (Iris hält 1,3 s).
        setTimeout(() => {
          if (!cancelled) setOpen(true);
        }, 1500);
        return;
      }
      onTourDone = () => {
        setTimeout(() => {
          if (!cancelled) setOpen(true);
        }, 600);
      };
      window.addEventListener("schifta:onboarding-done", onTourDone, { once: true });
    })();
    return () => {
      cancelled = true;
      if (onTourDone) window.removeEventListener("schifta:onboarding-done", onTourDone);
    };
  }, [userEmail]);

  const dismiss = () => {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* ignorieren */
    }
    setOpen(false);
  };

  return (
    <Sheet open={open} onClose={dismiss} label="Konnektor wählen">
      <div className="px-1 pb-2">
        <h2 className="pr-12 text-[24px] font-extrabold leading-[1.08] tracking-tight text-ink">Konnektor wählen</h2>
        <p className="mt-1.5 text-[14.5px] font-medium leading-snug text-soft">
          Verbinde deine KI — sie arbeitet mit deinen Zeiten.
        </p>

        <div className="mt-5 flex flex-col gap-2.5" role="radiogroup" aria-label="Konnektor wählen">
          {CHOICES.map((c) => {
            const active = choice === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setChoice(c.id)}
                className={`flex items-center gap-3.5 rounded-3xl bg-paper p-4 text-left transition active:scale-[0.99] ${
                  active ? "ring-2 ring-ink" : ""
                }`}
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white">
                  <ChoiceIcon id={c.id} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold tracking-tight text-ink">{c.name}</span>
                  <span className="block text-[13.5px] font-medium text-soft">{c.hint}</span>
                </span>
                <span
                  aria-hidden
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full transition ${
                    active ? "bg-ink text-paper" : "bg-white text-transparent"
                  }`}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 12.5l5 5L20 6.5" />
                  </svg>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            dismiss();
            onConnect();
          }}
          className="mt-5 flex h-[52px] w-full items-center justify-center rounded-full bg-ink text-[16px] font-bold text-paper transition hover:opacity-90 active:scale-[0.99]"
        >
          Verbinden
        </button>
        <button
          type="button"
          onClick={dismiss}
          className="mt-2 flex h-11 w-full items-center justify-center rounded-full text-[15px] font-semibold text-soft transition hover:text-ink active:scale-[0.99]"
        >
          Später
        </button>
      </div>
    </Sheet>
  );
}
