"use client";

import { useState } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/** Newsletter-Anmeldung (19.12.2026): eine Zeile, Zustimmung per Haken, Bestätigung kommt per Mail. */
export default function NewsletterForm({ className = "", neu = false }: { className?: string; /** Eigene Klassennamen (nlf statt nl) für den Fuß der neuen Startseite, damit die Regeln der alten Website dort nicht greifen. */ neu?: boolean }) {
  const k = neu ? "nlf" : "nl";
  const { t, lang } = useT();
  const [email, setEmail] = useState("");
  const [ja, setJa] = useState(false);
  const [stand, setStand] = useState<"" | "sendet" | "fertig">("");
  const [hinweis, setHinweis] = useState("");
  const senden = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setHinweis(t("site.nl.badMail"));
    if (!ja) return setHinweis(t("site.nl.needJa"));
    setHinweis(""); setStand("sendet");
    try {
      const res = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim(), zustimmung: true, lang, page: window.location.pathname }) });
      if (!res.ok) throw new Error("nl");
      setStand("fertig");
    } catch { setStand(""); setHinweis(t("site.chat.failed")); }
  };
  const feld = { type: "email", value: email, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value), autoComplete: "email", inputMode: "email", maxLength: 254 } as const;
  if (stand === "fertig") return <p className={`${k} ${k}-fertig ${className}`} role="status"><b>{t("site.nl.done")}</b> {t("site.nl.doneText")}</p>;
  return (
    <form className={`${k} ${className}`} onSubmit={senden} noValidate>
      <p className={`${k}-h`}>{t("site.nl.h")}</p>
      <p className={`${k}-p`}>{t("site.nl.p")}</p>
      <div className={`${k}-zeile`}>
        {neu ? <label className="nlf-feld"><input {...feld} placeholder=" " /><span>{t("site.nl.ph")}</span></label> : <input {...feld} placeholder={t("site.nl.ph")} aria-label={t("site.nl.ph")} />}
        <button type="submit" disabled={stand === "sendet"}>{t("site.nl.btn")}</button>
      </div>
      <label className={`${k}-ja`}><input type="checkbox" checked={ja} onChange={(e) => setJa(e.target.checked)} /><span>{t("site.nl.ja")} <Link prefetch={false} href="/datenschutz">{t("site.nl.ds")}</Link></span></label>
      {hinweis && <p className={`${k}-hinweis`} role="alert">{hinweis}</p>}
    </form>
  );
}
