"use client";

import Spitze from "@/components/site/Spitze";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AvenHoeren from "./AvenHoeren";
import KiTagBild from "./KiTagBild";
import Kugel from "@/components/neu/Kugel";
import { useT } from "@/lib/i18n/client";
import { splitLead } from "@/lib/splitLead";
import { useInView } from "./useInView";

/**
 * Unterseite „KI“ im neuen Stil (Stefan, 17.12.2026): ruhig, sehr kräftige Schrift,
 * Flächen statt Linien, ein Gedanke je Abschnitt. Nello ist die KI; die Seite
 * spricht Nello nie mit einem Fürwort an. Reihenfolge: Kopf, Nello (AvenIntro),
 * Woche, Fähigkeiten, Sicherheit, Tarife.
 */


/** Was Nello kann — die Sätze der animierten Kopf-Überschrift (Stefan, 18.12.2026, Umbau 20.12.2026): Nello spricht selbst. */
export const KANN: Record<string, string[]> = {
  de: ["Ich bin die KI in Stundello: Du sagst es in einem Satz, ich bereite es vor.", "Ich plane deine Woche aus einem Satz.", "Ich achte auf Konflikte, Pausen und Urlaub.", "Ich finde Ersatz, wenn jemand ausfällt.", "Ich bereite Stundenzettel und Lohn-Export vor.", "Ich warte immer auf dein Ja."],
  en: ["I am the AI in Stundello: say it in one sentence, I prepare it.", "I plan your week from one sentence.", "I watch for conflicts, breaks and leave.", "I find cover when someone drops out.", "I prepare timesheets and payroll export.", "I always wait for your yes."],
  pl: ["Jestem AI w Stundello: mówisz jednym zdaniem, ja przygotowuję.", "Planuję tydzień z jednego zdania.", "Pilnuję konfliktów, przerw i urlopów.", "Znajduję zastępstwo, gdy ktoś wypada.", "Przygotowuję karty czasu i eksport płac.", "Zawsze czekam na Twoje tak."],
  ru: ["Я ИИ в Stundello: скажи одной фразой, я подготовлю.", "Я планирую неделю по одной фразе.", "Я слежу за конфликтами, перерывами и отпусками.", "Я нахожу замену, если кто-то выпал.", "Я готовлю табели и выгрузку зарплат.", "Я всегда жду твоего «да»."],
};

/** Redetempo im Entwurf /neu: Millisekunden je Wort. */
const TEMPO = 250;

export function KiKopf({ seide = false }: { seide?: boolean } = {}) {
  const { t, lang } = useT();
  const kann = KANN[lang] ?? KANN.de;
  /* Kopf neu (Stefan, 20.12.2026): keine Kicker-Zeile, keine Glas-Pille mehr — die H1 selbst
     wechselt ruhig durch vier echte Sätze der Seite (Begrüßung, Stundenzettel/Lohn-Export,
     Konflikte/Pausen/Urlaub, Warten aufs Ja). Worte blenden weich mit leichtem Blur ein,
     der Satz blendet mit Blur aus (Liquid Clear). Feste Mindesthöhe per CSS, kein Springen.
     Bei „Bewegung reduzieren" steht statisch der erste Satz. */
  const saetze = [t("site.aven.h1"), kann[4], kann[2], kann[5]];
  const [i, setI] = useState(0);
  const [weg, setWeg] = useState(false);
  const [ruhig, setRuhig] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setRuhig(true); return; }
    let t2 = 0;
    if (seide) {
      // Entwurf /neu: Nello spricht die Sätze im Redetempo, Wort für Wort, mit nur einer Atempause dazwischen (Stefan, 31.12.2026).
      let nr = 0, zu = 0;
      const weiter = () => {
        zu = window.setTimeout(() => {
          setWeg(true);
          t2 = window.setTimeout(() => { nr = (nr + 1) % saetze.length; setI(nr); setWeg(false); weiter(); }, 300);
        }, saetze[nr].split(" ").length * TEMPO + 650);
      };
      weiter();
      return () => { window.clearTimeout(zu); window.clearTimeout(t2); };
    }
    const id = window.setInterval(() => {
      setWeg(true);
      t2 = window.setTimeout(() => { setI((x) => (x + 1) % saetze.length); setWeg(false); }, 480);
    }, 3400);
    return () => { window.clearInterval(id); window.clearTimeout(t2); };
  }, [saetze.length, seide]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nello anhören: die Kugel im Kopf ist die Taste. Der Satz läuft weiter, kein Transkript (Stefan, 28.12.2026).
  const satz = ruhig ? saetze[0] : saetze[i];
  const worte = satz.split(" ");
  return (
    <section className="kx kx-kopf kx-kopf-neu">
      <span className="hero-rauch" aria-hidden><i /><i /></span>
      <AvenHoeren kopf seide={seide} rede={seide && !ruhig ? i : undefined} dauer={worte.length * TEMPO + 250} />
      <h1 className="kx-hallo">
        <span className={`kx-hallo-w${weg ? " is-weg" : ""}`} key={i}>
          {worte.map((w, wi) => (
            <span className="kx-wort" key={wi} style={{ animationDelay: `${wi * (seide ? TEMPO : 70)}ms` }}>{w}{wi < worte.length - 1 ? " " : ""}</span>
          ))}
        </span>
      </h1>
    </section>
  );
}

