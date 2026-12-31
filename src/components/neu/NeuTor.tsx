"use client";

import { useEffect } from "react";
import { useT } from "@/lib/i18n/client";
import { detectStandalone } from "@/lib/install";
import { AppleMark, PlayMark } from "@/components/StoreBadges";
import NeuRahmen from "./NeuRahmen";
import s from "./login.module.css";

const weiter = () => {
  document.cookie = "schifta-browser=1; Path=/; SameSite=Lax; Secure";
  window.location.reload();
};

/** Am Handy im Browser vor Anmelden und Registrieren: der Hinweis auf die App, im Rahmen der Anmeldeseite (31.12.2026). Vorher stand hier noch die alte Seite in altem Blau (MobileGate, jetzt nur noch in der App). */
export default function NeuTor({ ios, store }: { ios: boolean; store: string }) {
  const { t } = useT();
  useEffect(() => { if (detectStandalone()) weiter(); }, []);
  return (
    <NeuRahmen>
      <div className={s.form}>
        <h1>{t(store ? "mg.title" : "mg.bald.title")} <span>{t(store ? "mg.sub" : "mg.bald.sub")}</span></h1>
        {store && <a href={store} className={s.haupt}><span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>{ios ? <AppleMark size={17} /> : <PlayMark size={15} />}{t(ios ? "mg.ios" : "mg.android")}</span></a>}
        <button type="button" className={store ? s.neben : s.haupt} onClick={weiter}>{t(store ? "mg.pass" : "mg.bald.go")}</button>
      </div>
    </NeuRahmen>
  );
}
