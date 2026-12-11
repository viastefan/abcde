"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { captureSource, sourceQueryString } from "@/lib/source";

import InstallButton from "./InstallButton";
import { useInstall } from "@/lib/install";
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

const LOGIN_SLIDES = [
  "/media/login/slide-1.mp4",
  "/media/login/slide-2.mp4",
  "/media/login/slide-3.mp4",
  "/media/login/slide-4.mp4",
];

/**
 * Hintergrund-Diashow des Anmelde-Schirms (Stefan, 11.12.2026):
 * Helle Arbeits-/Team-Videos (Pexels, Nachweis public/media/login/
 * CREDITS.md) mit weichen Überblendungen, stumm + Loop. Poster als
 * Fallback; bei Reduced Motion steht nur das Poster. Lädt schlank:
 * immer nur ein Video-Element, die Quelle rotiert im Takt.
 */
function LoginSlideshow() {
  const [idx, setIdx] = useState(0);
  const [visible, setVisible] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    if (mq.matches) return;
    const t = window.setInterval(() => {
      if (document.hidden) return;
      setVisible(false);
      window.setTimeout(() => {
        setIdx((i) => (i + 1) % LOGIN_SLIDES.length);
        setVisible(true);
      }, 650);
    }, 7000);
    return () => window.clearInterval(t);
  }, []);

  /* PWA-/Safari-Fix (Stefan, 19:33 Uhr — in der installierten
     Web-App war das Video komplett weg, nur schwarzer Grund): Das
     muted-Attribut allein setzt die muted-EIGENSCHAFT in WebKit
     nicht zuverlässig; ohne sie blockt WebKit das Autoplay und das
     Video bleibt schwarz. Darum: Eigenschaft ausdrücklich setzen,
     play() aktiv anstoßen — und bei einem Fehler steht das Poster
     als Bild, nie ein schwarzes Loch. */
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    v.defaultMuted = true;
    const p = v.play();
    if (p) p.catch(() => undefined);
  }, [idx, reduced, failed]);

  if (reduced || failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src="/media/login/poster.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
    );
  }
  return (
    <video
      ref={videoRef}
      key={idx}
      src={LOGIN_SLIDES[idx]}
      poster="/media/login/poster.jpg"
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      aria-hidden
      onError={() => setFailed(true)}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[650ms] ${visible ? "opacity-100" : "opacity-0"}`}
    />
  );
}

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
  // Drag-Griff nur in der installierten App (Stefan, 22:55 Uhr) —
  // in der mobilen Web-Version gibt es keine Drag-Handler mehr.
  const { ready: installReady, standalone } = useInstall();
  const sheetGrip = installReady && standalone;
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialIdentifier || "");
  // Passwortlos (Stefan, 11.12.2026): Schritt 1 E-Mail, Schritt 2 Code.
  const [step, setStep] = useState<"email" | "code">("email");
  const [code, setCode] = useState("");
  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState("");
  const [dupAccount, setDupAccount] = useState(false);
  const [socialHint, setSocialHint] = useState("");
  const [busy, setBusy] = useState(false);
  // Neuer erster Screen (11.12.2026): Vollbild-Foto + Logo + eine
  // Headline + zwei Buttons — die Formulare öffnen sich dahinter.
  const [formOpen, setFormOpen] = useState(Boolean(oauthNotice || inviteToken));
  // Mobil-Sheet (Stefan, 11.12.2026, 19:14 Uhr): Die Formular-Karte
  // ist auf dem Handy ein Sheet mit Drag-Griff über der Video-Bühne.
  // sheetY = aktueller Zieh-Versatz (nur mobil wirksam; der Griff ist
  // ab sm ausgeblendet, Desktop bleibt die zentrierte Glas-Karte).
  const [sheetY, setSheetY] = useState(0);
  const [sheetDrag, setSheetDrag] = useState(false);
  const sheetStart = useRef<{ y: number; base: number } | null>(null);
  const sheetMoved = useRef(false);

  const onSheetDown = (e: React.PointerEvent) => {
    sheetStart.current = { y: e.clientY, base: sheetY };
    sheetMoved.current = false;
    setSheetDrag(true);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onSheetMove = (e: React.PointerEvent) => {
    if (!sheetStart.current) return;
    const dy = e.clientY - sheetStart.current.y;
    if (Math.abs(dy) > 6) sheetMoved.current = true;
    setSheetY(Math.max(0, Math.min(190, sheetStart.current.base + dy)));
  };
  const onSheetUp = () => {
    sheetStart.current = null;
    setSheetDrag(false);
    // Einrasten: weit gezogen = Ruhe-Position (Sheet sitzt tiefer,
    // mehr Video sichtbar), sonst ganz offen.
    setSheetY((y) => (y > 110 ? 120 : 0));
  };
  // Herkunft des Besuchs (Lead-Messung) als Query-String für die
  // Social-Login-Links — erst nach dem Mount bekannt (Browser-Werte).
  const [srcQs, setSrcQs] = useState("");
  useEffect(() => {
    setSrcQs(sourceQueryString());
  }, []);

  // Login = eigenständiger Bildschirm (Stefan, 11.12.2026, 19:22 Uhr):
  // KEIN Weiter-Scrollen in Website-Sektionen (bei ihm tauchten unten
  // die Preise auf — Altbestand/Seitenreste unter der Bühne). Solange
  // der Anmelde-Schirm montiert ist, ist das Seiten-Scrollen gesperrt;
  // das Formular-Sheet scrollt bei Bedarf intern. Beim Verlassen wird
  // der alte Zustand exakt wiederhergestellt.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    const prevOverscroll = html.style.overscrollBehavior;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
      html.style.overscrollBehavior = prevOverscroll;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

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

  async function requestCode() {
    const res = await fetch("/api/auth/code/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string };
    if (!res?.ok) {
      setError(data.error || "Code konnte nicht geschickt werden.");
      return false;
    }
    setStep("code");
    setResendIn(45);
    return true;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setDupAccount(false);
    if (step === "email") {
      await requestCode();
      setBusy(false);
      return;
    }
    const res = await fetch("/api/auth/code/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        code,
        name: mode === "register" ? name : undefined,
        inviteToken: inviteToken || undefined,
        source: captureSource(),
      }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string; needName?: boolean };
    setBusy(false);
    if (!res?.ok) {
      // Neues Konto ohne Name (Anmelde-Modus): Name nachfragen statt Fehler.
      if (data.needName) {
        setError("Für diese E-Mail gibt es noch kein Konto — trag deinen Namen ein und fordere einen neuen Code an.");
        setStep("email");
        return;
      }
      setError(data.error || "Anmeldung fehlgeschlagen.");
      return;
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
    <main className="auth-stage relative h-dvh w-full overflow-hidden bg-ink">
      {/* Hintergrund: Video-Diashow (helle Arbeits-/Team-Szenen,
          Pexels) — gleichmäßig abgedunkelt, kein Text-Schatten. */}
      <LoginSlideshow />
      <div className="absolute inset-0 bg-ink/40" aria-hidden />
      {/* Wortmarke links oben am Bildschirmrand — EXAKT die Fassung
          von vor dem Login-Fix (Stefan, 11.12.2026, 19:22 Uhr):
          nur der Schriftzug „Schifta" in Weiß, kein Zeichen davor. */}
      {/* Safe-Area (Stefan, 19:33 Uhr): In der installierten Web-App
          (viewport-fit: cover, transluzente Statusleiste) lag die
          Wortmarke ÜBER der Uhrzeit in der Statusleiste. Das Video
          läuft weiter bis an die Oberkante (Glas-Regel), aber KEINE
          Inhalte unter der Uhr: Der Abstand oben ist mindestens die
          Safe-Area-Höhe + 10 px. */}
      <div
        className="absolute left-6 z-20 sm:left-10"
        style={{ top: "max(1.5rem, calc(env(safe-area-inset-top, 0px) + 0.625rem))" }}
      >
        <span
          role="img"
          aria-label={BRAND.name}
          className="inline-block select-none font-bold leading-none tracking-tight text-white"
          style={{ fontSize: 21 }}
        >
          {BRAND.name}
        </span>
      </div>
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-24">

        {!formOpen ? (
          <div className="animate-rise">
            <h1 className="font-display text-[34px] font-bold leading-[1.08] tracking-tight text-white sm:text-[40px]">
              Zeiterfassung ohne Zettelwirtschaft.
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-white/75">
              Alles für deine Schicht — an einem Ort.
            </p>
            <div className="mt-9 flex flex-col gap-3">
              {mode === "login" ? (
                <>
                  <button
                    onClick={() => setFormOpen(true)}
                    className="btn-gradient w-full rounded-full bg-primary py-4 text-base font-semibold text-white transition hover:opacity-90"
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
                    className="btn-gradient w-full rounded-full bg-primary py-4 text-base font-semibold text-white transition hover:opacity-90"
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
              className="mt-3 w-full rounded-full bg-white/10 py-3.5 text-center text-[15px] font-semibold text-white ring-1 ring-white/25 backdrop-blur-md transition hover:bg-white/20 disabled:opacity-60"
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
          </div>
        ) : (
          <>
        <div
          className={`auth-card animate-rise rounded-card p-7 shadow-pop max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:max-h-[94dvh] max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:rounded-t-[28px] max-sm:px-6 max-sm:pb-9 max-sm:pt-3 sm:p-8 ${
            sheetDrag ? "" : "transition-transform duration-300 ease-out"
          }`}
          style={{ transform: sheetY ? `translateY(${sheetY}px)` : undefined }}
        >
          {/* Drag-Griff — NUR in der installierten App (Stefan,
              22:55 Uhr): In der mobilen Web-Version gibt es keine
              Drag-Handler mehr. Ziehen bewegt das Sheet, Tippen
              wechselt zwischen offen und Ruhe-Position. */}
          {sheetGrip && (
          <div
            className="mb-4 flex cursor-grab touch-none justify-center pb-1 pt-1 active:cursor-grabbing sm:hidden"
            role="button"
            aria-label="Formular-Blatt ziehen"
            onPointerDown={onSheetDown}
            onPointerMove={onSheetMove}
            onPointerUp={onSheetUp}
            onPointerCancel={onSheetUp}
            onClick={() => {
              // Nur ein echter Tipp (kein Ziehen) wechselt die Position.
              if (!sheetMoved.current) setSheetY((y) => (y > 0 ? 0 : 120));
            }}
          >
            <span className="h-[5px] w-11 rounded-full bg-ink/25" aria-hidden />
          </div>
          )}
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
            {step === "email" ? (
              <>
                {(mode === "register" || dupAccount) && (
                  <input
                    className={inputCls}
                    placeholder="Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    required={mode === "register"}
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
                <p className="text-[13.5px] leading-snug text-soft">
                  Kein Passwort: Wir schicken dir einen Code per E-Mail — eingeben, fertig.
                </p>
              </>
            ) : (
              <>
                <p className="text-[14.5px] leading-snug text-soft">
                  Code an <strong className="font-semibold text-ink">{email}</strong> geschickt —
                  10 Minuten gültig.
                </p>
                {/* Code-Eingabe (Stefan, 16:20 Uhr): 6 große Ziffern-
                    Felder im Liquid-Glass-Stil — Auto-Weiter beim Tippen,
                    ganzer Code per Einfügen, Rücktaste springt zurück. */}
                <div className="flex justify-between gap-2" role="group" aria-label="Anmelde-Code, 6 Ziffern">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        codeRefs.current[i] = el;
                      }}
                      className="h-14 w-full min-w-0 rounded-2xl bg-white/70 text-center text-[22px] font-extrabold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_-12px_rgba(23,20,16,0.35)] ring-1 ring-white/70 backdrop-blur-md outline-none transition placeholder:text-faint focus:bg-white/90 focus:ring-2 focus:ring-primary"
                      placeholder="·"
                      inputMode="numeric"
                      autoComplete={i === 0 ? "one-time-code" : "off"}
                      value={code[i] || ""}
                      autoFocus={i === 0}
                      onChange={(e) => {
                        const v = e.target.value.replace(/\D/g, "");
                        if (v.length > 1) {
                          // Einfügen: ganzer Code verteilt sich auf die Felder.
                          const all = v.slice(0, 6);
                          setCode(all);
                          codeRefs.current[Math.min(all.length, 5)]?.focus();
                          return;
                        }
                        const arr = code.split("");
                        arr[i] = v; // "" löscht nur diese Stelle
                        setCode(arr.join("").slice(0, 6));
                        if (v && i < 5) codeRefs.current[i + 1]?.focus();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Backspace" && !code[i] && i > 0) {
                          codeRefs.current[i - 1]?.focus();
                        }
                      }}
                      onFocus={(e) => e.target.select()}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  disabled={resendIn > 0 || busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    await requestCode();
                    setBusy(false);
                  }}
                  className="text-left text-[13.5px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
                >
                  {resendIn > 0 ? `Neuen Code senden (in ${resendIn} s)` : "Neuen Code senden"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setCode("");
                    setError("");
                  }}
                  className="text-left text-[13.5px] font-medium text-faint transition hover:text-ink"
                >
                  E-Mail ändern
                </button>
              </>
            )}
            {error && <ErrorNote>{error}</ErrorNote>}
            <button
              type="submit"
              disabled={busy || (step === "code" && code.length !== 6)}
              className="mt-2 rounded-full bg-ink/90 py-3.5 text-base font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_14px_30px_-12px_rgba(23,20,16,0.5)] ring-1 ring-white/25 backdrop-blur-md transition hover:bg-ink/80 disabled:opacity-50"
            >
              {busy
                ? "Einen Moment …"
                : step === "email"
                  ? "Code senden"
                  : mode === "register"
                    ? "Konto erstellen"
                    : "Anmelden"}
            </button>
          </form>
          {/* Modus-Wechsel INSIDE des Sheets (nur mobil — am Desktop
              steht die Zeile wie bisher unter der Karte). */}
          <p className="mt-5 text-center text-sm text-soft sm:hidden">
            {mode === "register" ? (
              <>
                Schon ein Konto?{" "}
                <Link
                  href={inviteToken ? `/login?invite=${inviteToken}` : "/login"}
                  className="font-semibold text-ink underline underline-offset-4"
                >
                  Anmelden
                </Link>
              </>
            ) : (
              <>
                Neu bei {BRAND.name}?{" "}
                <Link
                  href={inviteToken ? `/register?invite=${inviteToken}` : "/register"}
                  className="font-semibold text-ink underline underline-offset-4"
                >
                  Konto erstellen
                </Link>
              </>
            )}
          </p>
        </div>

        <p className="animate-rise mt-6 text-center text-sm text-white/80 max-sm:hidden">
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
          </>
        )}
      </div>
    </main>
  );
}
