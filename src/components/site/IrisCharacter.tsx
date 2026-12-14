"use client";

import { useEffect, useRef, useState } from "react";
import Iris, { type IrisState } from "@/components/Iris";
import { useT } from "@/lib/i18n/client";
import { useInView } from "./useInView";
import { serifLast } from "@/lib/splitLead";

/**
 * Iris als Charakter (Stefan, 14.12.2026, 00:59 Uhr): die KI von Schifta
 * stellt sich vor — groß, mit Stimmungen zum Antippen. Beim ersten
 * Sichtbarwerden schreibt sie mit ihren Punkten „Hallo".
 */
const MOODS: { id: string; state: IrisState; spell?: string }[] = [
  { id: "hallo", state: "speaking", spell: "Hallo" },
  { id: "hoert", state: "listening", spell: "Ja" },
  { id: "denkt", state: "reasoning", spell: "Hmm" },
  { id: "plant", state: "generating", spell: "Plan" },
  { id: "fertig", state: "complete", spell: "Fertig" },
];
/** Punkte, die um Iris kreisen (Logo-Punkte, drei Bahnen). */
const ORBIT = Array.from({ length: 18 }, (_, i) => ({
  ring: i % 3,
  delay: -(i * 1.7),
  size: 3 + ((i * 7) % 5),
  tone: i % 4 === 0 ? "c" : i % 4 === 1 ? "i" : "s",
}));

export default function IrisCharacter() {
  const { t } = useT();
  const { ref, seen, visible } = useInView<HTMLElement>(0.35);
  const [mood, setMood] = useState(0);
  const [spell, setSpell] = useState<string | null>(null);
  const m = MOODS[mood];
  const [auto, setAuto] = useState(true);
  const stage = useRef<HTMLDivElement | null>(null);

  // Von selbst durch die Stimmungen, solange sichtbar und niemand tippt.
  useEffect(() => {
    if (!seen || !visible || !auto) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setMood((x) => (x + 1) % MOODS.length), 3600);
    return () => window.clearInterval(id);
  }, [seen, visible, auto]);

  useEffect(() => {
    if (!seen) return;
    setSpell(m.spell || null);
    if (!m.spell) return;
    const id = window.setTimeout(() => setSpell(null), 2400);
    return () => window.clearTimeout(id);
  }, [seen, mood, m.spell]);

  // Die Bühne neigt sich zum Zeiger (nur Maus, nie bei Reduce Motion).
  function tilt(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || !stage.current) return;
    const r = stage.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    stage.current.style.setProperty("--rx", `${(-y * 10).toFixed(2)}deg`);
    stage.current.style.setProperty("--ry", `${(x * 12).toFixed(2)}deg`);
  }

  return (
    <section ref={ref} className="irc site-keep" aria-labelledby="irc-h">
      <div
        ref={stage}
        className={`irc-stage irc-m-${m.id}`}
        aria-hidden
        onPointerMove={tilt}
        onPointerLeave={() => {
          stage.current?.style.setProperty("--rx", "0deg");
          stage.current?.style.setProperty("--ry", "0deg");
        }}
      >
        <span className="irc-glow" />
        <span className="irc-orbit">
          {ORBIT.map((o, i) => (
            <i key={i} className={`irc-dot irc-r${o.ring} irc-t${o.tone}`} style={{ animationDelay: `${o.delay}s`, width: o.size, height: o.size }} />
          ))}
        </span>
        <span className="irc-pulse" />
        <span className="irc-core">
          <Iris state={seen ? m.state : "idle"} tone="farben" size={170} spell={spell} />
        </span>
      </div>
      <div className="irc-copy">
        <h2 id="irc-h" className="irc-h">
          {serifLast(t("site.iris.h"))} <span className="lead-soft">{t("site.iris.soft")}</span>
        </h2>
        <p className="irc-p">{t(`site.iris.m.${m.id}.p`)}</p>
        <div className="irc-moods" role="group" aria-label={t("site.iris.moods")}>
          {MOODS.map((x, i) => (
            <button key={x.id} type="button" onClick={() => {
                setAuto(false);
                setMood(i);
              }} aria-pressed={i === mood} className={`irc-mood ${i === mood ? "is-on" : ""}`}>
              {t(`site.iris.m.${x.id}`)}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
