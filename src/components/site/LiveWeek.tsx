"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * Live-Ausschnitt „Wochenplan“ — die Woche als Tagesleiste, darunter
 * die Einsätze des gewählten Tags. Antippen wechselt den Tag.
 * Demo-Daten: Objekte und Namen sind ausgedacht.
 */
type Shift = { from: string; to: string; obj: number; who: string; tone: "a" | "b" | "c" };
const WEEK: Shift[][] = [
  [
    { from: "06:00", to: "09:30", obj: 0, who: "Ana", tone: "a" },
    { from: "07:00", to: "11:00", obj: 1, who: "Jonas", tone: "b" },
    { from: "17:30", to: "20:00", obj: 2, who: "Marta", tone: "c" },
  ],
  [
    { from: "06:00", to: "09:30", obj: 0, who: "Ana", tone: "a" },
    { from: "18:00", to: "21:00", obj: 3, who: "Ilir", tone: "b" },
  ],
  [
    { from: "05:30", to: "08:30", obj: 1, who: "Jonas", tone: "b" },
    { from: "06:00", to: "09:30", obj: 0, who: "Marta", tone: "a" },
    { from: "16:00", to: "19:00", obj: 2, who: "Ana", tone: "c" },
    { from: "18:00", to: "21:00", obj: 3, who: "Ilir", tone: "b" },
  ],
  [
    { from: "06:00", to: "09:30", obj: 0, who: "Ana", tone: "a" },
    { from: "17:30", to: "20:00", obj: 2, who: "Jonas", tone: "c" },
  ],
  [
    { from: "06:00", to: "09:30", obj: 0, who: "Marta", tone: "a" },
    { from: "07:00", to: "11:00", obj: 1, who: "Ilir", tone: "b" },
    { from: "13:00", to: "16:00", obj: 3, who: "Ana", tone: "c" },
  ],
  [{ from: "08:00", to: "12:00", obj: 3, who: "Jonas", tone: "b" }],
  [],
];
const FACE: Record<string, [string, string]> = {
  Ana: ["#1a1916", "#fff"],
  Jonas: ["#f1ece3", "#1c1b19"],
  Marta: ["#c2581f", "#fff"],
  Ilir: ["#1c1b19", "#fafafa"],
};

export default function LiveWeek() {
  const { t } = useT();
  const [day, setDay] = useState(2);
  const days = t("site.live.week.days").split(",");
  const list = WEEK[day];

  return (
    <div className="lv-phone">
      <div className="lv-card rounded-[30px] p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[19px] font-extrabold tracking-[-0.03em]">{t("site.live.week.title")}</p>
          <p className="text-[14px] font-semibold tabular-nums text-soft">{t("site.live.week.count", { n: list.length })}</p>
        </div>
        <div className="lv-days mt-4" role="tablist" aria-label={t("site.live.week.title")}>
          {days.map((d, i) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={day === i}
              onClick={() => setDay(i)}
              className={`lv-day ${day === i ? "is-on" : ""}`}
            >
              <span className="lv-day-w">{d}</span>
              <span className="lv-day-n tabular-nums">{7 + i}</span>
              <span className="lv-day-dots" aria-hidden>
                {WEEK[i].slice(0, 3).map((_, j) => <i key={j} />)}
              </span>
            </button>
          ))}
        </div>
        <ul key={day} className="mt-4 flex min-h-[214px] flex-col gap-2" role="tabpanel">
          {list.length === 0 && <li className="lv-swap py-8 text-center text-[15px] font-semibold text-soft">{t("site.live.week.free")}</li>}
          {list.map((s, i) => (
            <li key={i} className={`lv-shift lv-tone-${s.tone}`} style={{ ["--i" as string]: i }}>
              <span className="lv-shift-time tabular-nums">
                <b>{s.from}</b>
                <span>{s.to}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{t(`site.live.week.obj${s.obj}`)}</span>
                <span className="block truncate text-[14px] font-semibold text-soft">{s.who}</span>
              </span>
              <span className="lv-face" style={{ background: FACE[s.who][0], color: FACE[s.who][1] }} aria-hidden>{s.who[0]}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="lv-hint">{t("site.live.tap")}</p>
    </div>
  );
}
