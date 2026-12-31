"use client";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import { useT } from "@/lib/i18n/client";
import { autoMap, detectPreset } from "@/lib/import/schema";
import g from "./seite.module.css";
import s from "./probe.module.css";

/**
 * „Probier es mit deiner Liste." (Überraschung auf /wechsel, Stefan, 31.12.2026): Zeilen einfügen oder eine CSV- oder Textdatei hineinziehen, daneben entstehen sofort die Personen in Stundello.
 * Rechnet nur im Browser: kein Upload, nichts wird gespeichert. Mit Kopfzeile ordnet sie die Spalten zu wie der Import der App (lib/import/schema.ts), ohne Kopfzeile rät sie.
 */
type S = "de" | "en" | "ru" | "pl";
const TX: Record<string, Record<S, string>> = {
  h: { de: "Probier es mit deiner Liste.", en: "Try it with your own list.", ru: "Попробуй со своим списком.", pl: "Wypróbuj ze swoją listą." },
  h2: { de: "Jetzt, hier, ohne Konto.", en: "Right here, no account.", ru: "Прямо здесь, без аккаунта.", pl: "Tutaj, bez konta." },
  feld: { de: "Liste einfügen oder Datei hierher ziehen", en: "Paste a list or drop a file here", ru: "Вставь список или перетащи файл", pl: "Wklej listę lub przeciągnij plik" },
  datei: { de: "Datei wählen", en: "Choose a file", ru: "Выбрать файл", pl: "Wybierz plik" }, neu: { de: "Leeren", en: "Clear", ru: "Очистить", pl: "Wyczyść" },
  privat: { de: "Bleibt in deinem Browser. Nichts wird hochgeladen.", en: "Stays in your browser. Nothing is uploaded.", ru: "Остаётся в твоём браузере. Ничего не загружается.", pl: "Zostaje w przeglądarce. Nic nie jest wysyłane." },
  team: { de: "Dein Team", en: "Your team", ru: "Твоя команда", pl: "Twój zespół" }, doppelt: { de: "Doppelt, wird übersprungen", en: "Duplicate, will be skipped", ru: "Дубликат, пропускается", pl: "Duplikat, zostanie pominięty" },
  offen: { de: "Gültige E-Mail fehlt noch", en: "Valid email still missing", ru: "Не хватает верного e-mail", pl: "Brakuje poprawnego e-maila" }, mehr: { de: "und {n} weitere", en: "and {n} more", ru: "и ещё {n}", pl: "i jeszcze {n}" },
  leer: { de: "Sobald du etwas einfügst, steht hier dein Team.", en: "Paste something and your team appears here.", ru: "Вставь что-нибудь, и здесь появится команда.", pl: "Wklej coś, a tu pojawi się zespół." },
  std: { de: "h je Woche", en: "h per week", ru: "ч в неделю", pl: "h tygodniowo" }, art: { de: "Diese Datei liest die Probe nicht. CSV oder Text geht.", en: "This demo reads CSV or text files only.", ru: "Здесь можно открыть только CSV или текст.", pl: "Tu działa tylko CSV lub tekst." },
  gross: { de: "Die Datei ist zu groß für die Probe.", en: "This file is too large for the demo.", ru: "Файл слишком большой для пробы.", pl: "Plik jest za duży na próbę." },
};
const BEISPIEL = "Vorname;Nachname;E-Mail;Telefon;Wochenstunden\nAna;Kovač;ana@beispiel.de;0170 5550101;30\nJonas;Weber;jonas@beispiel.de;0170 5550102;20\nMarta;Nowak;marta@beispiel.de;;15\nana;kovač;ana@beispiel.de;0170 5550101;30";
type Person = { name: string; mail?: string; tel?: string; std?: string; doppelt?: boolean };
/** So viel liest die Probe aus einer Datei, und so viele Personen zeigt sie. */
const GRENZE = 200_000, SICHTBAR = 60;
const KOPF = /^((vor|nach|voller ?|mitarbeiter)?name|mail)$|e-?mail|telefon|handy|mobil|phone|^std\b|stunden|hours|imię|nazwisko|имя|фамилия|телефон/i;
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Nur ganz klein geschriebene Namen bekommen große Anfangsbuchstaben: „Peter von Berg“ bleibt, wie es ist. */
const gross = (x: string) => (x === x.toLocaleLowerCase() ? x.replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase()) : x);
/** Zeile am Trennzeichen teilen, Trennzeichen in Anführungszeichen zählen nicht. */
const teilen = (zeile: string, trenner: string) => { const aus = [""]; let zu = false; for (const c of zeile) { if (c === '"') zu = !zu; else if (c === trenner && !zu) aus.push(""); else aus[aus.length - 1] += c; } return aus.map((x) => x.trim()); };

/** Ohne Kopfzeile: E-Mail, Telefon und Stunden an ihrer Form erkennen, der Rest ist der Name. */
function raten(felder: string[]): Person {
  const p: Person = { name: "" }, rest: string[] = [];
  for (const x of felder) {
    const m = x.match(/[^\s<>,;]+@[^\s<>,;]+/);
    if (m) { if (MAIL.test(m[0])) p.mail ??= m[0].toLowerCase(); const r = x.replace(m[0], "").replace(/[<>()]/g, "").trim(); if (r) rest.push(r); }
    else if (/^[+\d][\d\s/()-]{6,}$/.test(x)) p.tel ??= x;
    else if (/^\d{1,2}([.,]\d)?\s*(h|std\.?|stunden)?$/i.test(x)) p.std ??= x.replace(/[^\d.,]/g, "");
    else if (x && !/\d|\(at\)/i.test(x)) rest.push(x);
  }
  p.name = rest[0]?.includes(" ") ? rest[0] : rest.slice(0, 2).join(" ");
  return p;
}

