"use client";

/**
 * Farbwelt der Karte (M34): dieselben sechs Namen und Farben wie `CardLook` in `IdentityCard.swift`, Wahl bleibt auf dem Gerät.
 * Ohne eigene Wahl bekommt jede Person ihre Farbwelt aus dem Namen.
 */
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

export const CARD_LOOKS = {
  himmel: ["#7DC1FC", "#4B9BF0", "#F1DBAE"],
  lagune: ["#6FE0D2", "#2BB7C4", "#BFE8A8"],
  flieder: ["#C3A8FF", "#8B6CF2", "#FFC2DD"],
  koralle: ["#FFB199", "#FF7A6B", "#FFE0A3"],
  wiese: ["#A8E6A1", "#4FBF7A", "#F3E9A6"],
  abend: ["#FFA8C8", "#F0689B", "#A9B8FF"],
} as const;
export type CardLookName = keyof typeof CARD_LOOKS;

const KEY = "karte-farbe";
const names = Object.keys(CARD_LOOKS) as CardLookName[];
const fromName = (name: string) => names[Array.from(name).reduce((n, c) => (n * 31 + c.codePointAt(0)!) & 0xffff, 0) % names.length];
export const cardGradient = (l: CardLookName) => `linear-gradient(160deg, ${CARD_LOOKS[l][0]}, ${CARD_LOOKS[l][1]} 55%, ${CARD_LOOKS[l][2]})`;

export function useCardLook(name: string): [CardLookName | undefined, (l: CardLookName) => void] {
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    try { setChosen(localStorage.getItem(KEY) || ""); } catch { /* ohne Speicher gilt die Farbe aus dem Namen */ }
  }, []);
  const look = chosen in CARD_LOOKS ? (chosen as CardLookName) : name ? fromName(name) : undefined;
  const choose = (l: CardLookName) => {
    setChosen(l);
    try { localStorage.setItem(KEY, l); } catch { /* egal */ }
  };
  return [look, choose];
}

export function CardLookRow({ look, onChoose }: { look: CardLookName | undefined; onChoose: (l: CardLookName) => void }) {
  const { t } = useT();
  return (
    <div className="mx-auto mb-[18px] flex w-full max-w-[420px] justify-between" role="radiogroup" aria-label={t("look.title")}>
      {names.map((l) => (
        <button key={l} type="button" role="radio" aria-checked={look === l} aria-label={t(`look.${l}`)} title={t(`look.${l}`)} onClick={() => onChoose(l)} className="grid h-11 flex-1 place-items-center outline-none">
          <span className={`block h-[30px] w-[30px] rounded-full ${look === l ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : ""}`} style={{ background: cardGradient(l) }} />
        </button>
      ))}
    </div>
  );
}
