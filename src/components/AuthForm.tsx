"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { captureSource, sourceQueryString } from "@/lib/source";
import Logo from "./Logo";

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
}: {
  mode: "login" | "register";
  oauth: OAuthFlags;
  oauthNotice?: string | null;
  /** Einladungslink-Token (?invite=) — wird nach der Anmeldung angewendet. */
  inviteToken?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState<"mitarbeiter" | "admin">("mitarbeiter");
  const [error, setError] = useState("");
  const [socialHint, setSocialHint] = useState("");
  const [busy, setBusy] = useState(false);
  // Herkunft des Besuchs (Lead-Messung) als Query-String für die
  // Social-Login-Links — erst nach dem Mount bekannt (Browser-Werte).
  const [srcQs, setSrcQs] = useState("");
  useEffect(() => {
    setSrcQs(sourceQueryString());
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        mode === "register"
          ? { name, email, password, accountType, source: captureSource() }
          : { email, password },
      ),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      setError(data.error || "Etwas ist schiefgegangen.");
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
    const label = provider === "google" ? "Mit Google fortfahren" : "Mit Apple fortfahren";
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
            `${provider === "google" ? "Google" : "Apple"}-Anmeldung wird gerade eingerichtet — bitte noch per E-Mail ${mode === "register" ? "registrieren" : "anmelden"}.`,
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
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-16">
      <div className="flex flex-1 flex-col justify-center py-12">
        <div className="animate-rise flex flex-col items-center text-center">
          <Logo size={88} />
          <p className="mt-4 text-[30px] font-bold tracking-tight">{BRAND.name}</p>
          <h1 className="mt-8 text-headline font-bold tracking-tight">
            {mode === "register" ? "Konto erstellen" : "Willkommen zurück"}
          </h1>
        </div>

        <div
          className="animate-rise mt-8 rounded-card p-6 shadow-card ring-1 ring-line"
          style={{ animationDelay: "90ms" }}
        >
          <div className="flex flex-col gap-3">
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
              Du wurdest eingeladen — nach der {mode === "register" ? "Registrierung" : "Anmeldung"} trittst du
              automatisch der Firma bei.
            </p>
          )}

          <div className="my-6 flex items-center gap-4" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            <span className="text-[13px] font-medium text-faint">oder per E-Mail</span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={submit} className="flex flex-col gap-3">
            {mode === "register" && (
              <input
                className={inputCls}
                placeholder="Dein Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
              />
            )}
            <input
              className={inputCls}
              placeholder="E-Mail"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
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
            {mode === "register" && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAccountType("mitarbeiter")}
                  className={`rounded-2xl px-4 py-3 text-left ring-1 transition ${
                    accountType === "mitarbeiter" ? "bg-ink text-white ring-ink" : "bg-fill ring-transparent hover:bg-line"
                  }`}
                >
                  <span className="block text-sm font-semibold">Für mich / Mitarbeiter</span>
                  <span className={`mt-0.5 block text-[12px] ${accountType === "mitarbeiter" ? "text-white/70" : "text-soft"}`}>
                    Stempeln, Kalender, eigene Zeiten
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType("admin")}
                  className={`rounded-2xl px-4 py-3 text-left ring-1 transition ${
                    accountType === "admin" ? "bg-ink text-white ring-ink" : "bg-fill ring-transparent hover:bg-line"
                  }`}
                >
                  <span className="block text-sm font-semibold">Admin / Team</span>
                  <span className={`mt-0.5 block text-[12px] ${accountType === "admin" ? "text-white/70" : "text-soft"}`}>
                    Pläne + Verträge fürs Team einstellen
                  </span>
                </button>
              </div>
            )}
            {error && <p className="text-sm text-danger">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="mt-2 rounded-full bg-ink py-3.5 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
            >
              {busy ? "Einen Moment …" : mode === "register" ? "Konto erstellen" : "Anmelden"}
            </button>
          </form>
        </div>

        <p className="animate-rise mt-8 text-center text-sm text-soft" style={{ animationDelay: "180ms" }}>
          {mode === "register" ? (
            <>
              Schon ein Konto?{" "}
              <Link
                href={inviteToken ? `/login?invite=${inviteToken}` : "/login"}
                className="font-medium text-ink underline underline-offset-4"
              >
                Anmelden
              </Link>
            </>
          ) : (
            <>
              Neu bei {BRAND.name}?{" "}
              <Link
                href={inviteToken ? `/register?invite=${inviteToken}` : "/register"}
                className="font-medium text-ink underline underline-offset-4"
              >
                Konto erstellen
              </Link>
            </>
          )}
        </p>
      </div>
    </main>
  );
}