/** „Ein Tag mit Nello." (Stefan, 18.12.2026): Zeitleiste, die sich beim Scrollen füllt; jeder Moment blendet ein, wenn die Linie ihn erreicht. */
type Moment = { zeit: string; art: string; h: string; p: string; du: string; aven: string; frei: string };
export const TAG: Record<string, { marke: string; label: string; h: string; du: string; momente: Moment[] }> = {
  de: {
    marke: "Nello · die KI in Stundello", label: "Tagesablauf", h: "Ein Tag mit Nello.", du: "Du",
    momente: [
      { zeit: "06:40", art: "Ausfall", h: "Jemand fällt aus. Nello findet Ersatz.", p: "Die Schicht ist wieder besetzt, bevor du im Büro bist.", du: "Lena ist krank und schafft die Frühschicht heute nicht.", aven: "Marco ist frei und war schon im Objekt. Soll Marco die Schicht übernehmen?", frei: "Wartet auf dein Ja" },
      { zeit: "09:15", art: "Planung", h: "Ein Satz. Nello plant die Schicht.", p: "Nello achtet auf Konflikte, Pausen und Urlaub, bevor etwas im Plan landet.", du: "Plane Lena am Freitag 17–19 Uhr ins Büro am Stadtpark.", aven: "Passt: kein Konflikt, kein Urlaub. Schicht ist vorbereitet.", frei: "Wartet auf dein Ja" },
      { zeit: "14:00", art: "Frage", h: "Frag einfach. Die Antwort kommt aus deinem Plan.", p: "Nello liest Objekte, Schichten und Zeiten, die schon in Stundello stehen.", du: "Wer putzt morgen früh die Praxis Dr. Sommer?", aven: "Lena, 6:00 bis 8:00 Uhr. Die Aufgaben für die Praxis sind hinterlegt.", frei: "Aus deinem Plan" },
      { zeit: "17:30", art: "Monatsende", h: "Stundenzettel und Lohn-Export stehen bereit.", p: "Aus den erfassten Schichten bereitet Nello alles fürs Lohnbüro vor.", du: "Mach die Stundenzettel für diesen Monat fertig.", aven: "Stundenzettel und Lohn-Export sind vorbereitet. Du prüfst und gibst frei.", frei: "Wartet auf dein Ja" },
    ],
  },
  en: {
    marke: "Nello · the AI in Stundello", label: "A day", h: "A day with Nello.", du: "You",
    momente: [
      { zeit: "06:40", art: "Absence", h: "Someone drops out. Nello finds cover.", p: "The shift is staffed again before you are in the office.", du: "Lena is ill and can't do the early shift today.", aven: "Marco is free and knows the site. Should Marco take the shift?", frei: "Waiting for your yes" },
      { zeit: "09:15", art: "Planning", h: "One sentence. Nello plans the shift.", p: "Nello checks conflicts, breaks and leave before anything lands in the plan.", du: "Plan Lena on Friday 5–7 pm at the Stadtpark office.", aven: "Fits: no conflict, no leave. The shift is prepared.", frei: "Waiting for your yes" },
      { zeit: "14:00", art: "Question", h: "Just ask. The answer comes from your plan.", p: "Nello reads the sites, shifts and times already in Stundello.", du: "Who cleans Dr. Sommer's practice tomorrow morning?", aven: "Lena, 6:00 to 8:00 am. The tasks for the practice are on file.", frei: "From your plan" },
      { zeit: "17:30", art: "Month end", h: "Timesheets and payroll export are ready.", p: "From the recorded shifts Nello prepares everything for payroll.", du: "Get this month's timesheets ready.", aven: "Timesheets and payroll export are prepared. You check and approve.", frei: "Waiting for your yes" },
    ],
  },
  pl: {
    marke: "Nello · AI w Stundello", label: "Przebieg dnia", h: "Dzień z Nello.", du: "Ty",
    momente: [
      { zeit: "06:40", art: "Nieobecność", h: "Ktoś wypada. Nello znajduje zastępstwo.", p: "Zmiana jest obsadzona, zanim dotrzesz do biura.", du: "Lena jest chora i nie da rady dziś rano.", aven: "Marco jest wolny i zna obiekt. Czy Marco ma przejąć zmianę?", frei: "Czeka na Twoje tak" },
      { zeit: "09:15", art: "Planowanie", h: "Jedno zdanie. Nello planuje zmianę.", p: "Nello sprawdza konflikty, przerwy i urlopy, zanim coś trafi do planu.", du: "Zaplanuj Lenę w piątek 17–19 w biurze przy Stadtpark.", aven: "Pasuje: bez konfliktu, bez urlopu. Zmiana jest przygotowana.", frei: "Czeka na Twoje tak" },
      { zeit: "14:00", art: "Pytanie", h: "Po prostu zapytaj. Odpowiedź pochodzi z Twojego planu.", p: "Nello czyta obiekty, zmiany i czasy zapisane w Stundello.", du: "Kto jutro rano sprząta gabinet dr. Sommera?", aven: "Lena, 6:00–8:00. Zadania dla gabinetu są zapisane.", frei: "Z Twojego planu" },
      { zeit: "17:30", art: "Koniec miesiąca", h: "Karty czasu i eksport płac są gotowe.", p: "Z zapisanych zmian Nello przygotowuje wszystko dla działu płac.", du: "Przygotuj karty czasu za ten miesiąc.", aven: "Karty czasu i eksport płac są przygotowane. Sprawdzasz i zatwierdzasz.", frei: "Czeka na Twoje tak" },
    ],
  },
  ru: {
    marke: "Nello · ИИ в Stundello", label: "Ход дня", h: "День с Nello.", du: "Ты",
    momente: [
      { zeit: "06:40", art: "Замена", h: "Кто-то выпал. Nello находит замену.", p: "Смена снова закрыта, пока ты ещё не в офисе.", du: "Лена заболела и не выйдет в утреннюю смену.", aven: "Марко свободен и знает объект. Передать смену Марко?", frei: "Ждёт твоего «да»" },
      { zeit: "09:15", art: "Планирование", h: "Одна фраза. Nello планирует смену.", p: "Nello проверяет конфликты, перерывы и отпуска, прежде чем что-то попадёт в план.", du: "Поставь Лену в пятницу 17–19 в офис у Штадтпарка.", aven: "Подходит: нет конфликта, нет отпуска. Смена подготовлена.", frei: "Ждёт твоего «да»" },
      { zeit: "14:00", art: "Вопрос", h: "Просто спроси. Ответ берётся из твоего плана.", p: "Nello читает объекты, смены и время, которые уже есть в Stundello.", du: "Кто завтра утром убирает практику д-ра Зоммера?", aven: "Лена, с 6:00 до 8:00. Задачи для практики записаны.", frei: "Из твоего плана" },
      { zeit: "17:30", art: "Конец месяца", h: "Табели и выгрузка зарплат готовы.", p: "Из учтённых смен Nello готовит всё для расчёта зарплаты.", du: "Подготовь табели за этот месяц.", aven: "Табели и выгрузка зарплат подготовлены. Ты проверяешь и подтверждаешь.", frei: "Ждёт твоего «да»" },
    ],
  },
};

