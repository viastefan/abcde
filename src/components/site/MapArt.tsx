/**
 * Kartengrafik (eigene Zeichnung, keine Kartendaten): Straßen, Park und Fluss in Farben,
 * die dem Theme folgen. `geo` zeigt eine Standort-Zone mit Pin, `radius` eine Umkreissuche
 * mit Auftrags-Punkten. Alles Beispiel, nichts davon sind echte Orte.
 */
export default function MapArt({ mode }: { mode: "geo" | "radius" }) {
  const pins: [number, number][] = [[128, 62], [268, 54], [286, 118], [142, 138], [214, 160], [108, 100]];
  return (
    <svg className={`mapart is-${mode}`} viewBox={mode === "radius" ? "40 0 320 290" : "0 0 400 260"} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs><radialGradient id="mZoneWeich"><stop offset="0" stopColor="#2e4561" stopOpacity=".34" /><stop offset=".45" stopColor="#2e4561" stopOpacity=".16" /><stop offset="1" stopColor="#2e4561" stopOpacity="0" /></radialGradient></defs>
      <rect className="m-bg" x="-100" y="-100" width="600" height="500" />
      <path className="m-water" d="M-120 214 C 70 176, 150 246, 240 206 S 380 176, 520 196" />
      <rect className="m-park" x="262" y="14" width="112" height="76" rx="22" />
      <rect className="m-park" x="22" y="132" width="78" height="62" rx="20" />
      <g className="m-road m-minor">
        {[52, 168, 232].map((y) => <path key={y} d={`M-100 ${y} H500`} />)}
        {[40, 112, 196, 288, 352].map((x) => <path key={x} d={`M${x} -100 V400`} />)}
      </g>
      <g className="m-road m-major">
        <path d="M-100 110 H500" />
        <path d="M156 -100 V400" />
        <path d="M-80 300 L480 -10" />
      </g>
      {mode === "geo" ? (
        <>
          <circle className="m-zone" cx="200" cy="118" r="62" />
          <circle className="m-ping" cx="200" cy="118" r="62" />
          <circle className="m-ping m-p2" cx="200" cy="118" r="62" />
          <circle className="m-punkt" cx="200" cy="118" r="7" />
          <g className="m-pin" transform="translate(200 118)"><circle r="19" /><path d="M0-9.5a5.6 5.6 0 0 1 5.6 5.6c0 3.9-5.6 9.9-5.6 9.9s-5.6-6-5.6-9.9A5.6 5.6 0 0 1 0-9.5z" /><circle r="2.1" cy="-3.9" /></g>
        </>
      ) : (
        <>
          <circle className="m-zone m-big" cx="200" cy="108" r="92" />
          <circle className="m-ping m-big" cx="200" cy="108" r="92" />
          {pins.map(([x, y], i) => <g key={i} className="m-job" style={{ ["--i" as string]: i }} transform={`translate(${x} ${y})`}><circle r="11" /><circle r="4.2" /></g>)}
          <g className="m-me" transform="translate(200 108)"><circle r="12" /><circle r="5.5" /></g>
        </>
      )}
    </svg>
  );
}
