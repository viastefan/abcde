"use client";

import type { CSSProperties, ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import Leiste from "./Leiste";
import { NeuLoginMarke } from "./NeuLoginForm";
import s from "./login.module.css";

/** Die Sätze rechts wechseln sich ab (Stefan, 31.12.2026). */
const SAETZE = ["auth.startSub", "site.neu.fenster.a", "site.neu.k2.t", "site.neu.k1.t", "site.neu.k3.t"] as const;

/** Seiten ohne Kopf und Fuß (Anmelden, Konto anlegen, Einladung, KI verbinden): links das Logo und nur das Nötige, rechts eine ruhige graue Fläche mit einem Satz und der App. */
export default function NeuRahmen({ children, fein }: { children: ReactNode; fein?: ReactNode }) {
  const { t } = useT();
  /* eslint-disable @next/next/no-img-element */
  return (
    <div className={s.login}>
      <Leiste />
      <main className={s.links}>
        <NeuLoginMarke />
        {children}
        <p className={s.fein}>{fein}</p>
      </main>
      <div className={s.rechts} aria-hidden>
        <p className={s.saetze}>{SAETZE.map((k, i) => <span key={k} style={{ "--i": i } as CSSProperties}>{t(k)}</span>)}</p>
        <div className={s.schirm}><img src="/media/neu/app/heute.webp?v=4" alt="" width={1600} height={1000} /></div>
      </div>
    </div>
  );
}
