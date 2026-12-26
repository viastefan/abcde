"use client";

/**
 * Avatar selbst gestalten (Stefan, 26.12.2026, 13:52), gleich wie AvatarStudio.swift auf dem iPhone: oben das Bild, darunter wählt man
 * Merkmale am eigenen Gesicht. Gezeichnet wird unter /api/avatar, die Kacheln eines Merkmals kommen als ein einziges Bild.
 */
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { COLORS, PARTS, SHEET_COLUMNS, START, type Make } from "@/lib/avatar/lists";
import Sheet from "./Sheet";

const url = (m: Make, extra: string, without?: string) =>
  `/api/avatar?${new URLSearchParams(Object.entries(m).filter(([k, v]) => k !== without && START[k] !== v).sort(([a], [b]) => a.localeCompare(b)))}&${extra}`;
const any = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)];
const LONG = new Set(["bob", "bobPart", "fringe", "long", "wavy", "halfUp", "ponytail", "braid", "twinBraids", "lowBun", "topKnot", "spaceBuns", "curly", "curlyBob", "puffs", "boxBraids", "capLong", "beanieLong", "bucketHatBob", "sunHat", "headscarf"]);
const HATS = new Set(["headband", "headscarf", "headwrap", "turban", "cap", "capLong", "beanie", "beanieLong", "beret", "bucketHat", "bucketHatBob", "sunHat"]);

/** Zufällig, aber stimmig: Extras bleiben selten, das Gesicht freundlich. */
export function randomMake(): Make {
  const m: Make = Object.fromEntries(Object.entries({ ...PARTS, ...COLORS }).map(([k, l]) => [k, any(l)]));
  return {
    ...m, hairColor: any(COLORS.hairColor.slice(0, 12)), background: any(COLORS.background.slice(0, 8)), mouth: any(PARTS.mouth.slice(0, 8)), eyes: any(PARTS.eyes.slice(0, 6)), brows: any(["soft", "lifted", "raised", "none"]),
    beard: LONG.has(m.hair) || Math.random() > 0.33 ? "none" : m.beard, glasses: Math.random() < 0.33 ? any(["panto", "square", "browline", "catEye"]) : "none",
    details: Math.random() < 0.25 ? any(["freckles", "dimples", "blush"]) : "none", earrings: Math.random() < 0.25 ? "stud" : "none", hearing: "none",
  };
}

