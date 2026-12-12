"use client";

import { useCallback, useEffect, useState } from "react";
import AreaTag from "./AreaTag";

/**
 * Onboarding (Stefan, 11.12.2026): Beim ersten Betreten der App
 * eine Einführung aus Karten — per „Weiter" durchblättern,
 * überspringbar, je Rolle passend, nur EINMAL automatisch
 * (Status pro Konto im Browser gespeichert), später aus den
 * Einstellungen erneut aufrufbar (Event „schifta:open-onboarding").
 * Wenig Text, positive Sprache, keine Punkte-Menüs.
 */
type Step = { title: string; text: string; visual: React.ReactNode };

function PlayVisual() {
  return (
    <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary text-white">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M8 5.5v13l11-6.5z" />
      </svg>
    </span>
  );
}
function TagsVisual() {
  return (
    <span className="flex max-w-[240px] flex-wrap items-center justify-center gap-1.5">
      <AreaTag icon="wartezimmer" label="Wartezimmer" />
      <AreaTag icon="empfang" label="Empfang" />
      <AreaTag icon="kueche" label="Küche" done />
      <AreaTag icon="treppenhaus" label="Treppenhaus" />
    </span>
  );
}
function RingVisual() {
  return (
    <span className="relative flex h-20 w-20 items-center justify-center">
      <svg width="80" height="80" viewBox="0 0 80 80" aria-hidden className="text-primary">
        <circle cx="40" cy="40" r="34" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="8" />
        <circle
          cx="40" cy="40" r="34" fill="none" stroke="currentColor" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={2 * Math.PI * 34} strokeDashoffset={2 * Math.PI * 34 * 0.35}
          transform="rotate(-90 40 40)"
        />
      </svg>
      <span className="absolute text-[15px] font-bold text-primary">65 %</span>
    </span>
  );
}
function CoinVisual() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-[22px] font-bold text-white">C</span>
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary-soft text-[17px] text-secondary">★</span>
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-faint text-[17px] text-primary">♦</span>
    </span>
  );
}
function ChatVisual() {
  return (
    <span className="flex h-20 w-20 items-center justify-center rounded-full bg-secondary-soft">
      <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden className="text-secondary">
        <circle cx="7" cy="9" r="2" fill="currentColor" />
        <circle cx="12" cy="6" r="2" fill="currentColor" />
        <circle cx="17" cy="9" r="2" fill="currentColor" />
        <circle cx="9.5" cy="14" r="2" fill="currentColor" />
        <circle cx="14.5" cy="14" r="2" fill="currentColor" />
        <circle cx="12" cy="18.5" r="2" fill="currentColor" />
      </svg>
    </span>
  );
}

export default function Onboarding({
  isAdmin,
  userEmail,
}: {
  isAdmin: boolean;
  userEmail: string;
}) {
  const key = `schifta-onboarding-${userEmail.toLowerCase()}`;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    try {
      if (!localStorage.getItem(key)) setOpen(true);
    } catch {
      /* Speicher nicht verfügbar — Einführung einfach nicht zeigen. */
    }
    const onOpen = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener("schifta:open-onboarding", onOpen);
    return () => window.removeEventListener("schifta:open-onboarding", onOpen);
  }, [key]);

  const close = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(key, new Date().toISOString());
    } catch {
      /* egal — dann erscheint sie ggf. erneut */
    }
    // Reihenfolge der Erst-Einstiege: erst diese Einführung, DANACH
    // darf das Konnektor-Sheet kommen (nie beides übereinander).
    window.dispatchEvent(new Event("schifta:onboarding-done"));
  }, [key]);

  if (!open) return null;

  const steps: Step[] = isAdmin
    ? [
        {
          title: "Alles im Blick",
          text: "Du siehst live, wer wo arbeitet — Schichten, Aufgaben und Zeiten deines Teams an einem Ort.",
          visual: <PlayVisual />,
        },
        {
          title: "Aufgaben & Bereiche",
          text: "Jeder Einsatz hat Bereiche als Tags — dein Team hakt sie ab, mit Foto, wenn etwas auffällt. Die KI erklärt jede Aufgabe.",
          visual: <TagsVisual />,
        },
        {
          title: "Stundenzettel ohne Rätsel",
          text: "Der Ring zeigt Ist von Soll im Monat, Pausen sind schon abgezogen. Berichte und Rechnungen entstehen daraus per Tipp.",
          visual: <RingVisual />,
        },
        {
          title: "Coins, Pokale & Prämien",
          text: "Dein Team sammelt Coins für echte Leistung. Lege Prämien an und bestätige Einlösungen — im Bereich Fortschritt.",
          visual: <CoinVisual />,
        },
        {
          title: "Frag die KI",
          text: "Unten einfach hinschreiben — „Anna morgen 8 bis 16 Uhr“ — die KI plant, trägt ein und fragt nur kurz nach.",
          visual: <ChatVisual />,
        },
      ]
    : [
        {
          title: "Schicht starten",
          text: "Ein Tipp am Einsatzort — Zeit und Standort laufen, Pausen per Tipp. Am Ende: Feierabend, alles ist dokumentiert.",
          visual: <PlayVisual />,
        },
        {
          title: "Aufgaben & Bereiche",
          text: "Deine Aufgaben zeigen ihre Bereiche als Tags. Hake sie der Reihe nach ab — die KI erklärt dir jede Aufgabe kurz.",
          visual: <TagsVisual />,
        },
        {
          title: "Dein Stundenzettel",
          text: "Der Ring zeigt, wie viel du im Monat schon geschafft hast — Ist von Soll, Pausen schon abgezogen.",
          visual: <RingVisual />,
        },
        {
          title: "Coins & Pokale sammeln",
          text: "Für Schichten, Aufgaben und Rundgänge gibt es Coins. Steig im Level auf und löse Prämien ein — unter Fortschritt.",
          visual: <CoinVisual />,
        },
        {
          title: "Frag die KI",
          text: "Unten einfach hinschreiben, was du brauchst — die KI trägt ein, plant und hilft dir sofort.",
          visual: <ChatVisual />,
        },
      ];

  const current = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Einführung">
      <div className="pop-in w-full max-w-sm rounded-[28px] bg-white p-7 shadow-pop">
        <div className="flex min-h-[92px] items-center justify-center">{current.visual}</div>
        <h2 className="mt-4 text-center text-[24px] font-bold leading-[1.08] tracking-tight">{current.title}</h2>
        <p className="mt-2.5 text-center text-[15px] leading-[1.5] text-soft">{current.text}</p>
        <div className="mt-6 flex items-center justify-center gap-1.5" aria-hidden>
          {steps.map((_, i) => (
            <span
              key={i}
              className={`h-2 rounded-full transition-all ${i === step ? "w-6 bg-primary" : "w-2 bg-line"}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => (last ? close() : setStep((s) => s + 1))}
          className="mt-6 w-full rounded-full bg-primary py-3.5 text-[15.5px] font-semibold text-white transition hover:bg-primary/85"
        >
          {last ? "Los geht's" : "Weiter"}
        </button>
        {!last && (
          <button
            type="button"
            onClick={close}
            className="mt-2 w-full rounded-full py-2.5 text-[14px] font-semibold text-soft transition hover:text-ink"
          >
            Überspringen
          </button>
        )}
      </div>
    </div>
  );
}
