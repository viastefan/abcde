"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { captureSource, sourceQueryString } from "@/lib/source";
import Logo from "./Logo";
import InstallButton from "./InstallButton";
import { ErrorNote } from "./UiStates";

/** Offizielles Google-„G" (Mehrfarb-Logo nach Googles Button-Vorlage). */
function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.64v3.03h3.87c2.26-2.09 3.57-5.16 3.57-8.86z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3.03c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.13A11.99 11.99 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.25A7.2 7.2 0 0 1 4.89 12c0-.78.14-1.54.38-2.25V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.13z" />
      <path fill="#EA4335" d="M12 4.79c1.76 0 3.34.61 4.58 1.8l3.44-3.44A11.98 11.98 0 0 0 12 0 11.99 11.99 0 0 0 1.29 6.62l3.98 3.13C6.22 6.9 8.87 4.79 12 4.79z" />
    </svg>
  );
}

/** Apple-Logo (schwarzer Button nach Apples Vorlage). */
function AppleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 384 512" fill="currentColor" aria-hidden>
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}

export type OAuthFlags = { google: boolean; apple: boolean };

export default function AuthForm({
  mode,
  oauth,
  oauthNotice,
  inviteToken,
  initialIdentifier,
}: {
  mode: "login" | "register";
  oauth: OAuthFlags;
  oauthNotice?: string | null;
  /** Einladungslink-Token (?invite=) — wird nach der Anmeldung angewendet. */
  inviteToken?: string;
  /** Vorgefüllte Identifikationsnummer (aus dem Login-Link der Zugangs-Mail). */
  initialIdentifier?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialIdentifier || "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [dupAccount, setDupAccount] = useState(false);
  const [socialHint, setSocialHint] = useState("");
  const [busy, setBusy] = useState(false);
  // Neuer erster Screen (11.12.2026): Vollbild-Foto + Logo + eine
  // Headline + zwei Buttons — die Formulare öffnen sich dahinter.
  const [formOpen, setFormOpen] = useState(Boolean(oauthNotice || inviteToken));
  // Herkunft des Besuchs (Lead-Messung) als Query-String für die
  // Social-Login-Links — erst nach dem Mount bekannt (Browser-Werte).
  const [srcQs, setSrcQs] = useState("");
  useEffect(() => {
    setSrcQs(sourceQueryString());
  }, []);

  /** Demo-Vorschau: Beispiel-Konto öffnen (kein echtes Konto nötig).
   *  Mit Lade-Zustand und ehrlicher Fehlermeldung — ein stiller,
   *  feedbackloser Knopf wirkte sonst wie „geht nicht" (Stefan,
   *  11.12.2026), weil das erste Anlegen der Beispiel-Daten auf dem
   *  Blob-Speicher spürbar dauert. */
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoError, setDemoError] = useState("");
  async function startDemo() {
    if (demoBusy) return;
    setDemoBusy(true);
    setDemoError("");
    const res = await fetch("/api/auth/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => null);
    if (res?.ok) {
      router.push("/app");
      router.refresh();
      return;
    }
    setDemoBusy(false);
    setDemoError("Die Demo ließ sich gerade nicht öffnen — bitte in einem Moment erneut versuchen.");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        mode === "register"
          ? { name, email, password, source: captureSource() }
          : { identifier: email, password },
      ),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      // Konto existiert schon (409): klare Meldung + direkter Weg zum
      // Anmelden — es wird KEIN Doppel-Konto angelegt (Server-Regel).
      setDupAccount(mode === "register" && res.status === 409);
      setError(data.error || "Fehlgeschlagen.");
      return;
    }
    // Vorläufiger Zugang: Erst das eigene Passwort vergeben, dann weiter.
    if (data.mustSetPassword) {
      setBusy(false);
      router.push(
        inviteToken
          ? `/passwort-setzen?next=${encodeURIComponent(`/einladung/${inviteToken}`)}`
          : "/passwort-setzen",
      );
      router.refresh();
      return;
    }
    // Einladungslink: Beitritt direkt nach der Anmeldung anwenden.
    // Klappt er nicht (abgelaufen/widerrufen), zeigt die Einladungsseite
    // den Zustand ehrlich an, statt still in der App zu landen.
    if (inviteToken) {
      const joinRes = await fetch(`/api/invite/${inviteToken}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: captureSource() }),
      }).catch(() => null);
      setBusy(false);
      if (!joinRes?.ok) {
        router.push(`/einladung/${inviteToken}`);
        router.refresh();
        return;
      }
    } else {
      setBusy(false);
    }
    router.push("/app");
    router.refresh();
  }

  const inputCls =
    "w-full rounded-2xl bg-fill px-4 py-3.5 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

  const socialBtn =
    "flex w-full items-center justify-center gap-3 rounded-full py-3.5 text-base font-semibold transition";

  function socialButton(provider: "google" | "apple") {
    const enabled = oauth[provider];
    const label = provider === "google" ? "Mit Google" : "Mit Apple";
    const cls =
      provider === "google"
        ? `${socialBtn} bg-white text-ink ring-1 ring-line hover:bg-fill`
        : `${socialBtn} bg-ink text-white hover:bg-ink/70`;
    const icon = provider === "google" ? <GoogleIcon /> : <AppleIcon />;
    if (enabled) {
      return (
        <a
          key={provider}
          href={`/api/auth/oauth/${provider}?from=${mode}${inviteToken ? `&invite=${inviteToken}` : ""}${srcQs ? `&${srcQs}` : ""}`}
          className={cls}
        >
          {icon}
          {label}
        </a>
      );
    }
    return (
      <button
        key={provider}
        type="button"
        onClick={() =>
          setSocialHint(
            `${provider === "google" ? "Google" : "Apple"}-Anmeldung folgt — bitte per E-Mail ${mode === "register" ? "registrieren" : "anmelden"}.`,
          )
        }
        className={cls}
      >
        {icon}
        {label}
      </button>
    );
  }

  return (
    <main className="relative min-h-dvh w-full overflow-hidden bg-ink">
      {/* Echtes Foto als Vollbild (Pexels, Quelle: BUENDEL-9-WEBSITE.md) —
          gleichmäßig abgedunkelt, kein Text-Schatten. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/photos/reinigung-einsatz.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-ink/40" aria-hidden />
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-8 pt-10">
        <div className="flex items-center gap-2.5">
          <Logo size={30} tone="light" />
          <span className="text-[22px] font-bold tracking-tight text-white">{BRAND.name.toLowerCase()}</span>
        </div>

        <div className="flex-1" />

        {!formOpen ? (
          <div className="animate-rise">
            <h1 className="text-[36px] font-bold leading-[1.05] tracking-tight text-white">
              Zeiterfassung ohne Zettelwirtschaft.
            </h1>
            <div className="mt-9 flex flex-col gap-3">
              {mode === "login" ? (
                <>
                  <button
                    onClick={() => setFormOpen(true)}
                    className="w-full rounded-full bg-primary py-4 text-base font-semibold text-white transition hover:bg-primary/85"
                  >
                    Anmelden
                  </button>
                  <Link
                    href={inviteToken ? `/register?invite=${inviteToken}` : "/register"}
                    className="w-full rounded-full bg-white/15 py-4 text-center text-base font-semibold text-white ring-1 ring-white/50 backdrop-blur transition hover:bg-white/25"
                  >
                    Konto erstellen
                  </Link>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setFormOpen(true)}
                    className="w-full rounded-full bg-primary py-4 text-base font-semibold text-white transition hover:bg-primary/85"
                  >
                    Konto erstellen
                  </button>
                  <Link
                    href={inviteToken ? `/login?invite=${inviteToken}` : "/login"}
                    className="w-full rounded-full bg-white/15 py-4 text-center text-base font-semibold text-white ring-1 ring-white/50 backdrop-blur transition hover:bg-white/25"
                  >
                    Anmelden
                  </Link>
                </>
              )}
            </div>
            <button
              onClick={() => void startDemo()}
              disabled={demoBusy}
              className="mt-3 w-full rounded-full py-3 text-center text-[15px] font-semibold text-white/85 underline decoration-white/40 underline-offset-4 transition hover:text-white disabled:opacity-60"
            >
              {demoBusy ? "Demo wird geladen …" : "Demo ansehen"}
            </button>
            {demoError && (
              <p className="mt-2 text-center text-sm text-white/85">{demoError}</p>
            )}
            {/* Installation direkt vom ersten Screen: nativer Dialog
                (Chromium) oder Anleitung im Sheet (iOS/Android/macOS);
                in der installierten App und am Desktop ohne Dialog
                rendert der Knopf nichts. */}
            <div className="mt-3 empty:hidden">
              <InstallButton variant="login" />
            </div>
            <p className="mt-6 text-[11px] text-white/50">Foto: Tima Miroshnichenko / Pexels</p>
          </div>
        ) : (
          <>
        <div
          className="animate-rise rounded-card bg-white p-6 shadow-card ring-1 ring-line"
        >
          <h1 className="text-headline font-bold tracking-tight">
            {mode === "register" ? "Konto erstellen" : "Willkommen zurück"}
          </h1>
          <div className="mt-5 flex flex-col gap-3">
            {socialButton("google")}
            {socialButton("apple")}
          </div>
          {(socialHint || oauthNotice) && (
            <p className="mt-4 rounded-2xl bg-fill px-4 py-3 text-sm text-soft">
              {socialHint || oauthNotice}
            </p>
          )}
          {inviteToken && (
            <p className="mt-4 rounded-2xl bg-fill px-4 py-3 text-sm text-soft">
              Einladung aktiv — Beitritt automatisch.
            </p>
          )}

          <div className="my-6 flex items-center gap-4" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            <span className="text-[13px] font-medium text-faint">oder</span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={submit} className="flex flex-col gap-3">
            {mode === "register" && (
              <input
                className={inputCls}
                placeholder="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
              />
            )}
            <input
              className={inputCls}
              placeholder={mode === "register" ? "E-Mail" : "E-Mail oder Identifikationsnummer"}
              type={mode === "register" ? "email" : "text"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete={mode === "register" ? "email" : "username"}
              required
            />
            <input
              className={inputCls}
              placeholder={mode === "register" ? "Passwort (mind. 8 Zeichen)" : "Passwort"}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              required
            />
            {error && <ErrorNote>{error}</ErrorNote>}
            {dupAccount && (
              <p className="text-sm text-soft">
                Konto existiert bereits —{" "}
                <Link href="/login" className="font-semibold text-ink underline underline-offset-4">
                  direkt anmelden
                </Link>
                .
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="mt-2 rounded-full bg-ink py-3.5 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
            >
              {busy ? "Einen Moment …" : mode === "register" ? "Konto erstellen" : "Anmelden"}
            </button>
          </form>
        </div>

        <p className="animate-rise mt-6 text-center text-sm text-white/80">
          {mode === "register" ? (
            <>
              Schon ein Konto?{" "}
              <Link
                href={inviteToken ? `/login?invite=${inviteToken}` : "/login"}
                className="font-medium text-white underline underline-offset-4"
              >
                Anmelden
              </Link>
            </>
          ) : (
            <>
              Neu bei {BRAND.name}?{" "}
              <Link
                href={inviteToken ? `/register?invite=${inviteToken}` : "/register"}
                className="font-medium text-white underline underline-offset-4"
              >
                Konto erstellen
              </Link>
            </>
          )}
        </p>
        <p className="mt-4 text-center text-[11px] text-white/50">Foto: Tima Miroshnichenko / Pexels</p>
          </>
        )}
      </div>
    </main>
  );
}
