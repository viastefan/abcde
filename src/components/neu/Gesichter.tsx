import type { CSSProperties } from "react";
import s from "./gesichter.module.css";

/** Runde Profilbilder der Beispielnamen, dicht gestapelt wie im Plan der App (Stefan, 31.12.2026). Symbolbilder, siehe public/kugel/CREDITS.md. */
const WER: Record<string, [string, string, string]> = {
  Lena: ["p20", "50% 22%", "175%"], Petra: ["p03", "48% 6%", "165%"], Marco: ["p17", "52% 40%", "125%"], Kerstin: ["p13", "46% 8%", "165%"], Jonas: ["p14", "50% 4%", "190%"], Amir: ["p22", "50% 30%", "130%"], Anna: ["p19", "50% 26%", "190%"],
};
/** Das Profilbild als Hintergrund, für Plätze mit eigener Form. */
export const gesicht = (name: string): CSSProperties => { const [bild, lage, weit] = WER[name.split(" ")[0]] ?? WER.Lena; return { backgroundImage: `url(/kugel/${bild}.webp)`, backgroundPosition: lage, backgroundSize: weit, backgroundRepeat: "no-repeat" }; };
export default function Gesichter({ wer, size = 26, neu }: { wer: string[]; size?: number; /** dieses Gesicht kommt gerade dazu */ neu?: string }) {
  return <span className={s.reihe} style={{ "--g": `${size}px` } as CSSProperties}>{wer.map((w) => <i key={w} data-neu={w === neu || undefined} style={gesicht(w)} />)}</span>;
}
