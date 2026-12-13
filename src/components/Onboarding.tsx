"use client";

import { useCallback, useEffect, useState } from "react";
import Iris, { type IrisState } from "./Iris";
import DotsIcon from "./DotsIcon";
import { getThemeMode, setThemeMode, type ThemeMode } from "@/lib/theme";

/**
 * Onboarding (Stefan, 11.12.2026): Beim ersten Betreten der App
 * eine Einführung aus Karten — per „Weiter" durchblättern,
 * überspringbar, je Rolle passend, nur EINMAL automatisch
 * (Status pro Konto im Browser gespeichert), später aus den
 * Einstellungen erneut aufrufbar (Event „schifta:open-onboarding").
 * Wenig Text, positive Sprache, keine Punkte-Menüs.
 */
type Step = { title: string; text: string; state: IrisState; spells: string[]; icon: string };

/**
 * Iris oben auf jeder Karte (Stefan, 13.12.2026): Sie zeigt je Karte eine
 * eigene Folge aus Wörtern und Formen („icon:…" — Uhr, Haken, Ring, eine
 * kleine App-Oberfläche …), nie immer dasselbe. Wort oder Form steht kurz,
 * dann wird sie wieder Kugel, dann kommt das Nächste.
 */
function StepIris({ state, spells }: { state: IrisState; spells: string[] }) {
  const [word, setWord] = useState<string | null>(null);
  const seq = spells.join("|");
  useEffect(() => {
    if (!seq || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setWord(null);
      return;
    }
    const list = seq.split("|");
    let alive = true;
    let i = 0;
    const timers: number[] = [];
    const next = (delay: number) => {
      timers.push(
        window.setTimeout(() => {
          if (!alive) return;
          setWord(list[i % list.length]);
          i += 1;
          timers.push(window.setTimeout(() => alive && setWord(null), 2500));
          next(3500);
        }, delay),
      );
    };
    setWord(null);
    next(450);
    return () => {
      alive = false;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [seq]);
  return <Iris state={word ? "generating" : state} spell={word} size={64} tone="farben" />;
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
  // Erst die Frage nach Hell oder Dunkel (13.12.2026), dann die Karten.
  const [askTheme, setAskTheme] = useState(true);
  const [mode, setMode] = useState<ThemeMode>("system");

  useEffect(() => {
    try {
      if (!localStorage.getItem(key)) {
        setMode(getThemeMode());
        setAskTheme(true);
        setOpen(true);
      }
    } catch {
      /* Speicher nicht verfügbar — Einführung einfach nicht zeigen. */
    }
    const onOpen = () => {
      setStep(0);
      setAskTheme(false);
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
          spells: ["Hallo", "icon:pin", "Live", "icon:team", "Los"], icon: "/icons3d/home.png"
        },
        {
          title: "Aufgaben & Bereiche",
          text: "Jeder Einsatz hat Bereiche als Tags — dein Team hakt sie ab, mit Foto, wenn etwas auffällt. Die KI erklärt jede Aufgabe.",
          state: "analyzing",
          spells: ["icon:list", "Bereiche", "icon:check", "icon:camera", "Erledigt"], icon: "/icons3d/aufgaben.png"
        },
        {
          title: "Stundenzettel ohne Rätsel",
          text: "Der Ring zeigt Ist von Soll im Monat, Pausen sind schon abgezogen. Berichte und Rechnungen entstehen daraus per Tipp.",
          state: "thinking",
          spells: ["icon:ring", "Ist / Soll", "icon:ui", "icon:clock", "Bericht"], icon: "/icons3d/uhr.png"
        },
        {
          title: "Punkte und Prämien",
          text: "Dein Team sammelt Punkte für echte Leistung. Lege Prämien an und bestätige Einlösungen — im Bereich Fortschritt.",
          state: "reasoning",
          spells: ["icon:star", "Punkte", "Prämie", "icon:bolt"], icon: "/icons3d/pokal.png"
        },
        {
          title: "Frag die KI",
          text: "Unten einfach hinschreiben — „Anna morgen 8 bis 16 Uhr“ — die KI plant, trägt ein und fragt nur kurz nach.",
          state: "listening",
          spells: ["icon:chat", "Frag mich", "icon:calendar", "8 – 16 Uhr", "Fertig"], icon: "/icons3d/chat.png"
        },
      ]
    : [
        {
          title: "Schicht starten",
          text: "Ein Tipp am Einsatzort — Zeit und Standort laufen, Pausen per Tipp. Am Ende: Feierabend, alles ist dokumentiert.",
          state: "speaking",
          spells: ["Hallo", "icon:pin", "Start", "icon:clock", "Los"], icon: "/icons3d/home.png"
        },
        {
          title: "Aufgaben & Bereiche",
          text: "Deine Aufgaben zeigen ihre Bereiche als Tags. Hake sie der Reihe nach ab — die KI erklärt dir jede Aufgabe kurz.",
          state: "analyzing",
          spells: ["icon:list", "Bereiche", "icon:check", "icon:camera", "Erledigt"], icon: "/icons3d/aufgaben.png"
        },
        {
          title: "Dein Stundenzettel",
          text: "Der Ring zeigt, wie viel du im Monat schon geschafft hast — Ist von Soll, Pausen schon abgezogen.",
          state: "thinking",
          spells: ["icon:ring", "Ist / Soll", "icon:ui", "icon:clock", "Pause"], icon: "/icons3d/uhr.png"
        },
        {
          title: "Punkte sammeln",
          text: "Für Schichten, Checklisten und Rundgänge gibt es Punkte. Steig eine Stufe auf und löse Prämien ein — unter Fortschritt.",
          state: "reasoning",
          spells: ["icon:star", "Punkte", "Stufe", "icon:bolt"], icon: "/icons3d/pokal.png"
        },
        {
          title: "Frag die KI",
          text: "Unten einfach hinschreiben, was du brauchst — die KI trägt ein, plant und hilft dir sofort.",
          state: "listening",
          spells: ["icon:chat", "Frag mich", "icon:calendar", "Hilfe", "Fertig"], icon: "/icons3d/chat.png"
        },
      ];

  const pick = (m: ThemeMode) => {
    setMode(m);
    setThemeMode(m);
  };

  if (askTheme) {
    const opts: { m: ThemeMode; label: string }[] = [
      { m: "hell", label: "Hell" },
      { m: "dunkel", label: "Dunkel" },
    ];
    return (
      <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Erscheinungsbild wählen">
        <div className="pop-in w-full max-w-sm rounded-[28px] bg-white p-7 shadow-pop">
          <h2 className="text-center text-[24px] font-bold leading-[1.08]">Hell oder dunkel?</h2>
          <p className="mt-2.5 text-center text-[15px] leading-[1.5] text-soft">Such dir aus, wie Schifta für dich aussieht. Du kannst es jederzeit in den Einstellungen ändern.</p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            {opts.map((o) => (
              <button key={o.m} type="button" onClick={() => pick(o.m)} className={`thm-opt ${mode === o.m ? "is-on" : ""}`} aria-pressed={mode === o.m}>
                <span className={`thm-prev is-${o.m}`} aria-hidden>
                  <span className="thm-bar" />
                  <span className="thm-card"><i /><i /></span>
                  <span className="thm-card is-sm"><i /></span>
                </span>
                <span className="thm-label">{o.label}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => pick("system")} className={`thm-sys ${mode === "system" ? "is-on" : ""}`}>
            Wie mein Gerät
          </button>
          <button
            type="button"
            onClick={() => setAskTheme(false)}
            className="mt-5 w-full rounded-full bg-ink py-3 text-[15.5px] font-semibold text-paper transition hover:opacity-90 active:scale-[0.99]"
          >
            Weiter
          </button>
        </div>
      </div>
    );
  }

  const current = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Einführung">
      <div className="pop-in w-full max-w-sm rounded-[28px] bg-white p-7 shadow-pop">
        <div className="ob-art" key={step}>
          <span className="ob-art-icon">
            <DotsIcon src={current.icon} size={92} />
          </span>
          <span className="ob-art-iris">
            <StepIris state={current.state} spells={current.spells} />
          </span>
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
          className="mt-6 w-full rounded-full bg-ink py-3 text-[15.5px] font-semibold text-paper transition hover:opacity-90 active:scale-[0.99]"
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
