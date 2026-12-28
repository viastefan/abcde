/**
 * Kopf eines Programmfensters mit Reiter, wie bei einer echten App am Rechner (Stefan, 28.12.2026: „die App in so ein Tab rein").
 * Steht direkt über einem App-Bild. Links so breit wie die Seitenleiste der App, damit alles in einer Flucht liegt.
 * Maße hängen an der Breite des Fensters (`fe` am Elternteil). Reine Zierde, für Vorleser ausgeblendet.
 */
const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export default function FensterLeiste({ titel }: { titel: string }) {
  return (
    <span className="fe-l" aria-hidden>
      <span className="fe-links"><i /><i /><i /><svg viewBox="0 0 24 24" {...S}><rect x="3.5" y="5" width="17" height="14" rx="3" /><path d="M9.5 5v14" /></svg></span>
      <span className="fe-tab">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/stundello-s-stahl.png?v=5" alt="" width={219} height={288} draggable={false} />
        <span key={titel}>{titel}</span>
      </span>
      <svg className="fe-plus" viewBox="0 0 24 24" {...S}><path d="M12 6v12M6 12h12" /></svg>
    </span>
  );
}
