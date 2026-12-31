"use client";

import { useEffect, useState } from "react";
import s from "./lesen.module.css";

/** Inhaltsverzeichnis: der Abschnitt, den man gerade liest, ist hervorgehoben. Am Handy eine Zeile zum Wischen. */
export default function Inhalt({ kapitel, name }: { kapitel: { id: string; h: string }[]; name: string }) {
  const [an, setAn] = useState(kapitel[0]?.id);
  useEffect(() => {
    const ziele = kapitel.map((k) => document.getElementById(k.id)).filter((x): x is HTMLElement => !!x);
    const ob = new IntersectionObserver((e) => { const da = e.filter((x) => x.isIntersecting); if (da.length) setAn(da[0].target.id); }, { rootMargin: "-14% 0px -72% 0px" });
    ziele.forEach((z) => ob.observe(z));
    return () => ob.disconnect();
  }, [kapitel]);
  return <nav className={s.inhalt} aria-label={name}><ol>{kapitel.map((k) => <li key={k.id}><a href={`#${k.id}`} aria-current={an === k.id ? "location" : undefined}>{k.h}</a></li>)}</ol></nav>;
}
