"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import BrandLogo, { BRAND_NAME, type BrandId } from "@/components/BrandLogo";
import SiteIcon from "@/components/site/SiteIcon";
import { KANN, TAG } from "@/components/site/KiNeu";
import { useT } from "@/lib/i18n/client";
import type { Wer } from "@/lib/nello3d";
import Gesichter from "./Gesichter";
import NelloHoeren from "./NelloHoeren";
import NelloRaum from "./NelloRaum";
import NelloSeide from "./NelloSeide";
import Puzzle from "./Puzzle";
import seite from "./seite.module.css";
import s from "./ki.module.css";

/**
 * Nello-Seite im Aussehen der neuen Startseite (Stefan, 30.12.2026): Schriften wie dort (H1, H2, h3 = t1, Text = t2), nie fett, Abstände gleich.
 * Kopf mit sprechendem Nello, dein Ja oder automatisch, ein Tag mit mitlaufender Uhr, Rollen, was Nello darf mit dem Puzzle, der Ablauf in fünf Schritten, Sicherheit.
 * Seit 31.12.2026 ruhig (Stefan: „ohne so viel Hintergründe"): eine Fläche je Karte, Text oben links, die Szene darunter ohne eigenen Grund. Farbe trägt nur Nellos Welle im Kopf. `bild`: bewegte Grafiken aus Grafiken.tsx, die Seite reicht sie herein.
 */
const TEMPO = 150; // Millisekunden je Wort
const KIS: [BrandId, string][] = [["claude", "#d97757"], ["openai", "#141414"], ["gemini", "#7d6bd6"], ["meta", "#0866ff"]];
const Haken = () => <svg className={s.haken} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path pathLength={1} d="M2.5 6.4l2.3 2.3 4.7-5" /></svg>;
const Stapel = ({ h, p }: { h: string; p: string }) => <div className={s.stapel}><h3>{h.split(/(\S+-\S+)/).map((x, i) => (i % 2 ? <span key={i}>{x}</span> : x))}</h3><p>{p}</p></div>;
const ruhig = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const Logo = ({ ki: [id, f] }: { ki: [BrandId, string] }) => <i className={s.logo} style={{ color: f }}><BrandLogo id={id} size={24} /></i>;
const Zeichen = ({ n }: { n: string }) => <i className={seite.zeichen}><SiteIcon name={n} size={30} flach /></i>;

/** Läuft nur, solange der Abschnitt zu sehen ist. */
function useSicht<T extends Element>(schwelle = 0.3) {
  const ref = useRef<T>(null), [da, setDa] = useState(false);
  useEffect(() => { const io = new IntersectionObserver(([e]) => setDa(e.isIntersecting), { threshold: schwelle }); io.observe(ref.current!); return () => io.disconnect(); }, [schwelle]);
  return [ref, da] as const;
}

/** Mit jedem Satz im Kopf tritt ein anderer Nello auf: weiß, Anzug für Stundenzettel und Lohn, Hut für Urlaub und Pausen, beim Warten auf dein Ja im Wechsel Wagen und Schürze. */
const AUFTRITT: Wer[] = ["weiss", "anzug", "hut", "wagen", "weiss", "anzug", "hut", "schuerze"];

function Kopf() {
  const { t, lang } = useT();
  const kann = KANN[lang] ?? KANN.de, saetze = [t("site.aven.h1"), kann[4], kann[2], kann[5]];
  const [lauf, setLauf] = useState(0), nr = lauf % 4, [weg, setWeg] = useState(false), [los, setLos] = useState(false);
  useEffect(() => { if (!ruhig()) setLos(true); }, []);
  const worte = saetze[nr].split(" "), dauer = worte.length * TEMPO + 200;
  useEffect(() => {
    if (!los) return;
    const a = window.setTimeout(() => setWeg(true), dauer + 1500), b = window.setTimeout(() => { setLauf((x) => (x + 1) % 8); setWeg(false); }, dauer + 1800);
    return () => { window.clearTimeout(a); window.clearTimeout(b); };
  }, [lauf, los, dauer]);
  return (
    <section className={s.kopf}>
      <div>
        <h1 aria-label={saetze[0]}><span key={nr} data-weg={weg || undefined} aria-hidden>{worte.map((w, i) => <i key={i} style={{ animationDelay: `${i * TEMPO}ms` }}>{w} </i>)}</span></h1>
        <p>{t("site.av2.sub")}</p>
        <Link prefetch={false} href="/register?von=ki" className={s.start}>{t("site.cta.start")}</Link>
      </div>
      <div className={s.stimme}><NelloHoeren frei satz={los ? lauf : undefined} dauer={dauer} wer={AUFTRITT[lauf]} danach={AUFTRITT[(lauf + 1) % 8]} /></div>
    </section>
  );
}

