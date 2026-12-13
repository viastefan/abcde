"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { prefersReducedMotion } from "./useInView";

/**
 * Live-Ausschnitt „Mit KI steuern“ — nachgebaut aus AiControl.tsx
 * (aik-Kacheln mit 3D-Icons). Ein Tipp stellt die Frage; Iris denkt
 * kurz und antwortet Wort für Wort. Demo-Antworten, kein Modellaufruf.
 */
type Ask = { k: "team" | "tasks" | "hours"; icon: string; tone: string };
const ASKS: Ask[] = [
  { k: "team", icon: "team", tone: "blue" },
  { k: "tasks", icon: "aufgaben", tone: "yellow" },
  { k: "hours", icon: "uhr", tone: "sky" },
];
const CREW = [
  { n: "Ana", c: "#2545D3", ink: "#fff" },
  { n: "Jonas", c: "#8AAFF6", ink: "#131722" },
  { n: "Marta", c: "#1A8CFF", ink: "#fff" },
  { n: "Ilir", c: "#131722", ink: "#f4f3ee" },
];

export default function LiveAi() {
  const { t } = useT();
  const [ask, setAsk] = useState<Ask["k"] | null>(null);
  const [phase, setPhase] = useState<"idle" | "think" | "say">("idle");
  const [words, setWords] = useState(0);

  const answer = ask ? t(`site.live.ai.${ask}.a`) : "";
  const total = answer.split(" ").length;

  useEffect(() => {
    if (!ask) return;
    if (prefersReducedMotion()) {
      setPhase("say");
      setWords(Infinity);
      return;
    }
    setPhase("think");
    setWords(0);
    const t1 = window.setTimeout(() => setPhase("say"), 900);
    return () => window.clearTimeout(t1);
  }, [ask]);

  useEffect(() => {
    if (phase !== "say" || words >= total) return;
    const id = window.setTimeout(() => setWords((w) => w + 1), 55);
    return () => window.clearTimeout(id);
  }, [phase, words, total]);

  return (
    <div className="lv-phone">
      <div className="lv-card rounded-[30px] p-5">
        <div className="flex items-center gap-3.5">
          <span className={`lv-orb ${phase === "think" ? "is-think" : ""}`} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="lv-ai-h">{phase === "think" ? t("site.live.ai.thinking") : t("site.live.ai.head")}</p>
            <p className="mt-0.5 text-[14px] font-semibold text-soft">{t("site.live.ai.sub")}</p>
          </div>
        </div>

        {!ask ? (
          <div className="lv-ai-grid">
            {ASKS.map((a, i) => (
              <button
                key={a.k}
                type="button"
                onClick={() => setAsk(a.k)}
                className={`aik-tile aik-${a.tone} ${i === 0 ? "lv-ai-wide" : ""}`}
                style={{ ["--i" as string]: i }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/icons3d/${a.icon}.png`} alt="" aria-hidden className="aik-ic" />
                <span className="aik-tl">{t(`site.live.ai.${a.k}.q`)}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-4">
            <p className="lv-q ml-auto w-fit max-w-[85%] rounded-[20px] px-4 py-2.5 text-[15px] font-semibold">{t(`site.live.ai.${ask}.q`)}</p>
            <div className="lv-reply mt-3 rounded-[22px] p-4" aria-live="polite">
              {phase === "think" ? (
                <span className="lv-dots" aria-label={t("site.live.ai.thinking")}><i /><i /><i /></span>
              ) : (
                <>
                  <p className="text-[16px] font-semibold leading-[1.5]">{answer.split(" ").slice(0, words).join(" ")}</p>
                  {ask === "team" && words >= total && (
                    <ul className="mt-3 flex flex-col gap-1.5">
                      {CREW.map((p, i) => (
                        <li key={p.n} className="lv-crew" style={{ ["--i" as string]: i }}>
                          <span className="lv-face" style={{ background: p.c, color: p.ink }}>{p.n[0]}</span>
                          <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{p.n}</span>
                          <span className="truncate text-[14px] font-semibold text-soft">{t(`site.live.ai.team.${i}`)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
            <button type="button" onClick={() => { setAsk(null); setPhase("idle"); }} className="mt-3 text-[15px] font-bold text-soft transition hover:text-ink">
              {t("site.live.ai.again")}
            </button>
          </div>
        )}
      </div>
      <p className="lv-hint">{t("site.live.tap")}</p>
    </div>
  );
}
