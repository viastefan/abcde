"use client";

import "@/app/website.css"; // die Seite „nicht gefunden" hat kein eigenes Layout
import Link from "next/link";
import { useT } from "@/lib/i18n/client";
import { NelloFigur } from "./NelloFigur";
import NelloSeide from "./NelloSeide";
import { NeuLoginMarke } from "./NeuLoginForm";
import l from "./login.module.css";
import s from "./nichtda.module.css";

const X = {
  de: { h: "Hier ist nichts.", p: "Diese Seite gibt es nicht oder nicht mehr.", heim: "Zur Startseite", hilfe: "Uns schreiben" },
  en: { h: "Nothing here.", p: "This page doesn't exist, or no longer does.", heim: "To the start page", hilfe: "Write to us" },
  pl: { h: "Tu nic nie ma.", p: "Ta strona nie istnieje lub już nie istnieje.", heim: "Strona główna", hilfe: "Napisz do nas" },
  ru: { h: "Здесь пусто.", p: "Такой страницы нет или больше нет.", heim: "На главную", hilfe: "Написать нам" },
} as const;

/** Seite nicht gefunden (31.12.2026): Nello vor seiner Welle, ein Satz, zwei Wege weiter. */
export default function NichtDa() {
  const { lang } = useT(), x = X[lang as keyof typeof X] ?? X.de;
  return (
    <main className={`${l.login} ${s.seite}`}>
      <NeuLoginMarke />
      <div className={s.mitte}>
        <span className={s.nello}><span><NelloSeide size={260} /></span><NelloFigur hoehe={150} /></span>
        <h1>{x.h}</h1>
        <p>{x.p}</p>
        <div><Link prefetch={false} href="/">{x.heim}</Link><Link prefetch={false} href="/kontakt">{x.hilfe}</Link></div>
      </div>
    </main>
  );
}
