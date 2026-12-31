"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { SFlach } from "@/components/Logo";
import { BRAND } from "@/lib/brand";
import { useT } from "@/lib/i18n/client";
import { rememberJoin } from "@/lib/joinCode";
import { captureSourceWithCta, sourceQueryString } from "@/lib/source";
import s from "./login.module.css";

/**
 * Anmelden und Konto anlegen in zwei Schritten (Stefan, 30.12.2026): erst die Adresse, dann der sechsstellige Code in eingedrückten Feldern.
 * Ersetzt seit 31.12.2026 auf /login und /register das bisherige Formular (AuthForm.tsx) und kann dasselbe: Einladung (?invite=), vorgefüllte Adresse (?id=),
 * Einladungs-Code (?code=, ?rolle=team), Herkunft, Hinweise nach Google, Apple und dem Anmelde-Link, zuletzt benutzter Weg.
 * Neue Adresse: der Name wird nach dem Code gefragt, dann entsteht das Konto. Ohne JavaScript geht die Adresse an /login.
 */
export type LoginAngaben = { mode: "login" | "register"; oauth: { google: boolean; apple: boolean }; oauthNotice?: string | null; inviteToken?: string; initialIdentifier?: string };
type Weg = "google" | "apple" | "email";
const LETZTER = "schifta:last-login";
const merken = (w: Weg) => { try { localStorage.setItem(LETZTER, w); } catch { /* ohne Speicher kein Hinweis */ } };
const ZEICHEN = {
  google: <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" /><path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84Z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" /></svg>,
  apple: <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden><path d="M17.05 12.54c-.03-2.6 2.12-3.85 2.22-3.91-1.21-1.77-3.09-2.01-3.76-2.04-1.6-.16-3.12.94-3.93.94-.81 0-2.06-.92-3.39-.89-1.74.03-3.35 1.01-4.25 2.57-1.81 3.14-.46 7.79 1.3 10.34.86 1.25 1.89 2.65 3.24 2.6 1.3-.05 1.79-.84 3.36-.84 1.57 0 2.01.84 3.39.81 1.4-.03 2.29-1.27 3.14-2.53.99-1.45 1.4-2.85 1.42-2.92-.03-.01-2.72-1.04-2.74-4.13ZM14.46 4.9c.72-.87 1.2-2.08 1.07-3.28-1.03.04-2.28.69-3.02 1.55-.66.77-1.24 2-1.09 3.17 1.15.09 2.33-.58 3.04-1.44Z" /></svg>,
};

