"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { captureSource, sourceQueryString } from "@/lib/source";

import InstallButton from "./InstallButton";
import { IrisMark } from "./Logo";
import { ErrorNote } from "./UiStates";
import LoginShowcase from "./LoginShowcase";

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
    }, 3500);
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NET_ERROR = "Das hat gerade nicht geklappt — bitte versuch es noch einmal.";
const ROLE_LABEL: Record<string, string> = { worker: "Mitarbeiter", client: "Kunde" };

/** Sichtbares Label über einem Feld — echtes <label>, mit dem Feld verknüpft. */
/** Fehlertext direkt unter dem Feld — immer als Text, nie nur Farbe. */
function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1.5 text-[13.5px] font-medium leading-snug text-danger">
      {children}
    </p>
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
  // Stand 12.12.2026, 20:33 Uhr (Stefan: „auch das Drag-Handle"): Der
  // Griff sitzt jetzt auf JEDEM Handy am Sheet (Web + installierte App).
  // Weit nach unten ziehen oder antippen schließt das Sheet zurück zum
  // Start-Schirm — so gibt es immer einen Weg zurück.
  const sheetGrip = true;
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialIdentifier || "");
  // Passwortlos (Stefan, 11.12.2026): Schritt 1 E-Mail, Schritt 2 Code.
  const [step, setStep] = useState<"email" | "code">("email");
  const [code, setCode] = useState("");
  const codeRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState("");
  // Anmelde-Modus mit unbekannter E-Mail: Name nachfragen (Feld erscheint).
  const [needName, setNeedName] = useState(false);
  // Grund des letzten Fehlers (vom Server benannt) — steuert, WO der
  // Text steht (unter dem E-Mail-Feld bzw. unter den Code-Feldern).
  const [errorAt, setErrorAt] = useState<"email" | "name" | "form">("form");
  // Einladung: wer lädt wohin ein — steht VOR der Code-Eingabe.
  const [invite, setInvite] = useState<{ companyName: string; inviterName?: string; role: string } | null>(null);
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

  // Desktop (ab lg): das Formular steht immer sofort da — der Ruhe-Schirm
  // mit den beiden Knöpfen gibt es nur mobil.
  useEffect(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) setFormOpen(true);
  }, []);

  const closeSheet = () => {
    setFormOpen(false);
    setStep("email");
    setCode("");
    setError("");
  };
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
    // Weit gezogen = Sheet schließt (zurück zum Start-Schirm), sonst
    // federt es wieder ganz auf.
    if (sheetY > 110) closeSheet();
    setSheetY(0);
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
    if (!inviteToken) return;
    let alive = true;
    fetch(`/api/invite/${encodeURIComponent(inviteToken)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.companyName) {
          setInvite({ companyName: d.companyName, inviterName: d.inviterName, role: d.role });
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [inviteToken]);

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
    if (!res) {
      setErrorAt("form");
      setError(NET_ERROR);
      return false;
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; reason?: string };
    if (!res.ok) {
      setErrorAt(data.reason === "email" ? "email" : "form");
      setError(data.error || NET_ERROR);
      return false;
    }
    setStep("code");
    setCode("");
    setResendIn(45);
    return true;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    if (step === "email") {
      // Eigene, verständliche Prüfung statt der Browser-Sprechblase.
      if ((mode === "register" || needName) && !name.trim()) {
        setErrorAt("name");
        setError("Bitte trag deinen Namen ein — so sieht dich dein Team.");
        setBusy(false);
        return;
      }
      if (!EMAIL_RE.test(email.trim())) {
        setErrorAt("email");
        setError("Das ist keine gültige E-Mail-Adresse — bitte prüfe die Schreibweise.");
        setBusy(false);
        return;
      }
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
        name: mode === "register" || needName ? name : undefined,
        inviteToken: inviteToken || undefined,
        source: captureSource(),
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res) {
      // Netzfehler: Eingabe bleibt stehen, einfach noch einmal tippen.
      setErrorAt("form");
      setError(NET_ERROR);
      return;
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; needName?: boolean; reason?: string };
    if (!res.ok) {
      // Neues Konto ohne Name (Anmelde-Modus): Name nachfragen statt Sackgasse.
      if (data.needName) {
        setNeedName(true);
        setErrorAt("name");
        setError("Zu dieser E-Mail-Adresse gibt es noch kein Konto — trag deinen Namen ein und fordere einen neuen Code an, dann legen wir es an.");
        setStep("email");
        setCode("");
        return;
      }
      setErrorAt("form");
      setError(data.error || NET_ERROR);
      // Abgelaufen/gesperrt/kein Code: alter Code ist wertlos — Felder
      // leeren und „Neuen Code anfordern" sofort freigeben.
      if (data.reason === "expired" || data.reason === "none") {
        setCode("");
        setResendIn(0);
      } else if (data.reason === "wrong") {
        setCode("");
        codeRefs.current[0]?.focus();
      }
      return;
    }
    router.push("/app");
    router.refresh();
  }


  // Feld mit Etikett IM Feld (Stefan, 13.12.2026): Das Etikett steht
  // als Platzhalter darin und wandert beim Antippen klein nach oben
  // links (.float-field in globals.css). Runder als vorher.
  const floatCls =
    "w-full rounded-[22px] bg-fill px-[18px] pb-2.5 pt-[26px] text-base outline-none transition-shadow focus:ring-1 focus:ring-ink/30";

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
    // Nicht eingerichtet: kein Knopf — ein Knopf, der nur „folgt" sagt,
    // wäre ein toter Knopf. Erscheint automatisch, sobald der Anbieter
    // im Projekt hinterlegt ist.
    return null;
  }
  // Apple-Anmeldung ist vorerst herausgenommen (Stefan, 12.12.2026, 20:33 Uhr).
  const anySocial = oauth.google;

  return (
    <main className="auth-stage fixed inset-0 w-full overflow-y-auto bg-ink lg:bg-white">
      {/* Hintergrund: Video-Diashow (helle Arbeits-/Team-Szenen,
          Pexels) — gleichmäßig abgedunkelt, kein Text-Schatten. */}
      <div className="absolute inset-0 lg:hidden">
        <LoginSlideshow />
      </div>
      <div className="absolute inset-0 bg-ink/40 lg:hidden" aria-hidden />
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[1.12fr_1fr]">
      <LoginShowcase />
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
        className="absolute left-6 z-20 sm:left-10 lg:hidden"
        style={{ top: "max(1.5rem, calc(env(safe-area-inset-top, 0px) + 0.625rem))" }}
      >
        <span role="img" aria-label={BRAND.name} className="flex select-none items-center gap-2">
          <span className="lg:hidden"><IrisMark size={23} light /></span>
          <span className="hidden lg:block"><IrisMark size={23} /></span>
          <span className="inline-block font-bold leading-none tracking-[-0.03em] text-white lg:text-ink" style={{ fontSize: 21 }}>
            {BRAND.name}
          </span>
        </span>
      </div>
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-24 lg:max-w-[27rem] lg:px-0">
        {/* Desktop wie festag.app: kein Logo oben, unten der kurze
            Datenschutz-Satz (Stefan, 13.12.2026). */}
        <p className="absolute inset-x-0 bottom-8 hidden text-center text-[12.5px] font-medium leading-relaxed text-faint lg:block">
          Mit der {mode === "login" ? "Anmeldung" : "Registrierung"} gilt unsere{" "}
          <Link href="/datenschutz" className="underline underline-offset-2 transition hover:text-ink">
            Datenschutzerklärung
          </Link>
          .{" "}
          <Link href="/impressum" className="underline underline-offset-2 transition hover:text-ink">
            Impressum
          </Link>
        </p>

        {!formOpen ? (
          <div className="animate-rise lg:hidden">
            <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-[-0.03em] text-white sm:text-[40px]">
              Zeiterfassung ohne Zettelwirtschaft.
            </h1>
            <div className="mt-9 flex flex-col gap-3">
              {mode === "login" ? (
                <>
                  <button
                    onClick={() => setFormOpen(true)}
                    className="w-full rounded-full bg-white/30 py-4 text-base font-bold text-white ring-1 ring-white/60 backdrop-blur-md transition hover:bg-white/40"
                  >
                    Anmelden
                  </button>
                  <Link
                    href={inviteToken ? `/register?invite=${inviteToken}` : "/register"}
                    className="w-full rounded-full bg-white/10 py-4 text-center text-base font-semibold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    Konto erstellen
                  </Link>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setFormOpen(true)}
                    className="w-full rounded-full bg-white/30 py-4 text-base font-bold text-white ring-1 ring-white/60 backdrop-blur-md transition hover:bg-white/40"
                  >
                    Konto erstellen
                  </button>
                  <Link
                    href={inviteToken ? `/login?invite=${inviteToken}` : "/login"}
                    className="w-full rounded-full bg-white/10 py-4 text-center text-base font-semibold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    Anmelden
                  </Link>
                </>
              )}
            </div>
            <button
              onClick={() => void startDemo()}
              disabled={demoBusy}
              className="mt-3 w-full rounded-full bg-white/10 py-3.5 text-center text-[15px] font-semibold text-white backdrop-blur-md transition hover:bg-white/20 disabled:opacity-60"
            >
              {demoBusy ? "Demo wird geladen …" : "Demo ansehen"}
            </button>
            <p className="mt-2 text-center text-[13.5px] font-medium text-white/85" role={demoError ? "alert" : undefined}>
              {demoError || "Die Demo zeigt Beispiel-Daten — ganz ohne Konto."}
            </p>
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
          className={`auth-card animate-rise rounded-card p-7 shadow-pop max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:max-h-[94dvh] max-sm:overflow-y-auto max-sm:rounded-b-none max-sm:rounded-t-[36px] max-sm:px-6 max-sm:pb-9 max-sm:pt-0 sm:p-8 lg:p-0 ${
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
            className="sheet-grip sm:hidden lg:!hidden"
            role="button"
            aria-label="Schließen — zurück zum Start"
            onPointerDown={onSheetDown}
            onPointerMove={onSheetMove}
            onPointerUp={onSheetUp}
            onPointerCancel={onSheetUp}
            onClick={() => {
              // Nur ein echter Tipp (kein Ziehen) schließt das Sheet.
              if (!sheetMoved.current) closeSheet();
            }}
          >
            <span className="sheet-grip-bar" aria-hidden />
          </div>
          )}
          <h1 className="text-headline font-bold tracking-[-0.03em] lg:text-[34px] lg:leading-[1.08]">
            {step === "code" ? "Code eingeben" : mode === "register" ? "Konto erstellen" : "Willkommen zurück"}
          </h1>
          {/* Beim Anmelden steht unter der Überschrift nichts mehr
              (Stefan, 13.12.2026) — das Feld sagt selbst, was gefragt ist. */}
          {(step === "code" || mode === "register") && (
            <p className="mt-1.5 text-[14px] font-medium text-soft lg:text-[15.5px]">
              {step === "code" ? "Fast geschafft — noch dein Code." : "In einer Minute startklar, ganz ohne Passwort."}
            </p>
          )}
          {oauthNotice && (
            <p className="mt-4 rounded-2xl bg-fill px-4 py-3 text-sm font-medium text-ink">{oauthNotice}</p>
          )}
          {inviteToken && (
            <p className="mt-4 rounded-2xl bg-fill px-4 py-3 text-[14.5px] leading-snug text-ink">
              {invite ? (
                <>
                  Du wurdest zu <strong className="font-bold">{invite.companyName}</strong> eingeladen — als{" "}
                  {ROLE_LABEL[invite.role] || "Mitglied"}
                  {invite.inviterName ? `, von ${invite.inviterName}` : ""}. Nach dem Code bist du direkt im Team.
                </>
              ) : (
                "Deine Einladung ist aktiv — nach dem Code bist du direkt im Team."
              )}
            </p>
          )}
          {step === "email" && anySocial && (
            <div className="mt-5 flex flex-col gap-3">
              {socialButton("google")}
              <p className="text-center text-[13px] font-medium text-soft">oder mit deiner E-Mail-Adresse</p>
            </div>
          )}

          <form onSubmit={submit} noValidate className="mt-5 flex flex-col gap-3">
            {step === "email" ? (
              <>
                {(mode === "register" || needName) && (
                  <div>
                    <div className="float-field">
                    <input
                      id="auth-name"
                      className={floatCls}
                      placeholder=" "
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      autoFocus
                      aria-invalid={Boolean(error && errorAt === "name")}
                      aria-describedby={error && errorAt === "name" ? "auth-name-error" : undefined}
                    />
                    <label htmlFor="auth-name">Dein Name</label>
                    </div>
                    {error && errorAt === "name" && <FieldError id="auth-name-error">{error}</FieldError>}
                  </div>
                )}
                <div>
                  <div className="float-field">
                  <input
                    id="auth-email"
                    className={floatCls}
                    placeholder=" "
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    autoFocus={!(mode === "register" || needName)}
                    aria-invalid={Boolean(error && errorAt === "email")}
                    aria-describedby={error && errorAt === "email" ? "auth-email-error" : "auth-email-hint"}
                  />
                  <label htmlFor="auth-email">E-Mail-Adresse</label>
                  </div>
                  {error && errorAt === "email" && <FieldError id="auth-email-error">{error}</FieldError>}
                </div>
                <p id="auth-email-hint" className="text-[13.5px] font-medium leading-snug text-soft">
                  {mode === "register" && !inviteToken
                    ? "Du legst damit deine eigene Firma an und bist ihr Admin. Kein Passwort — wir schicken dir einen 6-stelligen Code."
                    : "Kein Passwort — wir schicken dir einen 6-stelligen Code an diese Adresse."}
                </p>
              </>
            ) : (
              <>
                <p className="text-[14.5px] leading-snug text-ink" role="status">
                  Code geschickt — wir haben einen 6-stelligen Code an{" "}
                  <strong className="break-all font-bold">{email}</strong> geschickt.
                </p>
                <p className="text-[13.5px] font-medium leading-snug text-soft">
                  Schau in deinen Posteingang, notfalls in den Spam-Ordner. Der Code gilt 10 Minuten.
                </p>
                <span id="auth-code-label" className="mt-1 block text-[14px] font-semibold text-ink">
                  Dein Code
                </span>
                {/* Code-Eingabe (Stefan, 16:20 Uhr): 6 große Ziffern-
                    Felder im Liquid-Glass-Stil — Auto-Weiter beim Tippen,
                    ganzer Code per Einfügen, Rücktaste springt zurück. */}
                <div className="flex justify-between gap-2" role="group" aria-labelledby="auth-code-label">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        codeRefs.current[i] = el;
                      }}
                      className="h-14 w-full min-w-0 rounded-2xl bg-white/70 lg:bg-fill lg:shadow-none lg:ring-line text-center text-[22px] font-extrabold text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_-12px_rgba(23,20,16,0.35)] ring-1 ring-white/70 backdrop-blur-md outline-none transition placeholder:text-faint focus:bg-white/90 focus:ring-2 focus:ring-primary"
                      aria-label={`Ziffer ${i + 1} von 6`}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      onPaste={(e) => {
                        // Einfügen aus der Zwischenablage füllt alle Felder.
                        const all = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                        if (!all) return;
                        e.preventDefault();
                        setCode(all);
                        codeRefs.current[Math.min(all.length, 5)]?.focus();
                      }}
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
                {error && errorAt === "form" && <ErrorNote>{error}</ErrorNote>}
                <div className="mt-1 flex flex-col gap-1">
                  <button
                    type="button"
                    disabled={resendIn > 0 || busy}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      await requestCode();
                      setBusy(false);
                    }}
                    className="min-h-11 text-left text-[14.5px] font-semibold text-ink underline underline-offset-4 transition disabled:no-underline disabled:opacity-60"
                  >
                    Neuen Code anfordern
                  </button>
                  {resendIn > 0 && (
                    <p className="text-[13.5px] font-medium text-soft" role="status">
                      Neuer Code in {resendIn} {resendIn === 1 ? "Sekunde" : "Sekunden"} möglich.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setCode("");
                      setError("");
                    }}
                    className="min-h-11 text-left text-[14.5px] font-semibold text-ink underline underline-offset-4"
                  >
                    Andere E-Mail verwenden
                  </button>
                </div>
              </>
            )}
            {step === "email" && error && errorAt === "form" && <ErrorNote>{error}</ErrorNote>}
            <button
              type="submit"
              disabled={busy || (step === "code" && code.length !== 6)}
              className="mt-2 min-h-12 rounded-full bg-ink/90 py-3.5 text-base font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_14px_30px_-12px_rgba(23,20,16,0.5)] ring-1 ring-white/25 backdrop-blur-md transition hover:bg-ink/80 disabled:opacity-50"
            >
              {busy
                ? "Einen Moment …"
                : step === "email"
                  ? "Code anfordern"
                  : mode === "register"
                    ? "Konto erstellen"
                    : "Einloggen"}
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

        <p className="animate-rise mt-6 text-center text-sm text-white/80 max-sm:hidden lg:text-soft">
          {mode === "register" ? (
            <>
              Schon ein Konto?{" "}
              <Link
                href={inviteToken ? `/login?invite=${inviteToken}` : "/login"}
                className="font-medium text-white underline underline-offset-4 lg:text-ink"
              >
                Anmelden
              </Link>
            </>
          ) : (
            <>
              Neu bei {BRAND.name}?{" "}
              <Link
                href={inviteToken ? `/register?invite=${inviteToken}` : "/register"}
                className="font-medium text-white underline underline-offset-4 lg:text-ink"
              >
                Konto erstellen
              </Link>
            </>
          )}
        </p>
        <div className="mt-2 hidden text-center lg:block">
          <button
            type="button"
            onClick={() => void startDemo()}
            disabled={demoBusy}
            className="text-sm font-semibold text-ink underline underline-offset-4 transition hover:opacity-70 disabled:opacity-60"
          >
            {demoBusy ? "Demo wird geladen …" : "Demo ansehen — ohne Konto"}
          </button>
          <p className="mt-6 text-[13px] font-medium text-soft">
            Schau dir unsere App auf{" "}
            <a
              href="https://github.com/viastefan/abcde"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink underline underline-offset-4 transition hover:opacity-70"
            >
              GitHub
            </a>{" "}
            an.
          </p>
          {demoError && <p className="mt-2 text-[13.5px] font-medium text-danger" role="alert">{demoError}</p>}
        </div>
          </>
        )}
      </div>
      </div>
    </main>
  );
}
