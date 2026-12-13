"use client";

import { useCallback, useEffect, useState } from "react";
import Iris, { type IrisState } from "./Iris";

/**
 * Onboarding (Stefan, 11.12.2026): Beim ersten Betreten der App
 * eine Einführung aus Karten — per „Weiter" durchblättern,
 * überspringbar, je Rolle passend, nur EINMAL automatisch
 * (Status pro Konto im Browser gespeichert), später aus den
 * Einstellungen erneut aufrufbar (Event „schifta:open-onboarding").
 * Wenig Text, positive Sprache, keine Punkte-Menüs.
 */
type Step = { title: string; text: string; state: IrisState; spell?: string };

/**
 * Iris oben auf jeder Karte (Stefan, 13.12.2026): statt der blauen
 * Einzel-Grafiken eine einzige, ruhig animierte Iris. Auf der ersten
 * Karte schreibt sie „Los" — passend zu „Lass uns loslegen".
 */
function StepIris({ state, spell }: { state: IrisState; spell?: string }) {
  const [word, setWord] = useState<string | null>(null);
  useEffect(() => {
    if (!spell || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setWord(null);
      return;
    }
    let alive = true;
    const timers: number[] = [];
    const loop = () => {
      timers.push(window.setTimeout(() => alive && setWord(spell), 700));
      timers.push(window.setTimeout(() => alive && setWord(null), 3600));
      timers.push(window.setTimeout(() => alive && loop(), 6200));
    };
    loop();
    return () => {
      alive = false;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [spell]);
  return <Iris state={word ? "generating" : state} spell={word} size={96} />;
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
          state: "speaking",
          spell: "Los",
        },
        {
          title: "Aufgaben & Bereiche",
          text: "Jeder Einsatz hat Bereiche als Tags — dein Team hakt sie ab, mit Foto, wenn etwas auffällt. Die KI erklärt jede Aufgabe.",
          state: "analyzing",
        },
        {
          title: "Stundenzettel ohne Rätsel",
          text: "Der Ring zeigt Ist von Soll im Monat, Pausen sind schon abgezogen. Berichte und Rechnungen entstehen daraus per Tipp.",
          state: "thinking",
        },
        {
          title: "Coins, Pokale & Prämien",
          text: "Dein Team sammelt Coins für echte Leistung. Lege Prämien an und bestätige Einlösungen — im Bereich Fortschritt.",
          state: "reasoning",
        },
        {
          title: "Frag die KI",
          text: "Unten einfach hinschreiben — „Anna morgen 8 bis 16 Uhr“ — die KI plant, trägt ein und fragt nur kurz nach.",
          state: "listening",
        },
      ]
    : [
        {
          title: "Schicht starten",
          text: "Ein Tipp am Einsatzort — Zeit und Standort laufen, Pausen per Tipp. Am Ende: Feierabend, alles ist dokumentiert.",
          state: "speaking",
          spell: "Los",
        },
        {
          title: "Aufgaben & Bereiche",
          text: "Deine Aufgaben zeigen ihre Bereiche als Tags. Hake sie der Reihe nach ab — die KI erklärt dir jede Aufgabe kurz.",
          state: "analyzing",
        },
        {
          title: "Dein Stundenzettel",
          text: "Der Ring zeigt, wie viel du im Monat schon geschafft hast — Ist von Soll, Pausen schon abgezogen.",
          state: "thinking",
        },
        {
          title: "Coins & Pokale sammeln",
          text: "Für Schichten, Aufgaben und Rundgänge gibt es Coins. Steig im Level auf und löse Prämien ein — unter Fortschritt.",
          state: "reasoning",
        },
        {
          title: "Frag die KI",
          text: "Unten einfach hinschreiben, was du brauchst — die KI trägt ein, plant und hilft dir sofort.",
          state: "listening",
        },
      ];

  const current = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Einführung">
      <div className="pop-in w-full max-w-sm rounded-[28px] bg-white p-7 shadow-pop">
        <div className="flex min-h-[104px] items-center justify-center">
          <StepIris state={current.state} spell={current.spell} />
        </div>
        <h2 className="mt-4 text-center text-[24px] font-bold leading-[1.08] tracking-tight">{current.title}</h2>
        <p className="mt-2.5 text-center text-[15px] leading-[1.5] text-soft">{current.text}</p>
        <div className="mt-6 flex items-center justify-center gap-1.5" aria-hidden>
          {steps.map((_, i) => (
            <span
              key={i}
              className={`h-2 rounded-full transition-all ${i === step ? "w-6 bg-ink" : "w-2 bg-ink/15"}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => (last ? close() : setStep((s) => s + 1))}
          className="mt-6 w-full rounded-full bg-ink py-3.5 text-[15.5px] font-semibold text-paper transition hover:opacity-90 active:scale-[0.99]"
        >
          {step === 0 ? "Lass uns loslegen" : last ? "Los geht's" : "Weiter"}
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
