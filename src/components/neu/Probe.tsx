"use client";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import { useT } from "@/lib/i18n/client";
import g from "./seite.module.css";
import s from "./probe.module.css";

/**
 * „Probier es mit deiner Liste." (Überraschung auf /wechsel, Stefan, 31.12.2026): Zeilen einfügen oder eine CSV- oder Textdatei hineinziehen, daneben entstehen sofort die Personen in Stundello.
 * Rechnet nur im Browser: kein Upload, nichts wird gespeichert. Mehr als 200 Zeilen liest die Probe nicht.
 */
type S = "de" | "en" | "ru" | "pl";
const TX: Record<string, Record<S, string>> = {
  h: { de: "Probier es mit deiner Liste.", en: "Try it with your own list.", ru: "Попробуй со своим списком.", pl: "Wypróbuj ze swoją listą." },
  h2: { de: "Jetzt, hier, ohne Konto.", en: "Right here, no account.", ru: "Прямо здесь, без аккаунта.", pl: "Tutaj, bez konta." },
  feld: { de: "Liste einfügen oder Datei hierher ziehen", en: "Paste a list or drop a file here", ru: "Вставь список или перетащи файл", pl: "Wklej listę lub przeciągnij plik" },
  datei: { de: "Datei wählen", en: "Choose a file", ru: "Выбрать файл", pl: "Wybierz plik" }, neu: { de: "Leeren", en: "Clear", ru: "Очистить", pl: "Wyczyść" },
  privat: { de: "Bleibt in deinem Browser. Nichts wird hochgeladen.", en: "Stays in your browser. Nothing is uploaded.", ru: "Остаётся в твоём браузере. Ничего не загружается.", pl: "Zostaje w przeglądarce. Nic nie jest wysyłane." },
  team: { de: "Dein Team", en: "Your team", ru: "Твоя команда", pl: "Twój zespół" }, doppelt: { de: "Doppelt, du entscheidest", en: "Duplicate, you decide", ru: "Дубль, решаешь ты", pl: "Duplikat, Ty decydujesz" },
  leer: { de: "Sobald du links etwas einfügst, steht hier dein Team.", en: "Paste something on the left and your team appears here.", ru: "Вставь что-нибудь слева, и здесь появится команда.", pl: "Wklej coś po lewej, a tu pojawi się zespół." },
  std: { de: "h je Woche", en: "h per week", ru: "ч в неделю", pl: "h tygodniowo" }, art: { de: "Diese Datei liest die Probe nicht. CSV oder Text geht.", en: "This demo reads CSV or text files only.", ru: "Здесь можно открыть только CSV или текст.", pl: "Tu działa tylko CSV lub tekst." },
};
const BEISPIEL = "Vorname;Nachname;E-Mail;Telefon;Std\nAna;Kovač;ana@beispiel.de;0170 5550101;30\nJonas;Weber;jonas@beispiel.de;0170 5550102;20\nMarta;Nowak;marta@beispiel.de;;15\nana;kovač;ana@beispiel.de;0170 5550101;30";
type Person = { name: string; mail?: string; tel?: string; std?: string; doppelt?: boolean };
const KOPF = /^(vor|nach)?name$|^name$|e-?mail|telefon|handy|mobil|phone|^std|stunden|hours|imię|nazwisko|имя|фамилия|телефон/i;
const gross = (x: string) => x.replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase());

/** Trennzeichen raten, Kopfzeile erkennen, je Zeile E-Mail, Telefon, Stunden und den Rest als Namen lesen. */
export function lesen(text: string): Person[] {
  const zeilen = text.replace(/\r/g, "").split("\n").map((z) => z.trim()).filter(Boolean).slice(0, 200); if (!zeilen.length) return [];
  const trenner = [";", "\t", ","].map((x) => [x, zeilen[0].split(x).length] as const).sort((a, b) => b[1] - a[1])[0], teil = (z: string) => (trenner[1] > 1 ? z.split(trenner[0]) : [z]).map((x) => x.trim().replace(/^"|"$/g, ""));
  const ohne = teil(zeilen[0]).some((x) => KOPF.test(x)) ? zeilen.slice(1) : zeilen, schon = new Set<string>();
  return ohne.map((z) => {
    const p: Person = { name: "" }, rest: string[] = [];
    for (const x of teil(z)) {
      if (!x) continue;
      const m = x.match(/[^\s<>,;]+@[^\s<>,;]+/);
      if (m) { p.mail ??= m[0].toLowerCase(); const r = x.replace(m[0], "").replace(/[<>()]/g, "").trim(); if (r) rest.push(r); }
      else if (/^[+0][\d\s/()-]{5,}$/.test(x)) p.tel ??= x;
      else if (/^\d{1,2}([.,]\d+)?\s*(h|std\.?|stunden)?$/i.test(x)) p.std ??= x.replace(/[^\d.,]/g, "");
      else rest.push(x);
    }
    p.name = gross(rest.slice(0, 2).join(" ") || p.mail?.split("@")[0].replace(/[._]/g, " ") || "");
    const k = (p.mail || p.name).toLocaleLowerCase(); p.doppelt = schon.has(k) || undefined; schon.add(k);
    return p;
  }).filter((p) => p.name);
}

export default function Probe() {
  const { lang } = useT(), t = (k: string) => TX[k][(lang as S) in TX[k] ? (lang as S) : "de"];
  const [text, setText] = useState(BEISPIEL), [ueber, setUeber] = useState(false), [fehler, setFehler] = useState(false), wahl = useRef<HTMLInputElement>(null);
  const leute = useMemo(() => lesen(text), [text]);
  const datei = async (f?: File | null) => { if (!f) return; const ok = /\.(csv|txt|tsv)$/i.test(f.name) && f.size < 400_000; setFehler(!ok); if (ok) setText((await f.text()).slice(0, 60_000)); };
  return (
    <section className={g.teil}>
      <h2>{t("h")} <span>{t("h2")}</span></h2>
      <div className={`${g.buehne} ${s.probe}`} data-ueber={ueber || undefined} onDragOver={(e) => { e.preventDefault(); setUeber(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setUeber(false); }} onDrop={(e) => { e.preventDefault(); setUeber(false); void datei(e.dataTransfer.files[0]); }}>
        <div className={s.blatt}>
          <textarea value={text} onChange={(e) => { setFehler(false); setText(e.target.value); }} aria-label={t("feld")} placeholder={t("feld")} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
          <div><button type="button" onClick={() => wahl.current?.click()}>{t("datei")}</button>{text && <button type="button" onClick={() => setText("")}>{t("neu")}</button>}<input ref={wahl} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden onChange={(e) => { void datei(e.target.files?.[0]); e.target.value = ""; }} /></div>
        </div>
        <div className={s.team}>
          <header><b>{t("team")}</b><span aria-live="polite">{leute.filter((p) => !p.doppelt).length}</span></header>
          {leute.length ? <ul>{leute.slice(0, 60).map((p, i) => (
            <li key={`${p.name}${i}`} data-doppelt={p.doppelt} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
              <i aria-hidden>{p.name.split(" ").map((x) => x[0]).join("").slice(0, 2).toLocaleUpperCase()}</i>
              <span><b>{p.name}</b><small>{p.doppelt ? t("doppelt") : [p.mail, p.tel].filter(Boolean).join(" · ") || " "}</small></span>
              {p.std && !p.doppelt && <em>{p.std} {t("std")}</em>}
            </li>
          ))}</ul> : <p>{t("leer")}</p>}
        </div>
      </div>
      <p className={g.fussnote} role="status">{fehler ? t("art") : t("privat")}</p>
    </section>
  );
}
