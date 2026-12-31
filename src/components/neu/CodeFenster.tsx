"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import NelloSeide from "./NelloSeide";
import SchleierLeiste from "./SchleierLeiste";
import { rememberJoin } from "@/lib/joinCode";
import { useT } from "@/lib/i18n/client";
import s from "./code.module.css";

/**
 * Einladungs-Code eingeben (Stefan, 31.12.2026: „Schriften passen nicht, zu dick, t2 nicht richtig"). Ein Fenster für Handy und Rechner, dasselbe klare Glas wie der Chat, Feld und Taste wie bei der Anmeldung.
 * Der Code wird beim Tippen geprüft (/api/code-check). Stimmt er, begrüßt das Fenster mit dem Namen der Firma und führt zum Konto anlegen; der Code reist mit.
 */
type Stand = { s: "leer" | "prueft" | "falsch" | "viele" | "ok"; firma?: string };

export default function CodeFenster({ zu }: { zu: () => void }) {
  const { t } = useT(), router = useRouter();
  const [code, setCode] = useState(""), [stand, setStand] = useState<Stand>({ s: "leer" });
  const karte = useRef<HTMLDivElement>(null), feld = useRef<HTMLInputElement>(null), schliessen = useRef(zu);
  schliessen.current = zu;

  useEffect(() => {
    if (code.length < 4) { setStand({ s: "leer" }); return; }
    setStand({ s: "prueft" });
    const ab = new AbortController(), id = window.setTimeout(() => {
      fetch(`/api/code-check?code=${encodeURIComponent(code)}`, { signal: ab.signal })
        .then(async (r) => ({ zuViele: r.status === 429, d: (await r.json()) as { valid?: boolean; company?: string } }))
        .then(({ zuViele, d }) => setStand(d.valid ? { s: "ok", firma: d.company } : { s: zuViele ? "viele" : "falsch" }))
        .catch(() => { if (!ab.signal.aborted) setStand({ s: "leer" }); });
    }, 600);
    return () => { window.clearTimeout(id); ab.abort(); };
  }, [code]);

  // Stimmt der Code, kurz begrüßen und dann weiter.
  useEffect(() => {
    if (stand.s !== "ok") return;
    rememberJoin(code);
    const id = window.setTimeout(() => { router.push(`/register?von=code&code=${encodeURIComponent(code)}`); schliessen.current(); }, 1900);
    return () => window.clearTimeout(id);
  }, [stand.s, code, router]);

  // Escape schließt, das Feld ist gleich dran, am Handy steht die Karte über der Tastatur.
  useEffect(() => {
    const vorher = document.activeElement as HTMLElement | null, v = window.visualViewport;
    const taste = (e: KeyboardEvent) => { if (e.key === "Escape") schliessen.current(); };
    const rueck = () => karte.current?.style.setProperty("--unten", `${v ? Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)) : 0}px`);
    feld.current?.focus({ preventScroll: true });
    document.addEventListener("keydown", taste); v?.addEventListener("resize", rueck); v?.addEventListener("scroll", rueck);
    return () => { document.removeEventListener("keydown", taste); v?.removeEventListener("resize", rueck); v?.removeEventListener("scroll", rueck); vorher?.focus?.({ preventScroll: true }); };
  }, []);

  const absenden = (e: FormEvent) => { e.preventDefault(); if (code.length < 4) feld.current?.focus(); };
  const fehler = stand.s === "falsch" ? t("site.code.falsch") : stand.s === "viele" ? t("site.code.viele") : "";
  return createPortal(
    <>
      <div className={s.schleier} onClick={zu} aria-hidden /><SchleierLeiste />
      <div ref={karte} className={s.karte} role="dialog" aria-modal="true" aria-label={t("site.code.open")}>
        <button type="button" className={s.zu} onClick={zu} aria-label={t("site.code.zu")}><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg></button>
        {stand.s === "ok" ? (
          <div className={s.da} role="status">
            <NelloSeide size={76} />
            <h2>{stand.firma ? t("site.code.ok", { name: stand.firma }) : t("site.code.okLeer")}</h2>
            <p>{t("site.code.okP")}</p>
          </div>
        ) : (
          <form onSubmit={absenden} noValidate>
            <h2>{t("site.code.title")}</h2>
            <p>{t("site.code.hint")}</p>
            <label className={s.feld}>
              <input ref={feld} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16))} placeholder=" " autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" aria-invalid={fehler ? true : undefined} />
              <span>{t("site.code.ph")}</span>
              {stand.s === "prueft" && <i aria-hidden><NelloSeide size={26} /></i>}
            </label>
            <div className={s.fehler} role="alert">{fehler && <small key={fehler}>{fehler}</small>}</div>
            <button type="submit" className={s.weiter} data-bereit={code.length > 3 || undefined}>{t(stand.s === "prueft" ? "site.code.prueft" : "site.code.go")}</button>
          </form>
        )}
      </div>
    </>,
    document.body,
  );
}
