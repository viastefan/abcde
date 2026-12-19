"use client";

import { useState, type CSSProperties } from "react";
import { ACCENTS, accentTones, LINK_BLUE, getAccent, setAccent } from "@/lib/accent";
import { useT } from "@/lib/i18n/client";

/** Farbe der App wählen. Wirkt sofort, überall, auf diesem Gerät. */
export default function AccentPicker() {
  const { t } = useT();
  const [hex, setHex] = useState(() => (typeof window === "undefined" ? LINK_BLUE : getAccent()));
  const pick = (h: string) => { setAccent(h); setHex(h); };
  return (
    <section className="mt-10">
      <h3 className="text-[20px] tracking-tight">{t("acc.title")}</h3>
      <div className="acc">
        {ACCENTS.map((a) => {
          const { l, d } = a.hex === LINK_BLUE ? { l: LINK_BLUE, d: LINK_BLUE } : accentTones(a.hex);
          const on = hex === a.hex;
          return (
            <button key={a.hex} type="button" aria-pressed={on} className={on ? "is-on" : ""} onClick={() => pick(a.hex)}>
              <i style={{ "--l": l, "--d": d } as CSSProperties}>
                {on && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
              </i>
              {t(a.key)}
            </button>
          );
        })}
      </div>
      <label className="acc-own">
        {t("acc.own")}
        <input type="color" value={hex} onChange={(e) => pick(e.target.value.toLowerCase())} />
      </label>
    </section>
  );
}
