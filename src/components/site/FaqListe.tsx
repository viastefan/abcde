"use client";

import { useMemo, useRef, useState } from "react";
import Iris from "@/components/Iris";
import { useT } from "@/lib/i18n/client";

/**
 * Fragen & Antworten (Stefan, 17.12.2026): Aven-Eingabe oben, darunter
 * Themen als Reiter und die Fragen als Dropdown — immer nur eine offen.
 * Aven beantwortet die Eingabe aus genau diesen Antworten; passt keine,
 * geht die Frage per Anfrage-Dialog an Stefan und Ramon.
 */
export type FaqGruppe = { title: string; items: { q: string; a: string }[] };
type Lang = "de" | "en" | "pl" | "ru";

const TX: Record<string, Record<Lang, string>> = {
  ph: { de: "Frag Aven, zum Beispiel: Was kostet die KI?", en: "Ask Aven, for example: does the AI cost extra?", pl: "Zapytaj Aven, np.: czy AI kosztuje dodatkowo?", ru: "Спроси Aven, например: ИИ стоит дополнительно?" },
  phk: { de: "Frag Aven, z. B. Preise?", en: "Ask Aven, e.g. pricing?", pl: "Zapytaj Aven, np. ceny?", ru: "Спроси Aven, напр. цены?" },
  send: { de: "Fragen", en: "Ask", pl: "Zapytaj", ru: "Спросить" },
  alle: { de: "Alle", en: "All", pl: "Wszystkie", ru: "Все" },
  treffer: { de: "Das passt am besten zu deiner Frage:", en: "This fits your question best:", pl: "To najlepiej pasuje do pytania:", ru: "Лучше всего подходит:" },
  nichts: { de: "Dazu steht hier noch nichts. Stefan und Ramon antworten dir persönlich.", en: "Nothing here yet. Stefan and Ramon will answer you personally.", pl: "Brak odpowiedzi. Stefan i Ramon odpowiedzą osobiście.", ru: "Пока нет ответа. Стефан и Рамон ответят лично." },
  stellen: { de: "Frage stellen", en: "Send question", pl: "Wyślij pytanie", ru: "Задать вопрос" },
  weiter: { de: "Antwort öffnen", en: "Open answer", pl: "Otwórz odpowiedź", ru: "Открыть ответ" },
};

const STOP = new Set("der die das und oder ich du wir ihr ein eine einen einem kann ist sind mit auf für von zu im in wie was wer wo wird werden mein meine dein deine es auch noch schon bei aus an den dem des nicht muss habe hat gibt".split(" "));
const worte = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9ßäöü€]+/).filter((w) => w.length > 2 && !STOP.has(w));

