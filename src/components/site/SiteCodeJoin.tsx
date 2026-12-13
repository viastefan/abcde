"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { rememberJoin } from "@/lib/joinCode";
import { useT } from "@/lib/i18n/client";

/**
 * Code-Eingabe im Website-Kopf (Stefan, 13.12.2026, 19:35 Uhr): klein
 * als „Code", beim Antippen klappt das Feld breit auf. Abschicken führt
 * zum Anmelden — danach steht die Code-Eingabe mit dem Code bereit.
 */
export default function SiteCodeJoin({ className = "" }: { className?: string }) {
  const { t } = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!open) return;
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
  }, [open, code]);
  const go = () => {
    const c = code.trim();
    if (c.length < 4) return;
    rememberJoin(c);
    router.push(`/register?von=code&code=${encodeURIComponent(c.toUpperCase())}`);
  };
  return (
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
          <button type="submit" className="scj-go" disabled={code.trim().length < 4} aria-label={t("site.code.go")}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </>
      )}
    </form>
  );
}