export function KiTag() {
  const { lang } = useT();
  const d = TAG[lang] ?? TAG.de;
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setP(1); return; }
    let raf = 0;
    const mess = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const ziel = window.innerHeight * 0.82;
      setP(Math.max(0, Math.min(1, (ziel - r.top) / Math.max(1, r.height))));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(mess); };
    mess();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, []);
  const n = d.momente.length;
  return (
    <section className="kx kx-sec kt">
      <span className="kt-kugel" aria-hidden><Kugel state="idle" size={44} tone="blau" auftakt /></span>
      <p className="kt-label">{d.label}</p>
      <h2 className="kt-h">{d.h}</h2>
      <div ref={ref} className="kt-liste" style={{ ["--p" as string]: p }}>
        <span className="kt-linie" aria-hidden><i /></span>
        {d.momente.map((m, i) => {
          const da = p >= (i + 0.02) / n;
          return (
            <article key={m.zeit} className={`kt-m${da ? " is-da" : ""}`}>
              <time className="kt-zeit">{m.zeit}</time>
              <div className="kt-in">
                <p className="kt-art">{m.art}</p>
                <h3>{m.h}</h3>
                <p className="kt-p">{m.p}</p>
                <div className="kt-chat">
                  <div className="kt-b"><b>{d.du}</b><p>{m.du}</p></div>
                  <KiTagBild n={i} lang={lang} />
                  <div className="kt-b kt-b-aven">
                    <b><span aria-hidden><Kugel state="idle" size={18} tone="blau" /></span>Nello</b>
                    <p>{m.aven}</p>
                    <span className="kt-frei">{m.frei}</span>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function KiWoche({ tarif }: { tarif: string }) {
  const { t } = useT();
  const { ref, seen } = useInView<HTMLDivElement>(0.3);
  const tage = t("site.kx.days").split(",");
  return (
    <section className="kx kx-sec">
      <div ref={ref} className="kx-wk">
        <div className="kx-wk-tx">
          <h2 className="kx-h kx-h-s">{splitLead(t("site.kx.wk.h"))}</h2>
          <p className="kx-p">{t("site.kx.wk.p")}</p>
          <p className="kx-note">{t("site.ki.wk.note", { tarif })}</p>
        </div>
        <div className={`kx-wk-art${seen ? " is-on" : ""}`} aria-hidden>
          <div className="kx-days">
            {tage.map((d, i) => (
              <div key={d} className="kx-day" style={{ ["--i" as string]: i }}>
                <span>{d}</span>
                <i />
                <i />
                {i !== 3 && <i />}
              </div>
            ))}
          </div>
          <span className="kx-auto">{t("site.ki.wk.btn")}</span>
        </div>
      </div>
    </section>
  );
}

const FAEHIG = [
  { n: 1, ico: "kalender", p: "site.kx.ab1.p" },
  { n: 2, ico: "aufgaben", p: "site.ki.ab2.p" },
  { n: 3, ico: "chat", p: "site.kx.ab3.p" },
  { n: 4, ico: "dokumente", p: "site.ki.ab4.p" },
  { n: 5, ico: "team", p: "site.ki.ab5.p" },
];

export function KiFaehig() {
  const { t } = useT();
  return (
    <section className="kx kx-sec">
      <h2 className="kx-h kx-h-mitte">{splitLead(t("site.kx.ab.h"))}</h2>
      <div className="kx-grid">
        {FAEHIG.map((a) => (
          <article key={a.n} className={`kx-tile kx-tile-${a.n}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="ic-h" src={`/icons3d/${a.ico}.png`} alt="" width={56} height={56} draggable={false} /><img className="ic-d" src={`/icons3d/dunkel/${a.ico}.png`} alt="" width={56} height={56} draggable={false} loading="lazy" />
            <h3>{t(`site.ki.ab${a.n}.h`)}</h3>
            <p>{t(a.p)}</p>
            {a.n === 1 && (
              <div className="kx-scene" aria-hidden>
                <span className="kx-q">{t("site.aven.s.q")}</span>
                <div className="kx-r">
                  <b>{t("site.aven.s.r")}</b>
                  <div className="kx-ck">
                    <i>{t("site.aven.s.c1")}</i>
                    <i>{t("site.aven.s.c2")}</i>
                    <i>{t("site.aven.s.c3")}</i>
                  </div>
                  <span className="kx-ok">{t("site.aven.s.ok")}</span>
                </div>
              </div>
            )}
            {a.n === 5 && (
              <div className="kx-chips" aria-hidden>
                <span>{t("site.ki.ab5.q1")}</span>
                <span>{t("site.ki.ab5.q2")}</span>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

const SICHER = [
  { n: 1, ico: "freigabe" },
  { n: 2, ico: "kontrolle" },
  { n: 3, ico: "schluessel" },
  { n: 4, ico: "wunsch" },
];

export function KiSicher() {
  const { t } = useT();
  return (
    <section className="kx kx-sec">
      <div className="kx-sicher">
        <h2 className="kx-h kx-h-s">{t("site.sec.h")} <span className="lead-soft">{t("site.sec.lead")}</span></h2>
        <div className="kx-sgrid">
          {SICHER.map((s) => (
            <article key={s.n} className="kx-stile">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="ic-h" src={`/icons3d/${s.ico}.png`} alt="" width={48} height={48} draggable={false} /><img className="ic-d" src={`/icons3d/dunkel/${s.ico}.png`} alt="" width={48} height={48} draggable={false} loading="lazy" />
              <h3>{t(`site.sec.c${s.n}.h`)}</h3>
              <p>{t(`site.sec.c${s.n}.p`)}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function KiTarife({ preise }: { preise: { free: string; team: string; ultra: string; teamP: string; ultraP: string } }) {
  const { t } = useT();
  const karten = [
    { id: "free", name: preise.free, preis: "0 €", sub: t("site.kx.tf.forever"), chip: t("site.kx.tf.c0"), text: t("site.kx.tf.free"), aus: true },
    { id: "team", name: preise.team, preis: preise.teamP, sub: t("site.kx.tf.per"), chip: t("site.kx.tf.c1"), text: t("site.kx.tf.team"), top: true },
    { id: "ultra", name: preise.ultra, preis: preise.ultraP, sub: t("site.kx.tf.per"), chip: t("site.kx.tf.c2"), text: t("site.kx.tf.ultra") },
  ];
  return (
    <section className="kx kx-sec">
      <h2 className="kx-h kx-h-mitte">{splitLead(t("site.kx.tf.h"))}</h2>
      <div className="kx-tf">
        {karten.map((c) => (
          <article key={c.id} className={`kx-tfc${c.top ? " is-top" : ""}${c.aus ? " is-aus" : ""}`}>
            <span className="kx-tfc-chip">{c.chip}</span>
            <b className="kx-tfc-n">{c.name}</b>
            <div className="kx-tfc-p"><strong>{c.preis}</strong><small>{c.sub}</small></div>
            <p>{c.text}</p>
          </article>
        ))}
      </div>
      <div className="kx-tf-link">
        <Link prefetch={false} href="/preise" className="site-arrow-link">{t("site.kx.tf.all")}<Spitze /></Link>
      </div>
    </section>
  );
}
