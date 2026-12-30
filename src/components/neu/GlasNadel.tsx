import { useId } from "react";

/** Die Glas-Nadel aus der App (GoogleMap.tsx `pinIcon`, iPhone `GlassPin`): heller, leicht durchscheinender Tropfen mit hellblauer Perle. */
export default function GlasNadel({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={className} viewBox="-7 -4 60 70" aria-hidden focusable="false">
      <defs>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".96" /><stop offset="1" stopColor="#e3f0fe" stopOpacity=".84" /></linearGradient>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7dbcfa" /><stop offset="1" stopColor="#4b9bf0" /></linearGradient>
      </defs>
      <path d="M10.07 42.02A23 23 0 1 1 35.93 42.02Q29.46 46.42 25.3 53.59Q23 55.89 20.7 53.59Q16.54 46.42 10.07 42.02Z" fill={`url(#${id}g)`} stroke="#fff" strokeOpacity=".95" />
      <circle cx="23" cy="23" r="9.2" fill={`url(#${id}p)`} />
    </svg>
  );
}