export default function FaqListe({ groups }: { groups: FaqGruppe[] }) {
  const { lang } = useT();
  const tx = (k: string) => TX[k]?.[lang as Lang] ?? TX[k].de;
  const [thema, setThema] = useState<number | null>(null);
  const [offen, setOffen] = useState<string | null>(groups[0]?.items[0]?.q ?? null);
  const [frage, setFrage] = useState("");
  const [denkt, setDenkt] = useState(false);
  const [antwort, setAntwort] = useState<{ q: string; a: string } | "keine" | null>(null);
  const listeRef = useRef<HTMLDivElement>(null);
  // Platzhalter je Breite: zwei Felder (lang/kurz), die CSS-Media-Query in
  // site-head.css zeigt das passende. Der fruehere JS-Tausch per matchMedia
  // griff erst nach der Hydration — erster Paint und Screenshots zeigten die
  // lange, am Senden-Knopf abgeschnittene Fassung (Befund 21.12.2026).
  // Die lange Fassung bleibt in beiden Faellen das aria-label.
  const tippen = (e: React.ChangeEvent<HTMLInputElement>) => { setFrage(e.target.value); if (antwort) setAntwort(null); };

  const alle = useMemo(() => groups.flatMap((g, gi) => g.items.map((it) => ({ ...it, gi, w: worte(it.q + " " + it.q + " " + it.a) }))), [groups]);

  const fragen = (e: React.FormEvent) => {
    e.preventDefault();
    const w = worte(frage);
    if (!w.length) return;
    setDenkt(true);
    setAntwort(null);
    let best: (typeof alle)[number] | null = null;
    let score = 0;
    for (const it of alle) {
      let s = 0;
      for (const x of w) for (const y of it.w) if (y === x) s += 2; else if (x.length > 3 && (y.startsWith(x.slice(0, 5)) || x.startsWith(y.slice(0, 5)))) s += 1;
      if (s > score) { score = s; best = it; }
    }
    window.setTimeout(() => {
      setDenkt(false);
      setAntwort(best && score >= 2 ? { q: best.q, a: best.a } : "keine");
    }, 650);
  };

  const zeige = (q: string) => {
    const it = alle.find((x) => x.q === q);
    if (!it) return;
    setThema(null);
    setOffen(q);
    window.setTimeout(() => listeRef.current?.querySelector(`[data-q="${CSS.escape(q)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };

  const sichtbar = thema === null ? groups.map((g, gi) => ({ g, gi })) : [{ g: groups[thema], gi: thema }];

  return (
    <div className="fq">
      <form className={`fq-ask${denkt ? " is-denkt" : ""}`} onSubmit={fragen}>
        <span className="fq-iris" aria-hidden><Iris state={denkt ? "reasoning" : "idle"} size={30} tone="blau" /></span>
        <input
          className="fq-in-lang"
          value={frage}
          onChange={tippen}
          placeholder={tx("ph")}
          aria-label={tx("ph")}
          enterKeyHint="send"
        />
        <input
          className="fq-in-kurz"
          value={frage}
          onChange={tippen}
          placeholder={tx("phk")}
          aria-label={tx("ph")}
          enterKeyHint="send"
        />
        <button type="submit" disabled={!frage.trim()} aria-label={tx("send")}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </form>

      {antwort && (
        <div className="fq-antwort" role="status">
          {antwort === "keine" ? (
            <>
              <p>{tx("nichts")}</p>
              <button type="button" className="fq-link" onClick={() => window.dispatchEvent(new CustomEvent("stundello:anfrage", { detail: { modus: "kontakt", thema: "frage" } }))}>{tx("stellen")}</button>
            </>
          ) : (
            <>
              <span className="fq-klein">{tx("treffer")}</span>
              <b>{antwort.q}</b>
              <p>{antwort.a}</p>
              <button type="button" className="fq-link" onClick={() => zeige(antwort.q)}>{tx("weiter")}</button>
            </>
          )}
        </div>
      )}

      <div className="fq-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={thema === null} className={thema === null ? "is-on" : ""} onClick={() => setThema(null)}>{tx("alle")}</button>
        {groups.map((g, i) => (
          <button key={g.title} type="button" role="tab" aria-selected={thema === i} className={thema === i ? "is-on" : ""} onClick={() => { setThema(i); setOffen(g.items[0]?.q ?? null); }}>{g.title}</button>
        ))}
      </div>

      <div className="fq-liste" ref={listeRef}>
        {sichtbar.map(({ g, gi }) => (
          <section key={g.title} className="fq-gruppe">
            <h2>{g.title}</h2>
            <div className="fq-items">
              {g.items.map((f, i) => {
                const auf = offen === f.q;
                const id = `fq-${gi}-${i}`;
                return (
                  <div key={f.q} className={`fq-item${auf ? " is-auf" : ""}`} data-q={f.q}>
                    <button type="button" aria-expanded={auf} aria-controls={id} onClick={() => setOffen(auf ? null : f.q)}>
                      <span>{f.q}</span>
                      <i aria-hidden />
                    </button>
                    <div id={id} className="fq-body" role="region"><div><p>{f.a}</p></div></div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