const PLAN = [["Anna", "Büro am Stadtpark", "06–10"], ["Marco", "Praxis Dr. Sommer", "11–15"], ["Kerstin", "Kita Sonnenhof", "15–18"], ["", "Büro am Stadtpark", "18–20"]];

/** Dein Ja oder automatisch: zum Umschalten (beide Texte liegen im selben Feld, so springt nichts). Mit Ja wartet jede Zeile auf den Tipp, automatisch füllt sich der Plan von selbst, bis auf den Platz ohne passende Person. */
function Freigabe({ tarif }: { tarif: string }) {
  const { t } = useT();
  const [auto, setAuto] = useState(false), [ist, setIst] = useState(0), [ref, da] = useSicht<HTMLElement>();
  useEffect(() => {
    if (!da) return;
    if (ruhig()) { setIst(3); return; }
    const id = window.setTimeout(() => setIst((x) => (x < 3 ? x + 1 : 0)), ist === 3 ? 4200 : auto ? 520 : 2400);
    return () => window.clearTimeout(id);
  }, [da, auto, ist]);
  const wahl = (a: boolean) => { setAuto(a); setIst(0); };
  return (
    <section ref={ref} className={s.teil}>
      <h2>{t("site.neu.auto.h")} <span>{t("site.neu.auto.h2")}</span></h2>
      <div className={s.freigabe} data-auto={auto || undefined}>
        <div>
          <div className={s.saetze}>{[false, true].map((a) => <div key={String(a)} data-da={a === auto || undefined}><Stapel h={t(a ? "site.ki.wk.h" : "site.sec.c1.h")} p={a ? `${t("site.ki.wk.p")} ${t("site.ki.wk.note", { tarif })}` : t("site.neu.auto.jap")} /></div>)}</div>
          <div className={s.schalter} role="group">
            <button type="button" aria-pressed={!auto} onClick={() => wahl(false)}>{t("site.neu.auto.ja")}</button>
            <button type="button" aria-pressed={auto} onClick={() => wahl(true)}>{t("site.ki.wk.btn")}</button>
          </div>
        </div>
        <div className={s.plan}>
          <header><NelloSeide size={30} rede={ist + (auto ? 10 : 0)} dauer={700} /><span>{t(auto ? "site.neu.auto.fertig" : "site.av2.bereit")}</span></header>
          {PLAN.map(([wer, ort, zeit], i) => {
            const offen = i === 3, fertig = !offen && ist > i;
            return (
              <div key={i} data-fertig={fertig || undefined} data-dran={(!auto && !offen && ist === i) || undefined} data-offen={offen || undefined}>
                {wer ? <Gesichter wer={[wer]} size={34} /> : <i>+</i>}<span>{offen ? t("site.neu.auto.frei") : ort}</span><time>{zeit}</time>
                {!offen && (fertig || auto ? <b><Haken /></b> : <button type="button" tabIndex={ist === i ? 0 : -1} onClick={() => setIst((x) => (x === i ? i + 1 : x))}>{t("site.sec.m1.btn")}</button>)}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const VON = 6 * 60, BIS = 18 * 60 + 30, STRICHE = 51;
const minuten = (z: string) => +z.slice(0, 2) * 60 + +z.slice(3);

/** Ein Tag: links läuft ein Lineal mit, die Striche wachsen um die aktuelle Uhrzeit und die Uhr zählt mit dem Scrollen (am Handy liegt es quer unter der Kopfzeile). */
function Tag() {
  const { lang } = useT();
  const d = TAG[lang] ?? TAG.de, liste = useRef<HTMLDivElement>(null), lineal = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const L = lineal.current!, striche = [...L.querySelectorAll<HTMLElement>("i")], uhr = L.querySelector("b")!, karten = [...liste.current!.children] as HTMLElement[];
    const zeiten = d.momente.map((m) => minuten(m.zeit));
    let bild = 0, ist = zeiten[0], zuletzt = -1;
    const lauf = () => {
      const mitte = window.innerHeight * 0.52, orte = karten.map((k) => { const r = k.getBoundingClientRect(); return r.top + r.height / 2; });
      let ziel = zeiten[0];
      for (let i = 0; i < orte.length; i++) {
        if (i === orte.length - 1 && mitte >= orte[i]) ziel = zeiten[i];
        else if (mitte >= orte[i] && mitte < orte[i + 1]) { const a = Math.min(1, Math.max(0, ((mitte - orte[i]) / (orte[i + 1] - orte[i]) - 0.2) / 0.6)); ziel = zeiten[i] + (zeiten[i + 1] - zeiten[i]) * a * a * (3 - 2 * a); }
      }
      ist = ruhig() ? ziel : ist + (ziel - ist) * 0.14; if (Math.abs(ziel - ist) < 0.4) ist = ziel;
      const zeit = Math.round(ist);
      if (zeit !== zuletzt) {
        zuletzt = zeit;
        const p = (ist - VON) / (BIS - VON);
        L.style.setProperty("--p", String(p));
        striche.forEach((x, i) => { const w = (i - p * (STRICHE - 1)) / 2.6; x.style.setProperty("--g", Math.exp(-w * w).toFixed(3)); });
        uhr.textContent = `${String(Math.floor(zeit / 60)).padStart(2, "0")}:${String(zeit % 60).padStart(2, "0")}`;
      }
      bild = ist === ziel ? 0 : requestAnimationFrame(lauf);
    };
    const an = () => { if (!bild) bild = requestAnimationFrame(lauf); };
    lauf();
    window.addEventListener("scroll", an, { passive: true }); window.addEventListener("resize", an);
    return () => { cancelAnimationFrame(bild); window.removeEventListener("scroll", an); window.removeEventListener("resize", an); };
  }, [d]);
  return (
    <section className={`${s.teil} ${s.grau}`}>
      <h2>{d.h}</h2>
      <div className={s.tag}>
        <div ref={lineal} className={s.lineal} aria-hidden><div>{Array.from({ length: STRICHE }, (_, i) => <i key={i} data-voll={i % 4 === 0 || undefined} />)}<b>06:40</b></div></div>
        <div ref={liste}>
          {d.momente.map((m, i) => (
            <article key={m.zeit} className={s.moment} data-n={i}>
              <Stapel h={m.h} p={m.p} />
              <p className={s.zeit}><time>{m.zeit}</time> {m.art}</p>
              <div className={s.gespraech} aria-hidden>
                <p>{m.du}</p>
                <p><NelloSeide size={24} /><span>{m.aven}</span></p>
                <small>{m.frei}</small>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

const ANTWORTET: Record<string, [string, string]> = { de: ["Schaut in deinen Plan", "Lena kann morgen ab 6 Uhr"], en: ["Checking your schedule", "Lena is free from 6 tomorrow"], ru: ["Смотрит ваш план", "Лена может завтра с 6"], pl: ["Sprawdza Twój plan", "Lena może jutro od 6"] };
/** Die gewünschte KI antwortet: Eine nach der anderen wird verbunden, schaut in den Plan und gibt dieselbe Antwort (Stefan, 31.12.2026: „dass die Antwort auch aus der gewünschten Konnektor-KI kommen kann“). */
function Anbieter() {
  const { lang } = useT(), w = ANTWORTET[lang] ?? ANTWORTET.de;
  const [z, setZ] = useState(1), [ref, da] = useSicht<HTMLDivElement>(0.4), n = Math.floor(z / 2) % KIS.length;
  useEffect(() => { if (!da || ruhig()) return; const id = window.setTimeout(() => setZ((x) => x + 1), z % 2 ? 2600 : 1500); return () => window.clearTimeout(id); }, [da, z]);
  return <div ref={ref} className={s.blatt}>{KIS.map((k, i) => <div key={k[0]} className={s.anbieter} data-an={i === n || undefined}><Logo ki={k} /><span><b>{BRAND_NAME[k[0]]}</b><small>{i === n && <em key={z}>{w[z % 2]}</em>}</small></span><u><i /></u></div>)}</div>;
}

/** Zu jeder Rolle ihr Nello: Büro im Anzug, Team mit Schürze, Kundschaft mit Hut. Er steht hinter den zwei Karten und schaut darüber. */
const ROLLE: Record<string, Wer> = { b1: "anzug", b2: "schuerze", b3: "hut" };

/** Bewegte Grafiken, die der Server malt (app/ki/page.tsx). */
export type KiBilder = Record<"plan" | "schicht" | "frage", ReactNode>;

function Rollen({ bild }: { bild: KiBilder }) {
  const { t } = useT();
  const [an, setAn] = useState(0), liste = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = [...liste.current!.children];
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setAn(els.indexOf(e.target)); }), { rootMargin: "-40% 0px -55% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  const zu = (n: number) => { const e = liste.current!.children[n]; window.scrollTo({ top: window.scrollY + e.getBoundingClientRect().top - 120, behavior: ruhig() ? "auto" : "smooth" }); };
  const kachel = (h: string, p: string, feld: ReactNode) => <div><Stapel h={h} p={p} /><div className={s.feld} aria-hidden>{feld}</div></div>;
  const rollen: [string, ReactNode, ReactNode][] = [
    ["b1", kachel(t("site.kr.b1.a.t"), t("site.kr.b1.a.p"), bild.plan),
      kachel(t("site.kr.b1.b.t"), t("site.kr.b1.b.p"), <div className={s.blatt}><div className={s.gespraech}><p>{t("site.bt.a.q")}</p><p><NelloSeide size={24} /><span>{t("site.bt.a.a")}</span></p></div>{[[["Lena"], "Lena Beispiel", "Praxis Dr. Sommer", "06:00–08:00"], [["Marco", "Anna"], "Marco, Anna", "Büro am Stadtpark", "08:00–12:00"]].map(([wer, n, ort, zeit]) => <div key={zeit as string} className={s.person}><Gesichter wer={wer as string[]} size={36} /><span><b>{n}</b><small>{ort}</small></span><time>{zeit}</time></div>)}</div>)],
    ["b2", kachel(t("site.kr.b2.a.t"), t("site.schutz.s1p"), bild.schicht),
      kachel(t("site.schutz.s2t"), t("site.schutz.s2p"), <div className={s.blatt}><div className={s.person}><Gesichter wer={["Lena"]} size={36} /><span><b>Lena Beispiel</b><small>Praxis Dr. Sommer</small></span></div><div className={s.liste}>{[["06:02", "start"], ["09:30", "pause"], ["14:02", "ende"]].map(([z, k]) => <span key={z}><time>{z}</time>{t(`site.schutz.g.${k}`)}<Haken /></span>)}</div></div>)],
    ["b3", kachel(t("site.av2.s3.t"), t("site.av2.s3.p"), bild.frage),
      kachel(t("site.av2.s2.t"), t("site.av2.s2.p"), <Anbieter />)],
  ];
  return (
    <section className={s.teil}>
      <h2>{t("site.kr.h2")}</h2>
      <div className={s.rollen}>
        <nav aria-label={t("site.kr.h2")}>{rollen.map(([k], n) => <button type="button" key={k} aria-current={n === an ? "true" : undefined} onClick={() => zu(n)}>{t(`site.kr.n${n + 1}`)}</button>)}</nav>
        <div ref={liste}>{rollen.map(([k, a, b]) => <article key={k}><header><Stapel h={t(`site.kr.${k}.h`)} p={t(`site.kr.${k}.p`)} /><span className={s.gast} aria-hidden><NelloRaum wer={ROLLE[k]} /></span></header><div className={s.zwei}>{a}{b}</div></article>)}</div>
      </div>
    </section>
  );
}

function Darf() {
  const { t } = useT();
  return (
    <section className={`${s.teil} ${s.grau}`}>
      <h2>{t("site.kq.h2")}</h2>
      <div className={s.darf}>
        <article>
          <Stapel h={t("site.kq.wt")} p={t("site.kq.wp")} />
          <Link prefetch={false} href="/konnektoren" className={s.zweite}>{t("site.kq.wl")}</Link>
          <Puzzle />
        </article>
        {["chat", "freigabe", "schloss", "objekte"].map((z, i) => <article key={z}><Stapel h={t(`site.kq.${i + 1}t`)} p={t(`site.kq.${i + 1}p`)} /><Zeichen n={z} /></article>)}
      </div>
    </section>
  );
}

const SCHRITT = 5200;
/** Wer im Film mitspielt. Im ersten Schritt hört nur die Welle zu, ab dem zweiten steht ein Nello auf der Bühne. */
const BUEHNE: Wer[] = ["schuerze", "schuerze", "weiss", "hut", "wagen"];

/** Der Ablauf in fünf Schritten: oben die Schritte mit einem Strich, der zeigt, wie weit es ist, darunter auf derselben Fläche je eine Szene. Nello steht auf dem unteren Rand der Karte. */
function Ablauf() {
  const { t } = useT();
  const [n, setN] = useState(0), [ref, da] = useSicht<HTMLElement>(0.35);
  useEffect(() => { if (!da || ruhig()) return; const id = window.setTimeout(() => setN((x) => (x + 1) % 5), SCHRITT); return () => window.clearTimeout(id); }, [da, n]);
  const szene = [
    <div key="0" className={s.hoert}><NelloSeide size={132} ruhe={0.3} rede={n} dauer={3800} /><p>{t("site.aven.s.q").split(" ").map((w, i) => <i key={i} style={{ "--i": i } as CSSProperties}>{w} </i>)}</p></div>,
    <div key="1" className={s.liste}>{[1, 2, 3].map((i) => <span key={i} style={{ "--i": i } as CSSProperties}>{t(`site.aven.s.c${i}`)}<Haken /></span>)}</div>,
    <div key="2" className={s.frage} data-laeuft><b>{t("site.aven.s.pl2")}</b><small>{t("site.aven.s.pl")}</small><em><span>{t("site.aven.s.ok")}</span><Haken /></em><em>{t("site.av2.s3.nein")}</em></div>,
    <div key="3" className={s.verbund}><div className={s.logos}>{KIS.map((k, i) => <span key={k[0]} style={{ "--i": i } as CSSProperties}><Logo ki={k} /></span>)}</div><span className={s.chip}><Haken />{t("site.aven.s.angelegt")}</span></div>,
    <div key="4" className={s.liste}>{["06:02", "10:15", "17:30"].map((z, i) => <span key={z} style={{ "--i": i + 1 } as CSSProperties}><time>{z}</time>{t(`site.sec.m2.r${i + 1}`)}<Haken /></span>)}</div>,
  ];
  return (
    <section ref={ref} className={s.teil}>
      <h2>{t("site.sec.h")} <span>{t("site.sec.lead")}</span></h2>
      <div className={s.film} data-an={da || undefined}>
        <div className={s.reiter}>{[0, 1, 2, 3, 4].map((i) => <button type="button" key={i} aria-pressed={i === n} onClick={() => setN(i)}><u><i key={i === n ? `an${n}` : "aus"} /></u><b>{t(`site.aven.a${i + 1}t`)}</b><span>{t(`site.aven.a${i + 1}p`)}</span></button>)}</div>
        <div className={s.leinwand} aria-hidden><span className={s.gast} data-weg={!n || undefined}><NelloRaum wer={BUEHNE[n]} danach={BUEHNE[(n + 1) % 5]} winkt={n === 2} satz={n} /></span><div key={n} data-neben={!!n || undefined}>{szene[n]}</div></div>
      </div>
      <div className={s.vier}>{["freigabe", "kontrolle", "team", "wunsch"].map((z, i) => <article key={z}><Stapel h={t(`site.sec.c${i + 1}.h`)} p={t(`site.sec.c${i + 1}.p`)} /><Zeichen n={z} /></article>)}</div>
    </section>
  );
}

export default function NeuKi({ tarif, bild }: { tarif: string; bild: KiBilder }) {
  return <div className={s.ki}><Kopf /><Freigabe tarif={tarif} /><Tag /><Rollen bild={bild} /><Darf /><Ablauf /></div>;
}