/** Logo oben links. Wurde die Seite als eigenes Fenster geöffnet („Kostenlos starten"), schließt es sich. */
export function NeuLoginMarke() {
  return <Link prefetch={false} href="/" className={s.marke} aria-label={BRAND.name} onClick={(e) => { if (window.opener) { e.preventDefault(); window.close(); } }}><SFlach /><b>{BRAND.name.toLowerCase()}</b></Link>;
}

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
type Antwort = { ok: boolean; status: number; error?: string; reason?: string; needName?: boolean };
const senden = async (weg: string, body: object): Promise<Antwort | null> => {
  const r = await fetch(`/api/auth/code/${weg}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return null;
  const d = (await r.json().catch(() => null)) as Omit<Antwort, "ok" | "status"> | null;
  return d && { ...d, ok: r.ok, status: r.status };
};

export default function NeuLoginForm({ mode, oauth, oauthNotice, inviteToken, initialIdentifier }: LoginAngaben) {
  const { t } = useT();
  const [mail, setMail] = useState(initialIdentifier || ""), [schritt, setSchritt] = useState<"mail" | "code" | "name">("mail"), [code, setCode] = useState(""), [name, setName] = useState("");
  const [fehler, setFehler] = useState(""), [laeuft, setLaeuft] = useState(false), [warte, setWarte] = useState(0), [fokus, setFokus] = useState(false);
  const [einladung, setEinladung] = useState<{ companyName: string; inviterName?: string; role: string } | null>(null), [letzter, setLetzter] = useState<string | null>(null), [herkunft, setHerkunft] = useState(""), [geht, setGeht] = useState<Weg | null>(null);
  const feld = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search), c = q.get("code");
    if (c) rememberJoin(c); else if (q.get("rolle") === "team") rememberJoin("");
    setHerkunft(sourceQueryString(captureSourceWithCta()));
    try { setLetzter(localStorage.getItem(LETZTER)); } catch { /* ohne Speicher kein Hinweis */ }
    const zurueck = () => setGeht(null); // zurück von Google oder Apple: nichts hängen lassen
    window.addEventListener("pageshow", zurueck);
    return () => window.removeEventListener("pageshow", zurueck);
  }, []);
  useEffect(() => {
    if (!inviteToken) return;
    let da = true;
    fetch(`/api/invite/${encodeURIComponent(inviteToken)}`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (da && d?.companyName) setEinladung({ companyName: d.companyName, inviterName: d.inviterName, role: d.role }); }).catch(() => undefined);
    return () => { da = false; };
  }, [inviteToken]);
  useEffect(() => { if (warte <= 0) return; const id = window.setTimeout(() => setWarte((x) => x - 1), 1000); return () => window.clearTimeout(id); }, [warte]);
  useEffect(() => { if (schritt !== "mail") feld.current?.focus({ preventScroll: true }); }, [schritt]);

  const anfordern = async () => {
    setFehler(""); setLaeuft(true);
    const r = await senden("request", { email: mail.trim() });
    setLaeuft(false);
    if (!r?.ok) { setFehler(r?.reason === "email" ? t("auth.badEmail") : r?.status === 429 ? t("auth.tooMany") : r?.error || t("common.tryAgain")); return; }
    setCode(""); setWarte(60); setSchritt("code");
  };
  const pruefen = async (c: string, n?: string) => {
    setFehler(""); setLaeuft(true);
    const r = await senden("verify", { email: mail.trim(), code: c, name: n, inviteToken: inviteToken || undefined, source: captureSourceWithCta() });
    if (r?.ok) { merken("email"); window.location.assign("/app"); return; }
    setLaeuft(false);
    if (r?.needName) { setSchritt("name"); return; }
    if (schritt === "name") setSchritt("code");
    setCode("");
    setFehler(r?.reason === "wrong" ? t("auth.codeWrong") : r?.reason === "expired" || r?.reason === "none" ? t("auth.codeExpired") : r?.error || t("common.tryAgain"));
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
  // Rotes Feld mit kleinem Zeichen, klappt auf und schüttelt kurz (Stefan, 31.12.2026). Der Rahmen mit role="alert" steht immer da, damit Vorleseprogramme die Meldung mitbekommen.
  const hinweis = <div className={s.fehler} role="alert" data-an={fehler ? "" : undefined}>{fehler && <p key={fehler}><svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9" pathLength={1} /><path d="M12 7.6v5.2" pathLength={1} /><path d="M12 16.3v.1" /></svg><span>{fehler}</span></p>}</div>;

  const neu = mode === "register", anhang = inviteToken ? `?invite=${inviteToken}` : "";
  const weg = (p: "google" | "apple") => `/api/auth/oauth/${p}?from=${mode}${inviteToken ? `&invite=${inviteToken}` : ""}${p === "google" && MAIL.test(mail.trim()) ? `&hint=${encodeURIComponent(mail.trim())}` : ""}${herkunft ? `&${herkunft}` : ""}`;
  const rolle = einladung ? (({ worker: t("role.worker"), client: t("role.client"), admin: t("role.admin") }) as Record<string, string>)[einladung.role] || t("auth.member") : "";

  if (schritt === "mail") return (
    <form className={s.form} action="/login" method="get" onSubmit={absenden} noValidate>
      <h1>{t(!neu ? "auth.tWelcomeBack" : inviteToken ? "auth.tCreateAccount" : "auth.tCreateCompany")} <span>{t("auth.tNoPassword")} {t("auth.tCodeOnly")}</span></h1>
      {oauthNotice && <p className={s.hinweis}>{oauthNotice}</p>}
      {inviteToken && <p className={s.hinweis}>{einladung ? <><b>{einladung.companyName}</b> {einladung.inviterName ? t("auth.invitesYouBy", { role: rolle, name: einladung.inviterName }) : t("auth.invitesYou", { role: rolle })}</> : t("auth.inviteActive")}</p>}
      {(oauth.google || oauth.apple) && (
        <>
          <div className={s.wege}>
            {(["google", "apple"] as const).filter((p) => oauth[p]).map((p) => (
              <a key={p} href={weg(p)} aria-busy={geht === p || undefined} onClick={(e) => { if (geht) { e.preventDefault(); return; } setGeht(p); merken(p); }}>{ZEICHEN[p]}<span>{t(`auth.${p}`)}</span>{letzter === p && <small>{t("auth.last")}</small>}</a>
            ))}
          </div>
          <p className={s.oder}>{t("auth.orEmail")}</p>
        </>
      )}
      <label className={s.feld}><input type="email" name="id" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="send" required placeholder=" " value={mail} onChange={(e) => { setMail(e.target.value); setFehler(""); }} /><span>{t("auth.email")}</span></label>
      {hinweis}
      <button type="submit" disabled={laeuft}>{t("auth.requestCode")}</button>
      <Link prefetch={false} href={neu ? `/login${anhang}` : `/register${anhang}`}>{t(neu ? "auth.haveAccount" : "auth.newHere")}</Link>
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