/** Beim Ändern bleibt das alte Bild stehen, bis das neue da ist. */
function Face({ make, className }: { make: Make; className?: string }) {
  const next = url(make, "size=512"), [shown, setShown] = useState(next);
  useEffect(() => {
    let live = true;
    const i = new Image();
    i.onload = () => live && setShown(next);
    i.src = next;
    return () => { live = false; };
  }, [next]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={shown} alt="" draggable={false} className={className} style={{ background: `#${make.background}` }} />;
}

const TABS: [string, [string, boolean][]][] = [
  ["hair", [["hairColor", true], ["hair", false], ["headwear", true]]],
  ["face", [["skin", true], ["head", false], ["nose", false], ["details", false]]],
  ["eyes", [["eyes", false], ["brows", false], ["glasses", false], ["glassesColor", true]]],
  ["mouth", [["mouth", false], ["beard", false]]],
  ["clothes", [["clothesColor", true], ["clothes", false], ["accent", true], ["bust", false]]],
  ["extras", [["background", true], ["earrings", false], ["hearing", false]]],
];

export default function AvatarStudio({ open, start, busy, onClose, onDone }: { open: boolean; /** Der zuletzt gestaltete Avatar. */ start?: Make | null; busy?: boolean; onClose: () => void; onDone: (m: Make) => void }) {
  const { t } = useT();
  const [make, setMake] = useState<Make>(START);
  const [past, setPast] = useState<Make[]>([]);
  const [tab, setTab] = useState(0);
  const was = useRef(false);
  useEffect(() => {
    if (open && !was.current) { setMake(start ? { ...START, ...start } : randomMake()); setPast([]); setTab(0); }
    was.current = open;
  }, [open, start]);
  const set = (m: Make) => { setPast((p) => [...p.slice(-39), make]); setMake(m); };
  const rows = TABS[tab][1].filter(([k]) => (k === "headwear" ? HATS.has(make.hair) : k === "glassesColor" ? make.glasses !== "none" : true));
  const round = "grid h-11 w-11 place-items-center rounded-full bg-white text-[#16263b] transition active:scale-95";
  return (
    <Sheet open={open} onClose={onClose} label={t("av.title")} title={t("av.title")} tone="paper" size="lg">
      <div className="flex flex-col gap-4 pb-4">
        <div className="sticky top-0 z-10 overflow-hidden rounded-[28px]" style={{ background: `#${make.background}` }}>
          <Face make={make} className="mx-auto block h-[230px] w-[230px] object-cover" />
          <div className="absolute bottom-3 right-3 flex gap-2">
            {past.length > 0 && (
              <button type="button" className={round} aria-label={t("av.undo")} onClick={() => { setMake(past[past.length - 1]); setPast((p) => p.slice(0, -1)); }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
              </button>
            )}
            <button type="button" className={round} aria-label={t("av.shuffle")} onClick={() => set(randomMake())}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 7h3.500c2 0 3.200 1 4.300 2.700l2.400 4.600C14.300 16 15.500 17 17.500 17H21M18 14l3 3-3 3M3 17h3.500c1.400 0 2.400-.5 3.200-1.400M14 8.600C15 7.500 16 7 17.500 7H21M18 4l3 3-3 3" /></svg>
            </button>
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="tablist">
          {TABS.map(([k], i) => (
            <button key={k} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)} className="h-10 flex-none rounded-full px-4 text-[15px] font-semibold transition" style={tab === i ? { background: "#5d7a98", color: "#fff" } : { background: "var(--color-fill, rgb(0 0 0 / .05))" }}>
              {t(`av.tab.${k}`)}
            </button>
          ))}
        </div>
        {rows.map(([part, color]) => (
          <section key={part} className="flex flex-col gap-2.5">
            <h3 className="text-[16px] font-medium text-soft">{t(`av.${part}`)}</h3>
            {color ? (
              <div className="flex flex-wrap gap-2.5">
                {COLORS[part].map((c) => (
                  <button key={c} type="button" aria-label={`${t(`av.${part}`)} #${c}`} aria-pressed={make[part] === c} onClick={() => set({ ...make, [part]: c })} className="h-10 w-10 rounded-full transition" style={{ background: `#${c}`, boxShadow: make[part] === c ? "0 0 0 3px var(--color-paper, #fff), 0 0 0 5.5px var(--color-ink, #16263b)" : "inset 0 0 0 1px rgb(0 0 0 / .1)" }} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {PARTS[part].map((v, i) => {
                  const lines = Math.ceil(PARTS[part].length / SHEET_COLUMNS), y = Math.floor(i / SHEET_COLUMNS);
                  return (
                    <button
                      key={v} type="button" aria-label={`${t(`av.${part}`)} ${i + 1}`} aria-pressed={make[part] === v} onClick={() => set({ ...make, [part]: v })} className="aspect-square rounded-[20px] transition active:scale-95"
                      style={{
                        backgroundColor: `#${make.background}`, backgroundImage: `url("${url(make, `sheet=${part}`, part)}")`, backgroundSize: `${SHEET_COLUMNS * 100}% ${lines * 100}%`,
                        backgroundPosition: `${((i % SHEET_COLUMNS) / (SHEET_COLUMNS - 1)) * 100}% ${lines > 1 ? (y / (lines - 1)) * 100 : 0}%`, boxShadow: make[part] === v ? "0 0 0 3px #5d7a98" : undefined,
                      }}
                    />
                  );
                })}
              </div>
            )}
          </section>
        ))}
        <button type="button" disabled={busy} onClick={() => onDone(make)} className="sticky bottom-0 h-12 rounded-full text-[17px] font-semibold text-white disabled:opacity-60" style={{ background: "#5d7a98" }}>{t("av.use")}</button>
      </div>
    </Sheet>
  );
}
