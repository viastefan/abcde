"use client";

/**
 * Bewegte Bilder zu „Ein Tag mit Nello" (Stefan, 26.12.2026): je Moment eine eigene kleine Bühne.
 * Reine Zierde (aria-hidden): alles, was sie sagt, steht auch im Text daneben. Namen und Objekte sind die Beispiele von dort.
 */
const W: Record<string, { krank: string; frei: string; tage: string[]; buero: string; praxis: string; schule: string }> = {
  de: { krank: "fällt heute aus", frei: "ist frei, kennt das Objekt", tage: ["Mo", "Di", "Mi", "Do", "Fr"], buero: "Büro am Stadtpark", praxis: "Praxis Dr. Sommer", schule: "Treppenhaus Lindenstraße" },
  en: { krank: "is out today", frei: "is free, knows the site", tage: ["Mon", "Tue", "Wed", "Thu", "Fri"], buero: "Stadtpark office", praxis: "Dr. Sommer's practice", schule: "Lindenstraße stairwell" },
  pl: { krank: "dziś nie może", frei: "jest wolny, zna obiekt", tage: ["Pn", "Wt", "Śr", "Cz", "Pt"], buero: "Biuro przy Stadtpark", praxis: "Gabinet dr. Sommera", schule: "Klatka Lindenstraße" },
  ru: { krank: "сегодня не выйдет", frei: "свободен, знает объект", tage: ["Пн", "Вт", "Ср", "Чт", "Пт"], buero: "Офис у Штадтпарка", praxis: "Практика д-ра Зоммера", schule: "Подъезд Lindenstraße" },
};
const BALKEN: [number, number][][] = [[[8, 26]], [[30, 22]], [[8, 18], [34, 16]], [[20, 30]], []];

export default function KiTagBild({ n, lang }: { n: number; lang: string }) {
  const w = W[lang] ?? W.de;
  const [lena, marco] = lang === "ru" ? ["Лена", "Марко"] : ["Lena", "Marco"];
  /* eslint-disable @next/next/no-img-element */
  if (n === 0) return (
    <div className="kt-bild kt-tausch" aria-hidden>
      <span><img src="/kugel/p07.webp" alt="" loading="lazy" /><img className="neu" src="/kugel/p04.webp" alt="" loading="lazy" /></span>
      <div><em><b>{lena}</b><small>{w.krank}</small></em><em className="neu"><b>{marco}</b><small>{w.frei}</small></em></div>
    </div>
  );
  if (n === 1) return (
    <div className="kt-bild kt-woche" aria-hidden>
      {w.tage.map((d, i) => <i key={d}>{d}{BALKEN[i].map(([u, h]) => <u key={u} style={{ ["--u" as string]: `${u}px`, ["--h" as string]: `${h}px` }} />)}{i === 4 && <u className="neu">17–19</u>}</i>)}
    </div>
  );
  if (n === 2) return (
    <div className="kt-bild kt-suche" aria-hidden>
      {([["/photos/k/buero-kunde-1.webp", w.buero, "18:00"], ["/photos/k/praxis-raum-1.webp", w.praxis, "6:00"], ["/photos/k/reinigung-treppenhaus.webp", w.schule, "8:00"]]).map(([b, name, z]) => <i key={name}><img src={b} alt="" loading="lazy" /><b>{name}</b><small>{z}</small></i>)}
    </div>
  );
  return (
    <div className="kt-bild kt-lohn" aria-hidden>
      {([[lena, 86, "142 h"], [marco, 64, "108 h"], ["Anna", 74, "121 h"]] as [string, number, string][]).map(([name, v, h], i) => (
        <i key={name} style={{ ["--i" as string]: i }}><b>{name}</b><u style={{ ["--v" as string]: `${v}%` }} /><small>{h}</small><svg viewBox="0 0 16 16"><path d="M3 8.6l3.3 3.3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></i>
      ))}
    </div>
  );
}