/** Trennzeichen und Kopfzeile erkennen, dann je Zeile eine Person lesen. */
export function lesen(text: string): Person[] {
  const zeilen = text.split(/\r?\n|\r/).filter((z) => z.trim()); if (!zeilen.length) return [];
  const oben = zeilen.slice(0, 5), trenner = [";", ",", "\t"].map((x) => [x, oben.join("\n").split(x).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  // Über der Kopfzeile kann noch ein Titel stehen. Eine Zeile mit Adresse ist nie die Kopfzeile, ein Feld mit Zahl kein Spaltenname.
  const k = oben.findIndex((z) => !z.includes("@") && teilen(z, trenner).some((x, i) => !/\d/.test(x) && (KOPF.test(x) || (!i && /^mitarbeiter$/i.test(x))))), kopf = k < 0 ? [] : teilen(zeilen[k], trenner);
  const wo = autoMap("employees", kopf, detectPreset(kopf)), kennt = wo.name != null || wo.firstName != null || wo.lastName != null, schon = new Set<string>();
  return zeilen.slice(k + 1).map((z) => {
    const f = teilen(z, trenner), feld = (x: string) => { const i = wo[x]; return i == null ? "" : f[i] ?? ""; };
    const p: Person = kennt ? { name: feld("name") || [feld("firstName"), feld("lastName")].filter(Boolean).join(" "), mail: MAIL.test(feld("email")) ? feld("email").toLowerCase() : undefined, tel: feld("phone") || undefined, std: feld("weeklyHours").match(/\d+([.,]\d+)?/)?.[0] } : raten(f);
    p.name = gross(p.name || p.mail?.split("@")[0].replace(/[._]/g, " ") || "");
    if (p.mail) { p.doppelt = schon.has(p.mail) || undefined; schon.add(p.mail); }
    return p;
  }).filter((p) => p.name);
}

/** Umlaute stimmen auch, wenn Excel die Datei in Windows-1252 oder UTF-16 gespeichert hat (wie decodeText im Import der App). */
const entziffern = (b: ArrayBuffer) => {
  const [x, y] = new Uint8Array(b);
  if (x === 0xff && y === 0xfe) return new TextDecoder("utf-16le").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
};

export default function Probe() {
  const { lang } = useT(), t = (k: string) => TX[k][(lang as S) in TX[k] ? (lang as S) : "de"];
  const [text, setText] = useState(BEISPIEL), [ueber, setUeber] = useState(false), [fehler, setFehler] = useState<"" | "art" | "gross">(""), wahl = useRef<HTMLInputElement>(null);
  const leute = useMemo(() => lesen(text), [text]);
  const datei = async (f?: File | null) => { if (!f) return; const nein = !/\.(csv|txt|tsv)$/i.test(f.name) ? "art" : f.size > GRENZE ? "gross" : ""; setFehler(nein); if (!nein) setText(entziffern(await f.arrayBuffer())); };
  return (
    <section className={g.teil}>
      <h2>{t("h")} <span>{t("h2")}</span></h2>
      <div className={`${g.buehne} ${s.probe}`} data-ueber={ueber || undefined} onDragOver={(e) => { e.preventDefault(); setUeber(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setUeber(false); }} onDrop={(e) => { e.preventDefault(); setUeber(false); void datei(e.dataTransfer.files[0]); }}>
        <div className={s.blatt}>
          <textarea value={text} onChange={(e) => { setFehler(""); setText(e.target.value); }} aria-label={t("feld")} placeholder={t("feld")} spellCheck={false} autoCapitalize="off" autoCorrect="off" />
          <div><button type="button" onClick={() => wahl.current?.click()}>{t("datei")}</button>{text && <button type="button" onClick={() => { setFehler(""); setText(""); }}>{t("neu")}</button>}<input ref={wahl} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden onChange={(e) => { void datei(e.target.files?.[0]); e.target.value = ""; }} /></div>
        </div>
        <div className={s.team}>
          <header><b>{t("team")}</b><span aria-live="polite">{leute.filter((p) => p.mail && !p.doppelt).length}</span></header>
          {leute.length ? <ul>{leute.slice(0, SICHTBAR).map((p, i) => (
            <li key={`${p.name}${i}`} data-doppelt={p.doppelt || !p.mail || undefined} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
              <i aria-hidden>{p.name.split(" ").map((x) => x[0]).join("").slice(0, 2).toLocaleUpperCase()}</i>
              <span><b>{p.name}</b><small>{p.doppelt ? t("doppelt") : !p.mail ? t("offen") : [p.mail, p.tel].filter(Boolean).join(" · ")}</small></span>
              {p.std && !p.doppelt && <em>{p.std} {t("std")}</em>}
            </li>
          ))}{leute.length > SICHTBAR && <li className={s.weitere}>{t("mehr").replace("{n}", String(leute.length - SICHTBAR))}</li>}</ul> : <p>{t("leer")}</p>}
        </div>
      </div>
      <p className={g.fussnote} role="status">{fehler ? t(fehler) : t("privat")}</p>
    </section>
  );
}
