"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";
import s from "./seite.module.css";
import f from "./fragen.module.css";

/** Fragen & Antworten im neuen Stil (Stefan, 31.12.2026): oben die Suche, sie filtert beim Tippen; darunter die Themen, je Thema links der Name und rechts die Antworten zum Aufklappen.
 *  Findet die Suche nichts, geht die Frage über den vorhandenen Anfrage-Dialog an Stefan und Ramon. */
export type FaqGruppe = { title: string; items: { q: string; a: string }[] };
const TX: Record<string, Record<string, string>> = {
  ph: { de: "Wonach suchst du?", en: "What are you looking for?", pl: "Czego szukasz?", ru: "Что ты ищешь?" },
  alle: { de: "Alle", en: "All", pl: "Wszystkie", ru: "Все" },
  nichts: { de: "Dazu steht hier noch nichts.", en: "Nothing here yet.", pl: "Na razie brak odpowiedzi.", ru: "Пока ничего нет." },
  nichts2: { de: "Stefan und Ramon antworten dir persönlich.", en: "Stefan and Ramon will answer you personally.", pl: "Stefan i Ramon odpowiedzą osobiście.", ru: "Стефан и Рамон ответят лично." },
  stellen: { de: "Frage stellen", en: "Send question", pl: "Wyślij pytanie", ru: "Задать вопрос" },
};
const glatt = (w: string) => w.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

export default function FragenListe({ groups }: { groups: FaqGruppe[] }) {
  const { lang } = useT();
  const tx = (k: string) => TX[k][lang] ?? TX[k].de;
  const [q, setQ] = useState(""), [thema, setThema] = useState<number | null>(null);
  const suche = glatt(q.trim());
  // Ein Thema antippen leert die Suche, sonst wäre die Taste ohne Wirkung.
  const waehlen = (i: number | null) => { setQ(""); setThema(i); };
  const sicht = useMemo(() => {
    const w = suche.split(/\s+/).filter(Boolean);
    return groups.map((g, i) => ({ ...g, i, items: g.items.filter((x) => { const h = glatt(`${x.q} ${x.a}`); return w.every((v) => h.includes(v)); }) })).filter((g) => g.items.length && (suche || thema === null || g.i === thema));
  }, [groups, suche, thema]);
  return (
    <div className={f.liste}>
      <div className={f.oben}>
        <label className={f.suche}>
          <svg width="17" height="17" viewBox="0 0 17 17" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden><circle cx="7.4" cy="7.4" r="5.4" /><path d="M11.500 11.500 15 15" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("ph")} aria-label={tx("ph")} autoComplete="off" />
        </label>
        <div className={f.themen} data-aus={suche ? true : undefined}>
          <button type="button" aria-pressed={thema === null} onClick={() => waehlen(null)}>{tx("alle")}</button>
          {groups.map((g, i) => <button key={g.title} type="button" aria-pressed={thema === i} onClick={() => waehlen(i)}>{g.title}</button>)}
        </div>
      </div>
      {sicht.map((g) => (
        <section key={g.title} className={f.gruppe}>
          <h2>{g.title}</h2>
          <div className={s.fragen}>{g.items.map((x) => <details key={x.q} open={suche && sicht.length === 1 && g.items.length === 1 ? true : undefined}><summary>{x.q}<i aria-hidden /></summary><div><p>{x.a}</p></div></details>)}</div>
        </section>
      ))}
      {!sicht.length && (
        <div className={f.leer}>
          <h2>{tx("nichts")} <span>{tx("nichts2")}</span></h2>
          <Link prefetch={false} href="/kontakt?thema=frage" className={s.start}>{tx("stellen")}</Link>
        </div>
      )}
    </div>
  );
}
