"use client";

import { useHomeCard, type HomeCard } from "@/lib/homeCards";

/** Schalter in den Einstellungen: Dashboard-Karte wieder anzeigen. */
export default function HomeCardSwitch({ id, label }: { id: HomeCard; label: string }) {
  const [on, set] = useHomeCard(id);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        set(!on);
      }}
      className={`relative h-[30px] w-[52px] shrink-0 rounded-full transition ${on ? "bg-primary" : "bg-line"}`}
    >
      <span className={`absolute top-[3px] h-[24px] w-[24px] rounded-full bg-white shadow transition-all ${on ? "left-[25px]" : "left-[3px]"}`} />
    </button>
  );
}
