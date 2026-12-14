"use client";

import { useEffect, useState } from "react";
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
  { id: "hoert", state: "listening" },
  { id: "denkt", state: "reasoning" },
  { id: "plant", state: "generating" },
  { id: "fertig", state: "complete", spell: "Fertig" },
];

export default function IrisCharacter() {
  const { t } = useT();
  const { ref, seen } = useInView<HTMLElement>(0.35);
  const [mood, setMood] = useState(0);
  const [spell, setSpell] = useState<string | null>(null);
  const m = MOODS[mood];

  useEffect(() => {
    if (!seen) return;
    setSpell(m.spell || null);
    if (!m.spell) return;
    const id = window.setTimeout(() => setSpell(null), 2600);
    return () => window.clearTimeout(id);
  }, [seen, mood, m.spell]);

  return (
    <section ref={ref} className="irc site-keep" aria-labelledby="irc-h">
      <div className="irc-stage" aria-hidden>
        <span className="irc-glow" />
        <Iris state={seen ? m.state : "idle"} tone="farben" size={150} spell={spell} />
      </div>
      <div className="irc-copy">
        <h2 id="irc-h" className="irc-h">
          {serifLast(t("site.iris.h"))} <span className="lead-soft">{t("site.iris.soft")}</span>
        </h2>
        <p className="irc-p">{t(`site.iris.m.${m.id}.p`)}</p>
        <div className="irc-moods" role="group" aria-label={t("site.iris.moods")}>
          {MOODS.map((x, i) => (
            <button key={x.id} type="button" onClick={() => setMood(i)} aria-pressed={i === mood} className={`irc-mood ${i === mood ? "is-on" : ""}`}>
              {t(`site.iris.m.${x.id}`)}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
