"use client";

import { useEffect, useState } from "react";
import Iris, { type IrisState } from "./Iris";

/**
 * Iris-Momente (Stefan, 13.12.2026): Die Iris ist das einzige Zeichen
 * für Erfolg und Warten — nie ein statischer Text allein.
 *
 *  - IrisSuccess: statt eines Erfolgs-Satzes SCHREIBEN die Punkte ein
 *    kurzes Wort („Fertig", „Stark" …). Jedes Pop-up sieht anders aus:
 *    Wort und Bewegung kommen aus einem Mischbeutel (keine Wiederholung
 *    hintereinander), vier Choreografien (direkt · Wirbel · löst sich
 *    wieder auf · horcht erst). Bei „Bewegung reduzieren" steht das
 *    Wort als Text — nie ein leeres Pop-up. Das Wort steht immer auch
 *    für Screenreader im Dokument.
 *  - IrisLoader: kleine, lebendige Iris mit Text — überall, wo etwas
 *    lädt (statt nackter „Einen Moment …"-Zeile oder Grau-Gerüst).
 *    Lade-Farben (Stefan, 13.12.2026): Loader + Loop laufen im Ton
 *    „farben" — die Punkte tragen unterschiedliche, dezente Farben
 *    aus der Marken-Farbwelt statt Grau (s. Iris.tsx, FARBEN).
 */

/** Wörter höchstens 6 Zeichen: die Zeichenfläche der Iris ist 3,4 × Größe breit. */
const WORDS = ["Fertig", "Stark", "Sitzt", "Top", "Läuft", "Super", "Klasse", "Bereit", "Gelang"];

type Choreo = "direkt" | "wirbel" | "loest" | "horcht";
const CHOREOS: Choreo[] = ["direkt", "wirbel", "loest", "horcht"];

let wordBag: string[] = [];
let choreoBag: Choreo[] = [];
let lastWord = "";

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
function nextWord(): string {
  if (wordBag.length === 0) {
    wordBag = shuffle(WORDS);
    if (wordBag[wordBag.length - 1] === lastWord) wordBag.reverse();
  }
  lastWord = wordBag.pop() as string;
  return lastWord;
}
function nextChoreo(): Choreo {
  if (choreoBag.length === 0) choreoBag = shuffle(CHOREOS);
  return choreoBag.pop() as Choreo;
}

export function IrisSuccess({
  word,
  size = 58,
  className = "",
}: {
  /** Eigenes Wort (≤ 6 Zeichen); ohne Angabe kommt eines aus dem Mischbeutel. */
  word?: string;
  size?: number;
  className?: string;
}) {
  // Zufall erst nach dem Mount (kein Hydration-Unterschied).
  const [pick, setPick] = useState<{ word: string; choreo: Choreo } | null>(null);
  const [state, setState] = useState<IrisState>("generating");
  const [spell, setSpell] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const w = word || nextWord();
    const c = nextChoreo();
    setPick({ word: w, choreo: c });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReduced(true);
      return;
    }
    const timers: number[] = [];
    let tick = 0;
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    if (c === "direkt") {
      setState("generating");
      at(350, () => setSpell(w));
      at(2600, () => setState("complete"));
    } else if (c === "wirbel") {
      setState("reasoning");
      at(900, () => {
        setState("analyzing");
        setSpell(w);
      });
      at(2800, () => setState("complete"));
    } else if (c === "loest") {
      setState("thinking");
      at(500, () => setSpell(w));
      at(2300, () => {
        setSpell(null);
        setState("complete");
      });
    } else {
      setState("listening");
      tick = window.setInterval(() => setLevel(0.35 + 0.35 * Math.sin(Date.now() / 140)), 80);
      at(900, () => {
        window.clearInterval(tick);
        setLevel(0);
        setState("generating");
        setSpell(w);
      });
      at(2800, () => setState("complete"));
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      if (tick) window.clearInterval(tick);
    };
  }, [word]);

  const shown = pick?.word || word || "";
  return (
    <div className={`flex flex-col items-center ${className}`} role="status">
      <Iris state={state} tone="grau" size={size} spell={spell} level={level} />
      {reduced ? (
        <p className="mt-2 text-[22px] font-extrabold tracking-tight text-ink">{shown}</p>
      ) : (
        <span className="sr-only">{shown}</span>
      )}
    </div>
  );
}

/** Lade-Zustand: kleine, lebendige Iris mit Text. `inline` = Zeile statt Spalte. */
export function IrisLoader({
  text = "Einen Moment …",
  size = 30,
  inline = false,
  className = "",
}: {
  text?: string;
  size?: number;
  inline?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-center ${inline ? "flex-row gap-3 py-2" : "flex-col gap-2 py-6"} ${className}`}
      role="status"
      aria-live="polite"
    >
      <Iris state="thinking" tone="farben" size={size} />
      <p className="animate-rise text-[13.5px] font-medium text-soft">{text}</p>
    </div>
  );
}

/**
 * Lade-Schleife nur aus Punkten (Regel Stefan, 13.12.2026): Ein Lade-
 * oder Übergangsbildschirm trägt KEINE Zusätze — kein Logo, kein Kopf,
 * keine Unterzeile. Die Punkte schreiben nacheinander immer andere
 * kurze Wörter, lösen sich dazwischen auf und finden zum nächsten,
 * bis geladen ist. Reihenfolge jedes Mal neu gemischt. Bei „Bewegung
 * reduzieren" steht das aktuelle Wort ruhig als Text.
 */
const LOOP_WORDS = ["Gleich", "Plan", "Team", "Zeiten", "Objekt", "Läuft", "Fast", "Bereit", "Los", "Hallo", "Schicht"].filter((w) => w.length <= 6);

export function IrisLoop({ size = 64, className = "" }: { size?: number; className?: string }) {
  const [spell, setSpell] = useState<string | null>(null);
  const [word, setWord] = useState("");
  const [state, setState] = useState<IrisState>("thinking");
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const bag = shuffle(LOOP_WORDS);
    let i = 0;
    const timers: number[] = [];
    const red = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(red);
    const step = () => {
      const w = bag[i % bag.length];
      i++;
      setWord(w);
      setState(i % 2 ? "generating" : "analyzing");
      setSpell(w);
      timers.push(
        window.setTimeout(() => {
          setSpell(null);
          setState("thinking");
          timers.push(window.setTimeout(step, 650));
        }, 1700),
      );
    };
    timers.push(window.setTimeout(step, red ? 0 : 300));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  return (
    <div className={`flex flex-col items-center ${className}`} role="status" aria-live="polite">
      <Iris state={state} tone="farben" size={size} spell={reduced ? null : spell} />
      {reduced ? (
        <p className="mt-2 text-[22px] font-extrabold tracking-tight text-ink">{word}</p>
      ) : (
        <span className="sr-only">{word || "Lädt"}</span>
      )}
    </div>
  );
}
