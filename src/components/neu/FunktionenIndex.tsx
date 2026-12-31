"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SiteIcon from "@/components/site/SiteIcon";
import s from "./index.module.css";

const SCHMAL = "(max-width: 820px)";
export type FkGruppe = { title: string; icon: string; intro: string; features: { title: string; text: string }[]; link?: { href: string; label: string } };

/** Alle Funktionen nach Gruppen: am Rechner links die Gruppen groß, rechts ihr Inhalt auf weißer Karte; am Handy klappt jede Gruppe für sich auf und zu, die anderen bleiben stehen (sonst springt die Seite). Der ganze Text steht immer im Dokument (Suchmaschinen). */
export default function FunktionenIndex({ gruppen }: { gruppen: FkGruppe[] }) {
  const [an, setAn] = useState<number[]>([0]);
  // Vom Handy zurück aufs breite Fenster: dort ist immer genau eine Gruppe zu sehen.
  useEffect(() => { const q = window.matchMedia(SCHMAL), f = () => { if (!q.matches) setAn((a) => [a.at(-1) ?? 0]); }; q.addEventListener("change", f); return () => q.removeEventListener("change", f); }, []);
  const tippen = (i: number) => setAn((a) => (!window.matchMedia(SCHMAL).matches ? [i] : a.includes(i) ? a.filter((x) => x !== i) : [...a, i]));
  return (
    <div className={s.index}>
      {gruppen.map((g, i) => (
        <div key={g.title} data-an={an.includes(i) || undefined}>
          <button type="button" aria-expanded={an.includes(i)} onClick={() => tippen(i)}>{g.title}<i aria-hidden /></button>
          <div className={s.inhalt}><div>
            <p className={s.intro}><i>{g.icon === "nello" ? <SiteIcon name="zauber" size={30} flach /> : <SiteIcon name={g.icon} size={30} flach />}</i>{g.intro}</p>
            <ul>{g.features.map((f) => <li key={f.title}><h3>{f.title}</h3><p>{f.text}</p></li>)}</ul>
            {g.link && <Link prefetch={false} href={g.link.href}>{g.link.label}</Link>}
          </div></div>
        </div>
      ))}
    </div>
  );
}
