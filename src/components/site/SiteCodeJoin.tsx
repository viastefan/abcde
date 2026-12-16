"use client";

import { useRouter } from "next/navigation";
import Sheet from "@/components/Sheet";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Iris from "@/components/Iris";
import { rememberJoin } from "@/lib/joinCode";
import { useT } from "@/lib/i18n/client";

/**
 * Code-Eingabe im Website-Kopf (Stefan, 13.12.2026, 19:35 Uhr): klein
 * als „Code", beim Antippen klappt das Feld breit auf. Abschicken führt
 * zum Anmelden — danach steht die Code-Eingabe mit dem Code bereit.
 */

/** Prueft den Code live gegen die Datenbank (leicht verzoegert). */
function useCodeCheck(code: string) {
  const [st, setSt] = useState<{ state: "idle" | "check" | "ok" | "bad"; company?: string }>({ state: "idle" });
  useEffect(() => {
    const c = code.trim();
    if (c.length < 4) { setSt({ state: "idle" }); return; }
    setSt({ state: "check" });
    const ac = new AbortController();
    const id = window.setTimeout(() => {
      fetch(`/api/code-check?code=${encodeURIComponent(c)}`, { signal: ac.signal })
        .then((r) => r.json())
        .then((j) => setSt(j.valid ? { state: "ok", company: j.company } : { state: "bad" }))
        .catch(() => {});
    }, 380);
    return () => { window.clearTimeout(id); ac.abort(); };
  }, [code]);
  return st;
}

function CodePop({ company, onDone, onClose }: { company?: string; onDone: () => void; onClose: () => void }) {
  const [in_, setIn] = useState(false);
  useEffect(() => {
    const a = requestAnimationFrame(() => setIn(true));
    const id = window.setTimeout(onDone, 2400);
    return () => { cancelAnimationFrame(a); window.clearTimeout(id); };
  }, [onDone]);
  return createPortal(
    <div className={`scj-pop ${in_ ? "is-in" : ""}`} role="dialog" aria-modal="true" onClick={onClose}>
      <div className="scj-pop-box" onClick={(e) => e.stopPropagation()}>
        <span className="scj-pop-iris"><Iris state="generating" tone="grau" size={96} /></span>
        <h3>{company ? `Willkommen bei ${company}` : "Code erkannt"}</h3>
        <p>Dein Code stimmt. Wir bringen dich zu deinem Zugang.</p>
        <i className="scj-pop-bar" />
      </div>
    </div>,
    document.body,
  );
}

export default function SiteCodeJoin({ className = "" }: { className?: string }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [pop, setPop] = useState(false);
  const chk = useCodeCheck(code);
  useEffect(() => { if (chk.state === "ok") setPop(true); }, [chk.state]);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLFormElement>(null);
  // Handy/Touch: Eingabe im Sheet mit Griff (Stefan, 15.12.2026) — nur
  // mobil, am Desktop bleibt das Feld im Kopf.
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 767px), (pointer: coarse)");
    const on = () => setTouch(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  useEffect(() => {
    if (!open || touch) return;
    input.current?.focus();
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node) && !code) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, code, touch]);
  const go = () => {
    const c = code.trim();
    if (c.length < 4 || chk.state !== "ok") return;
    rememberJoin(c);
    router.push(`/register?von=code&code=${encodeURIComponent(c.toUpperCase())}`);
  };
  if (touch) {
    return (
      <>
        {pop && <CodePop company={chk.company} onDone={go} onClose={() => setPop(false)} />}
        <button type="button" className={`scj-btn ${className}`} onClick={() => setOpen(true)} aria-label={t("site.code.open")}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="8" cy="15" r="4" />
            <path d="M11 12l9-9M17 6l3 3M15 8l2 2" />
          </svg>
          {t("site.code.btn")}
        </button>
        <Sheet open={open} onClose={() => setOpen(false)} label={t("site.code.open")} title={t("site.code.title")}>
          <form
            className="scj-sheet"
            onSubmit={(e) => {
              e.preventDefault();
              go();
            }}
          >
            <h2 className="scj-sheet-h">{t("site.code.title")}</h2>
            <p className="scj-sheet-p">{t("site.code.hint")}</p>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder={t("site.code.ph")}
              aria-label={t("site.code.open")}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              className="scj-sheet-in"
            />
            <button type="submit" className="scj-sheet-go" disabled={chk.state !== "ok"}>
              {t("site.code.go")}
            </button>
          </form>
        </Sheet>
      </>
    );
  }
  return (
    <>
    {pop && <CodePop company={chk.company} onDone={go} onClose={() => setPop(false)} />}
    <form
      ref={box}
      className={`scj ${open ? "is-open" : ""} ${className}`}
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      {!open ? (
        <button type="button" className="scj-btn" onClick={() => setOpen(true)} aria-label={t("site.code.open")}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="8" cy="15" r="4" />
            <path d="M11 12l9-9M17 6l3 3M15 8l2 2" />
          </svg>
          {t("site.code.btn")}
        </button>
      ) : (
        <>
          <input
            ref={input}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={t("site.code.ph")}
            aria-label={t("site.code.open")}
            autoCapitalize="characters"
            autoComplete="off"
            className="scj-input"
          />
          <button type="submit" className={`scj-go is-${chk.state}`} disabled={chk.state !== "ok"} aria-label={t("site.code.go")}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </>
      )}
    </form>
    </>
  );
}
