/**
 * Unikat-Zeichen (Stefan, 22.12.2026): eigene, ruhige Formen statt Standard-Icons. Mehrfarbig in gedeckten
 * Tönen passend zum System (Blau, Lavendel, Pfirsich, Salbei, Sand), leicht körnig wie gemalt, alle gleich groß.
 * Reine SVG-Bausteine ohne Skript.
 */
export type UnikatName = "kreuz" | "scheiben" | "ringe" | "bogen" | "kristall" | "kugel" | "sonne" | "stufen" | "tropfen" | "fenster";

const FARBE: Record<UnikatName, [string, string, string]> = {
  kreuz: ["#f0b89a", "#c59ad6", "#536c87"],
  scheiben: ["#b7b4a7", "#587390", "#c9a7dc"],
  ringe: ["#e8b58a", "#7f8fe0", "#3d56c4"],
  bogen: ["#b9c79a", "#aaa798", "#4c637c"],
  kristall: ["#5d7a98", "#5560c8", "#607d9c"],
  kugel: ["#f1c3a0", "#5e7a99", "#2f49b8"],
  sonne: ["#607e9d", "#e8a58e", "#7f8fe0"],
  stufen: ["#c7a0d8", "#6f86e6", "#2a3a8f"],
  tropfen: ["#bebbb0", "#57718e", "#3d56c4"],
  fenster: ["#617e9e", "#617e9e", "#5b6fd6"],
};

function Form({ n, f }: { n: UnikatName; f: string }) {
  switch (n) {
    case "kreuz": return <path fill={f} d="M24 6c5 0 8 3.5 8 8v2h2c4.5 0 8 3 8 8s-3.5 8-8 8h-2v2c0 4.5-3 8-8 8s-8-3.5-8-8v-2h-2c-4.5 0-8-3-8-8s3.500-8 8-8h2v-2c0-4.500 3-8 8-8z" />;
    case "scheiben": return <g fill={f}><ellipse cx="24" cy="13" rx="15" ry="5.5" /><ellipse cx="24" cy="24" rx="15" ry="5.5" opacity=".86" /><ellipse cx="24" cy="35" rx="15" ry="5.5" opacity=".72" /></g>;
    case "ringe": return <g fill="none" stroke={f} strokeWidth="5.5"><circle cx="18" cy="24" r="11" /><circle cx="30" cy="24" r="11" opacity=".8" /></g>;
    case "bogen": return <g fill="none" stroke={f} strokeLinecap="round"><path d="M10 40V24a14 14 0 0 1 28 0v16" strokeWidth="6" /><path d="M19 40V25a5 5 0 0 1 10 0v15" strokeWidth="5" opacity=".7" /></g>;
    case "kristall": return <g fill={f}><path d="M14 8l10 6v24l-10-7z" /><path d="M24 22l12-8v15l-12 9z" opacity=".78" /><path d="M14 8l10 6 12 0-11-6z" opacity=".55" /></g>;
    case "kugel": return <g><circle cx="24" cy="24" r="17" fill={f} /><path d="M8 20c8 5 24 5 32 0M9 30c8-4 22-4 30 0" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2.2" /></g>;
    case "sonne": return <g stroke={f} strokeWidth="3.6" strokeLinecap="round">{Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; const r = i % 2 ? 13 : 18; return <path key={i} d={`M${(24 + Math.cos(a) * 4).toFixed(2)} ${(24 + Math.sin(a) * 4).toFixed(2)}L${(24 + Math.cos(a) * r).toFixed(2)} ${(24 + Math.sin(a) * r).toFixed(2)}`} />; })}</g>;
    case "stufen": return <g fill={f}><rect x="8" y="30" width="32" height="10" rx="2.5" /><rect x="8" y="19" width="21" height="10" rx="2.5" opacity=".82" /><rect x="8" y="8" width="10" height="10" rx="2.5" opacity=".64" /></g>;
    case "tropfen": return <path fill={f} d="M24 6c7 9 13 15 13 22a13 13 0 0 1-26 0c0-7 6-13 13-22z" />;
    case "fenster": return <g fill={f}><rect x="8" y="8" width="15" height="15" rx="3.5" /><rect x="25" y="8" width="15" height="15" rx="3.5" opacity=".72" /><rect x="8" y="25" width="15" height="15" rx="3.5" opacity=".72" /><rect x="25" y="25" width="15" height="15" rx="3.5" opacity=".5" /></g>;
  }
}

export default function Unikat({ name, size = 44, className = "" }: { name: UnikatName; size?: number; className?: string }) {
  const [a, b, c] = FARBE[name];
  const g = `uk-${name}`;
  return (
    <svg className={`unikat ${className}`} width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs>
        <linearGradient id={g} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={a} /><stop offset=".55" stopColor={b} /><stop offset="1" stopColor={c} />
        </linearGradient>
        <filter id={`${g}-k`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 -.12" result="k" />
          <feComposite in="k" in2="SourceGraphic" operator="in" result="kk" />
          <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="3" result="w" />
          <feDisplacementMap in="SourceGraphic" in2="w" scale="1.6" result="d" />
          <feMerge><feMergeNode in="d" /><feMergeNode in="kk" /></feMerge>
        </filter>
      </defs>
      <g filter={`url(#${g}-k)`}><Form n={name} f={`url(#${g})`} /></g>
    </svg>
  );
}
