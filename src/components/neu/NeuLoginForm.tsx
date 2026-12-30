"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import s from "./login.module.css";

/**
 * Anmelden in zwei Schritten (Stefan, 30.12.2026): erst die Adresse, dann der sechsstellige Code in eingedrückten Feldern.
 * Nutzt dieselben Wege wie das bisherige Formular (/api/auth/code/request und /verify, AuthForm.tsx). Neue Adresse: der Name wird nachgefragt, dann entsteht das Konto. Ohne JavaScript geht die Adresse wie bisher an /login.
 */
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type Antwort = { ok: boolean; status: number; error?: string; reason?: string; needName?: boolean };
const senden = async (weg: string, body: object): Promise<Antwort | null> => {
  const r = await fetch(`/api/auth/code/${weg}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return null;
  const d = (await r.json().catch(() => null)) as Omit<Antwort, "ok" | "status"> | null;
  return d && { ...d, ok: r.ok, status: r.status };
};

export default function NeuLoginForm({ wege }: { wege: ReactNode }) {
  const { t } = useT();
  const [mail, setMail] = useState(""), [schritt, setSchritt] = useState<"mail" | "code" | "name">("mail"), [code, setCode] = useState(""), [name, setName] = useState("");
  const [fehler, setFehler] = useState(""), [laeuft, setLaeuft] = useState(false), [warte, setWarte] = useState(0), [fokus, setFokus] = useState(false);
  const feld = useRef<HTMLInputElement>(null);
  useEffect(() => { if (warte <= 0) return; const id = window.setTimeout(() => setWarte((x) => x - 1), 1000); return () => window.clearTimeout(id); }, [warte]);
  useEffect(() => { if (schritt !== "mail") feld.current?.focus({ preventScroll: true }); }, [schritt]);

  const anfordern = async () => {
    setFehler(""); setLaeuft(true);
    const r = await senden("request", { email: mail.trim() });
    setLaeuft(false);
    if (!r?.ok) { setFehler(r?.reason === "email" ? t("auth.badEmail") : r?.error || t("site.archiv.err.offline")); return; }
    setCode(""); setWarte(60); setSchritt("code");
  };
  const pruefen = async (c: string, n?: string) => {
    setFehler(""); setLaeuft(true);
    const r = await senden("verify", { email: mail.trim(), code: c, name: n });
    if (r?.ok) { window.location.assign("/app"); return; }
    setLaeuft(false);
    if (r?.needName) { setSchritt("name"); return; }
    if (schritt === "name") setSchritt("code");
    setCode("");
    setFehler(r?.reason === "wrong" ? t("auth.codeWrong") : r?.reason === "expired" || r?.reason === "none" ? t("auth.codeExpired") : r?.error || t("site.archiv.err.offline"));
    if (r?.reason === "expired" || r?.reason === "none") setWarte(0);
    feld.current?.focus({ preventScroll: true });
  };
  const absenden = (e: FormEvent) => {
    e.preventDefault();
    if (laeuft) return;
    if (schritt === "mail") { if (MAIL.test(mail.trim())) void anfordern(); else setFehler(t("auth.badEmail")); }
    else if (schritt === "name") { if (name.trim()) void pruefen(code, name.trim()); else setFehler(t("auth.needName")); }
    else if (code.length === 6) void pruefen(code);
  };
  const tippen = (w: string) => { const c = w.replace(/\D/g, "").slice(0, 6); setCode(c); setFehler(""); if (c.length === 6 && c !== code && !laeuft) void pruefen(c); };
  const hinweis = <p className={s.fehler} role="alert">{fehler}</p>;

  if (schritt === "mail") return (
    <form className={s.form} action="/login" method="get" onSubmit={absenden} noValidate>
      <h1>{t("auth.tWelcomeBack")} <span>{t("auth.tNoPassword")} {t("auth.tCodeOnly")}</span></h1>
      {wege}
      <p className={s.oder}>{t("auth.orEmail")}</p>
      <label className={s.feld}><input type="email" name="id" autoComplete="email" inputMode="email" required placeholder=" " value={mail} onChange={(e) => { setMail(e.target.value); setFehler(""); }} /><span>{t("auth.email")}</span></label>
      {hinweis}
      <button type="submit" disabled={laeuft}>{t("auth.requestCode")}</button>
      <Link prefetch={false} href="/register?von=neu-login">{t("auth.newHere")}</Link>
      <Link prefetch={false} href="/demo-start" className={s.leise}>{t("auth.demoNoAccount")}</Link>
    </form>
  );
  return (
    <form className={`${s.form} ${s.zwei}`} onSubmit={absenden} noValidate>
      {schritt === "code" ? (
        <>
          <h1>{t("auth.enterCode")} <span>{t("auth.tJustSent")} {mail.trim()}</span></h1>
          {/* Ein einziges echtes Feld über den sechs Mulden: so füllen iPhone und Android den Code aus der Mail von selbst ein. */}
          <label className={s.pin} data-fokus={fokus || undefined} data-falsch={fehler ? "" : undefined} data-laeuft={laeuft || undefined}>
            {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} data-dran={i === Math.min(code.length, 5) || undefined} aria-hidden>{code[i] && <b>{code[i]}</b>}</i>)}
            <input ref={feld} type="text" inputMode="numeric" autoComplete="one-time-code" aria-label={t("site.neu.code")} value={code} onChange={(e) => tippen(e.target.value)} onFocus={() => setFokus(true)} onBlur={() => setFokus(false)} />
          </label>
          {hinweis}
          <button type="submit" disabled={laeuft || code.length < 6}>{t("auth.signIn")}</button>
          <div className={s.neben}>
            <button type="button" disabled={warte > 0 || laeuft} onClick={() => void anfordern()}>{warte > 0 ? t("auth.resendIn", { time: `0:${String(warte % 60 || (warte ? 60 : 0)).padStart(2, "0")}`.replace("0:60", "1:00") }) : t("auth.resend")}</button>
            <button type="button" onClick={() => { setSchritt("mail"); setCode(""); setFehler(""); }}>{t("auth.otherEmail")}</button>
          </div>
        </>
      ) : (
        <>
          <h1>{t("auth.tCreateAccount")} <span>{t("auth.noAccount")}</span></h1>
          <label className={s.feld}><input ref={feld} type="text" autoComplete="name" required placeholder=" " value={name} onChange={(e) => { setName(e.target.value); setFehler(""); }} /><span>{t("auth.yourName")}</span></label>
          {hinweis}
          <button type="submit" disabled={laeuft}>{t("auth.createAccount")}</button>
        </>
      )}
    </form>
  );
}
