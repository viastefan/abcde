"use client";

import { rememberJoin } from "@/lib/joinCode";

import { useT } from "@/lib/i18n/client";
import { useEffect, useRef, useState } from "react";
import { detectStandalone } from "@/lib/install";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { captureSourceWithCta, sourceQueryString } from "@/lib/source";

import InstallButton from "./InstallButton";
import BrandLogo from "./BrandLogo";
import Logo, { LogoLoader } from "./Logo";
import LoginMotion from "./LoginMotion";

export type OAuthFlags = { google: boolean; apple: boolean };

/**
 * ANMELDUNG — alle Auth-Container neu (13.12.2026, Prompt „Login-Container"
 * und „Desktop-Login Motion").
 *
 *  Handy: Video edge-to-edge (läuft automatisch, stumm, inline, Schleife —
 *  NIE ein Play-Knopf: das Video wird erst sichtbar, wenn es wirklich
 *  läuft; sonst steht das Poster als reines Bild). Oben Iris + Wortmarke.
 *  Das Formular ist ein echtes Sheet: unten verankert, Griff oben, rundes
 *  X, Ziehen nur am Kopf, die Haupttaste bleibt bei offener Tastatur
 *  sichtbar (visualViewport → --au-kb).
 *
 *  Desktop: ruhige einfarbige Fläche, links die Motion-Bühne im runden
 *  Container, rechts die Karte. Kein Verlauf, kein Werbesatz, kein Griff.
 *
 *  Felder: E-Mail mit email-Semantik und ohne Passwortfeld (iOS bietet
 *  keinen Passwort-Manager an); Code als EIN Feld mit
 *  autocomplete="one-time-code" unter sechs Kästchen — Einfügen und der
 *  Code-Vorschlag aus Mail/SMS füllen alles auf einmal.
 */

/** Apple-Logo (offizielle Form). */
function AppleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 384 512" fill="currentColor" aria-hidden>
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}

// EIN ruhiger Loop aus den Szenen der App (14.12.2026) statt Stock-Filmen.
const LOGIN_PHOTOS = ["/photos/portrait-kraft-1.jpg", "/photos/einsatz-anfahrt-1.jpg", "/photos/buero-kunde-1.jpg", "/photos/team-einsatz-2.jpg"];
const LAST_KEY = "schifta:last-login";

/**
 * Hintergrund-Video (Handy). Harte Regel: niemals ein Play-Knopf. Das
 * Video bleibt unsichtbar, bis das Ereignis „playing" kommt; bei jeder
 * Sperre (Energiesparmodus, Autoplay-Regel, Fehler) bleibt das Poster als
 * <img> stehen — ein Bild kann keinen Knopf zeigen.
 */
function LoginVideo() {
  // Echte Menschen im Hintergrund (Stefan, 15.12.2026): ruhige Foto-Folge
  // statt Video, sanftes Überblenden mit langsamem Zoom.
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setIdx((i) => (i + 1) % LOGIN_PHOTOS.length), 5200);
    return () => window.clearInterval(t);
  }, []);
  // Statusleiste = Seitenfarbe (hell).
  useEffect(() => {
    const tick = () => {
      const root = document.querySelector<HTMLElement>(".au-root");
      const ground = root ? getComputedStyle(root).getPropertyValue("--au-ground").trim() : "";
      if (!ground) return;
      document.documentElement.dataset.authColor = ground;
      window.dispatchEvent(new Event("schifta:sheet"));
    };
    tick();
    return () => {
      delete document.documentElement.dataset.authColor;
    };
  }, []);
  return (
    <>
      {LOGIN_PHOTOS.map((src, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt="" className={`au-media au-photo ${i === idx ? "is-on" : ""}`} loading={i === 0 ? "eager" : "lazy"} />
      ))}
    </>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="au-error">
      {children}
    </p>
  );
}

function Spinner() {
  return <span className="au-spin" aria-hidden />;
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
  /** Vorgefüllte Adresse (aus dem Login-Link der Zugangs-Mail). */
  initialIdentifier?: string;
}) {
  // Mit Code beitreten (13.12.2026): ?code=… bzw. ?rolle=team merken,
  // damit nach dem Anmelden direkt die Code-Eingabe kommt.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const c = q.get("code");
    if (c) rememberJoin(c);
    else if (q.get("rolle") === "team") rememberJoin("");
  }, []);
  const { t } = useT();
  const NET_ERROR = t("common.tryAgain");
  const ROLE_LABEL: Record<string, string> = { worker: t("role.worker"), client: t("role.client"), admin: t("role.admin") };
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialIdentifier || "");
  const [step, setStep] = useState<"email" | "code">("email");
  const [code, setCode] = useState("");
  const codeRef = useRef<HTMLInputElement>(null);
  const [codeFocus, setCodeFocus] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState("");
  const [needName, setNeedName] = useState(false);
  const [errorAt, setErrorAt] = useState<"email" | "name" | "code" | "form">("form");
  const [invite, setInvite] = useState<{ companyName: string; inviterName?: string; role: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<"google" | "apple" | null>(null);
  const [lastMethod, setLastMethod] = useState<"google" | "apple" | "email" | null>(null);
  // Handy: Sheet zu = Start-Schirm (Marke + Tasten). Desktop: Karte immer da.
  const [formOpen, setFormOpen] = useState(Boolean(oauthNotice || inviteToken || initialIdentifier));
  // Handy im Browser (nicht als App installiert): schlichte Login-Seite wie bei anderen Web-Diensten,
  // ohne App-Startschirm und Sheet (Stefan, 18.12.2026). Die installierte App behält den App-Ablauf.
  const [webLogin, setWebLogin] = useState(false);
  useEffect(() => {
    const ist = window.innerWidth < 1024 && !detectStandalone();
    setWebLogin(ist);
    if (ist) setFormOpen(true);
  }, []);
  // Doku-Pop-up oben rechts (nur Desktop).
  const [docsOpen, setDocsOpen] = useState(false);
  useEffect(() => {
    if (!docsOpen) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as HTMLElement | null)?.closest(".au-docs")) setDocsOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [docsOpen]);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ y: number; t: number } | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const [srcQs, setSrcQs] = useState("");

  const register = mode === "register" || needName;

  useEffect(() => {
    setSrcQs(sourceQueryString(captureSourceWithCta()));
    try {
      const last = localStorage.getItem(LAST_KEY);
      if (last === "google" || last === "apple" || last === "email") setLastMethod(last);
    } catch {
      /* ohne Speicher kein Hinweis */
    }
    // Zurück aus Google (bfcache): Ladezustand nicht hängen lassen.
    const onShow = () => setOauthBusy(null);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  // Anmelde-Schirm ist ein eigener Bildschirm: kein Seiten-Scrollen dahinter.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prev = [html.style.overflow, body.style.overflow, html.style.overscrollBehavior] as const;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    return () => {
      html.style.overflow = prev[0];
      body.style.overflow = prev[1];
      html.style.overscrollBehavior = prev[2];
    };
  }, []);

  // Tastatur (iOS/Android): Höhe der Tastatur messen, das Sheet sitzt
  // darüber, die Haupttaste bleibt sichtbar.
  useEffect(() => {
    const vv = window.visualViewport;
    const el = rootRef.current;
    if (!vv || !el) return;
    // iOS schiebt beim Öffnen der Zahlentastatur den sichtbaren Ausschnitt
    // nach oben (offsetTop > 0). Darum hängen Sheet UND Statusleisten-
    // Streifen am SICHTBAREN Ausschnitt: das Sheet endet über der Tastatur,
    // ist höchstens so hoch wie der Ausschnitt minus Statusleiste, und der
    // Streifen deckt immer die Uhr/Dynamic Island ab — der Titel rutscht
    // nie darunter.
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      el.style.setProperty("--au-kb", `${Math.round(kb)}px`);
      el.style.setProperty("--au-vvh", `${Math.round(vv.height)}px`);
      el.style.setProperty("--au-vvtop", `${Math.round(Math.max(0, vv.offsetTop))}px`);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  // Das Formular scrollt nie (Stefan, 14.12.2026): passt der Inhalt nicht
  // über die Tastatur, schrumpft alles gleichmäßig (--au-s), statt zu scrollen.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const fit = () => {
      el.style.setProperty("--au-s", "1");
      const head = el.querySelector<HTMLElement>(".au-head");
      const body = el.querySelector<HTMLElement>(".au-body");
      const foot = el.querySelector<HTMLElement>(".au-foot");
      const glass = el.querySelector<HTMLElement>(".au-statusglass");
      if (!head || !body || !foot) return;
      const vv = window.visualViewport;
      const vh = vv ? vv.height : window.innerHeight;
      const avail = vh - (glass?.offsetHeight || 0) - 8;
      const natural = head.offsetHeight + body.scrollHeight + foot.offsetHeight;
      const k = Math.max(0.6, Math.min(1, avail / natural));
      el.style.setProperty("--au-s", k.toFixed(3));
    };
    let raf = 0;
    const run = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fit);
    };
    run();
    const t = window.setTimeout(run, 380);
    const vv = window.visualViewport;
    vv?.addEventListener("resize", run);
    window.addEventListener("resize", run);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      vv?.removeEventListener("resize", run);
      window.removeEventListener("resize", run);
    };
  }, [formOpen, step, mode, error, oauth.google, oauth.apple, invite]);

  useEffect(() => {
    if (!inviteToken) return;
    let alive = true;
    fetch(`/api/invite/${encodeURIComponent(inviteToken)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.companyName) setInvite({ companyName: d.companyName, inviterName: d.inviterName, role: d.role });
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

  // Nach der Code-Anforderung wandert der Fokus direkt ins Code-Feld.
  useEffect(() => {
    // preventScroll: der Browser soll die Seite dafür nicht hochschieben.
    if (step === "code") window.setTimeout(() => codeRef.current?.focus({ preventScroll: true }), 80);
  }, [step]);

  // Escape schließt das Sheet (Handy-Layout).
  useEffect(() => {
    if (!formOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && window.matchMedia("(max-width: 1023px)").matches) closeSheet();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formOpen]);

  function closeSheet() {
    setFormOpen(false);
    setStep("email");
    setCode("");
    setError("");
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  /* Ziehen NUR am Kopf des Sheets (Griff + Überschrift) — nie an Feldern. */
  const onDragStart = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button,a")) return;
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    drag.current = { y: e.clientY, t: performance.now() };
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onDragMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    // nach oben nur mit Widerstand (Gummiband), nach unten frei
    setDragY(dy < 0 ? -Math.sqrt(-dy) * 2 : dy);
  };
  const onDragEnd = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    const v = dy / Math.max(1, performance.now() - drag.current.t);
    drag.current = null;
    setDragging(false);
    setDragY(0);
    if (dy > 140 || (dy > 40 && v > 0.6)) closeSheet();
  };

  /* Start-Schirm: die Wege unten sind schon der Fuß des Sheets.
     Hochziehen öffnet das Formular, ein Tipp auf eine Taste bleibt ein Tipp. */
  const lift = useRef<{ y: number; t: number; moved: boolean } | null>(null);
  const [liftY, setLiftY] = useState(0);
  const liftMovedRef = useRef(false);
  const onLiftStart = (e: React.PointerEvent) => {
    if (formOpen || window.matchMedia("(min-width: 1024px)").matches) return;
    lift.current = { y: e.clientY, t: performance.now(), moved: false };
  };
  const onLiftMove = (e: React.PointerEvent) => {
    const l = lift.current;
    if (!l) return;
    const dy = e.clientY - l.y;
    if (!l.moved && Math.abs(dy) > 8) {
      l.moved = true;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }
    if (l.moved) setLiftY(dy < 0 ? Math.max(dy, -160) : Math.sqrt(dy) * 2);
  };
  const onLiftEnd = (e: React.PointerEvent) => {
    const l = lift.current;
    lift.current = null;
    setLiftY(0);
    if (!l || !l.moved) return;
    liftMovedRef.current = true;
    setTimeout(() => (liftMovedRef.current = false), 350);
    const dy = e.clientY - l.y;
    const v = dy / Math.max(1, performance.now() - l.t);
    if (dy < -60 || (dy < -20 && v < -0.5)) setFormOpen(true);
  };
  const onLiftClickCapture = (e: React.MouseEvent) => {
    // nach einem Zug kein versehentlicher Tipp auf die Taste darunter
    if (liftMovedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      liftMovedRef.current = false;
    }
  };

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
    setDemoError(t("auth.demoFailed"));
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
      setError(
        res.status === 429
          ? t("auth.tooMany")
          : data.error || NET_ERROR,
      );
      return false;
    }
    setStep("code");
    setCode("");
    setResendIn(45);
    return true;
  }

  async function verify(currentCode: string) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/code/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        code: currentCode,
        name: register ? name : undefined,
        inviteToken: inviteToken || undefined,
        source: captureSourceWithCta(),
      }),
    }).catch(() => null);
    if (!res) {
      setBusy(false);
      setErrorAt("code");
      setError(NET_ERROR);
      return;
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; needName?: boolean; reason?: string };
    if (!res.ok) {
      setBusy(false);
      if (data.needName) {
        setNeedName(true);
        setErrorAt("name");
        setError(t("auth.noAccount"));
        setStep("email");
        setCode("");
        return;
      }
      setErrorAt("code");
      if (data.reason === "expired" || data.reason === "none") {
        setError(t("auth.codeExpired"));
        setCode("");
        setResendIn(0);
      } else if (data.reason === "wrong") {
        setError(t("auth.codeWrong"));
        setCode("");
        codeRef.current?.focus({ preventScroll: true });
      } else {
        setError(data.error || NET_ERROR);
      }
      return;
    }
    try {
      localStorage.setItem(LAST_KEY, "email");
    } catch {
      /* egal */
    }
    router.push("/app");
    router.refresh();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (step === "code") {
      if (code.length === 6) await verify(code);
      return;
    }
    setError("");
    if (register && !name.trim()) {
      setErrorAt("name");
      setError(t("auth.needName"));
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setErrorAt("email");
      setError(t("auth.badEmail"));
      return;
    }
    setBusy(true);
    await requestCode();
    setBusy(false);
  }

  const switchHref =
    mode === "register"
      ? inviteToken ? `/login?invite=${inviteToken}` : "/login"
      : inviteToken ? `/register?invite=${inviteToken}` : "/register";
  const switchLabel = mode === "register" ? t("auth.haveAccount") : t("auth.newHere");

  const oauthHref = (provider: "google" | "apple") =>
    `/api/auth/oauth/${provider}?from=${mode}${inviteToken ? `&invite=${inviteToken}` : ""}${
      provider === "google" && EMAIL_RE.test(email.trim()) ? `&hint=${encodeURIComponent(email.trim())}` : ""
    }${srcQs ? `&${srcQs}` : ""}`;

  const onOauth = (provider: "google" | "apple") => (e: React.MouseEvent) => {
    if (oauthBusy) {
      e.preventDefault();
      return;
    }
    setOauthBusy(provider);
    try {
      localStorage.setItem(LAST_KEY, provider);
    } catch {
      /* egal */
    }
  };

  const title = step === "code" ? t("auth.enterCode") : register ? t("auth.createAccount") : t("auth.welcomeBack");
  // Kopf dreiteilig (Stefan, 13.12.2026): eine Schrift, eine Größe, der
  // mittlere Teil leiser getönt wie bei Apple. Ersetzt die kleine Zeile
  // darunter — keine kleinen Texte im Kopf.
  const titleParts: [string, string, string] =
    step === "code"
      ? [t("auth.tEnterCode"), t("auth.tJustSent"), email]
      : register && !inviteToken
        ? [t("auth.tCreateCompany"), t("auth.tNoPassword"), t("auth.tCodeOnly")]
        : register
          ? [t("auth.tCreateAccount"), t("auth.tNoPassword"), t("auth.tCodeOnly")]
          : [t("auth.tWelcomeBack"), t("auth.tNoPassword"), t("auth.tCodeOnly")];
  const hasOauth = oauth.google || oauth.apple;
  // Die Weiche „zuerst zur App“ steht vor dem Login (MobileGate, Server), hier nicht noch einmal.

  return (
    <main ref={rootRef} data-keep-dark className={`auth-stage au-root ${formOpen ? "is-open" : ""}${webLogin ? " au-web" : ""}`}>
      {/* Handy: Video edge-to-edge hinter der Statusleiste (Glas). */}
      <div className="au-bg" aria-hidden>
        <div className="au-iris"><LogoLoader size={150} once /></div>
      </div>
      <div className="au-statusglass" aria-hidden />

      {/* Marken-Moment oben (Handy) — unter der Uhr, nie darüber. */}
      <div className="au-brand">
        <span className="inline-flex items-center gap-[8px]"><Logo size={24} /></span>
      </div>

      {/* Desktop (Stefan, 13.12.2026, 19:02 Uhr): Wortmarke oben links
          auf der Seite (nicht mehr in der Karte), oben rechts die Doku
          mit kleinem Pop-up, ganz unten mittig die Datenschutz-Zeile. */}
      <div className="au-desk-top">
        <Link prefetch={false}
          href="/"
          className="au-desk-logo"
          aria-label={t("auth.back")}
          onClick={(e) => {
            // Als eigenes Fenster geoeffnet (Kostenlos starten): Zurueck schliesst es.
            if (typeof window !== "undefined" && window.opener) { e.preventDefault(); window.close(); }
          }}
        >
          <span className="au-desk-back" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
          </span>
          <span className="inline-flex items-center gap-[9px]"><Logo size={26} /></span>
        </Link>
        <div className="au-docs">
          <button
            type="button"
            className="au-docs-btn"
            aria-label={t("auth.docs")}
            aria-expanded={docsOpen}
            aria-controls="au-docs-pop"
            onClick={() => setDocsOpen((v) => !v)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9.200 9a2.900 2.900 0 1 1 4.300 2.600c-.9.500-1.500 1.100-1.500 2.100M12 17.300v.1" /></svg>
          </button>
          {docsOpen && (
            <div id="au-docs-pop" className="au-docs-pop" role="dialog" aria-label={t("auth.docs")}>
              <p className="au-docs-h">{t("auth.docs")}</p>
              <p className="au-docs-p">{t("auth.docsHint")}</p>
              <Link prefetch={false} href="/docs" className="au-docs-go">
                {t("auth.docsOpen")}
              </Link>
            </div>
          )}
        </div>
      </div>

      <div className="au-grid">
        {/* Desktop: Motion-Bühne im runden Container */}
        <div className="au-stage-wrap">
          {/* Foto statt leerer Fläche (Stefan, 26.12.2026: „Anmeldung echt viel moderner"), davor laufen die App-Szenen. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="au-foto-rahmen"><img className="au-foto" src="/photos/film/team.webp" alt="" /></span>
          <LoginMotion />
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="au-handyfoto" src="/photos/team-buero-neu.webp" alt="" />
        <div className="au-side">
          {/* Handy: Start-Schirm — Marke oben, unten die Wege */}
          <div
            className={`au-start ${liftY ? "is-lifting" : ""}`}
            aria-hidden={formOpen}
            style={liftY ? { transform: `translateY(${liftY}px)` } : undefined}
            onPointerDown={onLiftStart}
            onPointerMove={onLiftMove}
            onPointerUp={onLiftEnd}
            onPointerCancel={onLiftEnd}
            onClickCapture={onLiftClickCapture}
          >
            <span className="au-start-grip" aria-hidden />
            <h2 className="au-start-title">
              {mode === "register" ? t("auth.startRegA") : t("auth.startLoginA", { brand: BRAND.name })}{" "}
              <span className="au-title-dim">{t("auth.startSub")}</span>
            </h2>
            <div className="au-start-btns">
                <button type="button" className="au-primary" onClick={() => setFormOpen(true)} tabIndex={formOpen ? -1 : 0}>
                  {mode === "register" ? t("auth.createAccount") : t("auth.signIn")}
                </button>
                <Link prefetch={false} href={switchHref} className="au-secondary" tabIndex={formOpen ? -1 : 0}>
                  {mode === "register" ? t("auth.signIn") : t("auth.createAccount")}
                </Link>
            </div>
            <div className="au-start-minor">
              <button
                type="button"
                className="au-demo-link"
                onClick={() => void startDemo()}
                disabled={demoBusy}
                tabIndex={formOpen ? -1 : 0}
              >
                {demoBusy ? <span role="status" aria-label={t("auth.demoNoAccount")} className="inline-grid place-items-center align-middle"><Spinner /></span> : t("auth.demoNoAccount")}
              </button>
            </div>
            <RechtsText text={t("auth.legalNote")} className="is-start" ruht={formOpen} />
            {demoError && <p className="au-start-error" role="alert">{demoError}</p>}
            <div className="au-install empty:hidden">
              <InstallButton variant="login" />
            </div>
          </div>

          {/* Das Formular: Handy = Sheet, Desktop = Karte */}
          <section
            className={`au-sheet ${dragging ? "is-dragging" : ""}`}
            style={dragY ? { transform: `translateY(${Math.max(dragY, -24)}px)` } : undefined}
            role="dialog"
            aria-modal={false}
            aria-labelledby="au-title"
          >
            <div
              className="au-head"
              onPointerDown={onDragStart}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onPointerCancel={onDragEnd}
            >
              <span className="au-grip" aria-hidden />
              <button
                type="button"
                className={`au-back${step === "code" ? " au-back--code" : ""}`}
                onClick={() => {
                  if (step === "code") {
                    setStep("email");
                    setCode("");
                    setError("");
                  } else if (window.matchMedia("(min-width: 1024px)").matches) router.push("/");
                  else closeSheet();
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M19 12H5M11 6l-6 6 6 6" />
                </svg>
                {t("auth.back")}
              </button>
              <span className="au-steps" role="progressbar" aria-valuemin={1} aria-valuemax={2} aria-valuenow={step === "code" ? 2 : 1}>
                <i className="is-on" />
                <i className={step === "code" ? "is-on" : ""} />
              </span>
              <button type="button" className="au-x" aria-label={t("cal.close")} onClick={closeSheet}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
              {step === "code" ? (
                <>
                  <h1 id="au-title" className="au-title" aria-label={title}>{titleParts[0]}</h1>
                  <p className="au-code-sub">{t("auth.codeSub")} <b>{email}</b></p>
                </>
              ) : (
                <h1 id="au-title" className="au-title" aria-label={title}>
                  <span>{titleParts[0]}</span> <span className="au-title-dim">{titleParts[1]} <span>{titleParts[2]}</span></span>
                </h1>
              )}
            </div>

            <form onSubmit={submit} noValidate className="au-form" autoComplete="on">
              <div className="au-body au-swap" key={step}>
                {oauthNotice && <p className="au-note">{oauthNotice}</p>}
                {inviteToken && step === "email" && (
                  <p className="au-note">
                    {invite ? (
                      <>
                        <b>{invite.companyName}</b>{" "}
                        {invite.inviterName
                          ? t("auth.invitesYouBy", { role: ROLE_LABEL[invite.role] || t("auth.member"), name: invite.inviterName })
                          : t("auth.invitesYou", { role: ROLE_LABEL[invite.role] || t("auth.member") })}
                      </>
                    ) : (
                      t("auth.inviteActive")
                    )}
                  </p>
                )}

                {step === "email" ? (
                  <>
                    {hasOauth && (
                      <div className="au-oauth">
                        {oauth.google && (
                          <a href={oauthHref("google")} className="au-social" aria-busy={oauthBusy === "google"} onClick={onOauth("google")}>
                            {oauthBusy === "google" ? <Spinner /> : <BrandLogo id="google" size={22} />}
                            <span>{t("auth.google")}</span>
                            {lastMethod === "google" && <span className="au-last">{t("auth.last")}</span>}
                          </a>
                        )}
                        {oauth.apple && (
                          <a href={oauthHref("apple")} className="au-social" aria-busy={oauthBusy === "apple"} onClick={onOauth("apple")}>
                            {oauthBusy === "apple" ? <Spinner /> : <AppleIcon />}
                            <span>{t("auth.apple")}</span>
                            {lastMethod === "apple" && <span className="au-last">{t("auth.last")}</span>}
                          </a>
                        )}
                        <p className="au-or">{t("auth.orEmail")}</p>
                      </div>
                    )}

                    {register && (
                      <div className="au-field">
                        <label htmlFor="auth-name" className="sr-only">{t("auth.yourName")}</label>
                        <input
                          id="auth-name"
                          name="name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          autoComplete="name"
                          autoCapitalize="words"
                          enterKeyHint="next"
                          placeholder={t("auth.yourName")}
                          aria-invalid={Boolean(error && errorAt === "name")}
                          aria-describedby={error && errorAt === "name" ? "auth-name-error" : undefined}
                        />
                        {error && errorAt === "name" && <FieldError id="auth-name-error">{error}</FieldError>}
                      </div>
                    )}
                    <div className="au-field">
                      {/* Kein Wort mehr über dem Feld (Stefan, 14.12.2026): „E-Mail-Adresse"
                          steht als Platzhalter IM Feld und bleibt beim Tippen ruhig. */}
                      <label htmlFor="auth-email" className="sr-only">{t("auth.email")}</label>
                      {lastMethod === "email" && hasOauth && <span className="au-last self-start">{t("auth.last")}</span>}
                      <input
                        id="auth-email"
                        name="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="send"
                        data-1p-ignore
                        data-lpignore="true"
                        placeholder={t("auth.email")}
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error && errorAt === "email") setError("");
                        }}
                        aria-invalid={Boolean(error && errorAt === "email")}
                        aria-describedby={error && errorAt === "email" ? "auth-email-error" : undefined}
                      />
                      {error && errorAt === "email" && <FieldError id="auth-email-error">{error}</FieldError>}
                    </div>
                  </>
                ) : (
                  <>
                    <div className={`au-otp ${codeFocus ? "is-focus" : ""} ${error && errorAt === "code" ? "is-error" : ""}`}>
                      <label htmlFor="auth-code" className="sr-only">{t("auth.sixDigit")}</label>
                      <input
                        id="auth-code"
                        ref={codeRef}
                        name="one-time-code"
                        className="au-otp-input"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="one-time-code"
                        enterKeyHint="done"
                        maxLength={6}
                        value={code}
                        onFocus={() => setCodeFocus(true)}
                        onBlur={() => setCodeFocus(false)}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                          setCode(v);
                          if (error && errorAt === "code") setError("");
                          if (v.length === 6 && !busy) void verify(v);
                        }}
                        aria-invalid={Boolean(error && errorAt === "code")}
                        aria-describedby={error && errorAt === "code" ? "auth-code-error" : undefined}
                      />
                      {Array.from({ length: 6 }, (_, i) => (
                        <span
                          key={i}
                          aria-hidden
                          className={`au-otp-box ${code[i] ? "is-filled" : ""} ${codeFocus && i === Math.min(code.length, 5) ? "is-caret" : ""}`}
                        >
                          {code[i] || ""}
                        </span>
                      ))}
                    </div>
                    {error && errorAt === "code" && <FieldError id="auth-code-error">{error}</FieldError>}
                    <div className="au-code-actions">
                      <button
                        type="button"
                        className="au-text-btn"
                        disabled={resendIn > 0 || busy}
                        onClick={async () => {
                          setBusy(true);
                          setError("");
                          await requestCode();
                          setBusy(false);
                        }}
                      >
                        {resendIn > 0 ? t("auth.resendIn", { time: `0:${String(resendIn).padStart(2, "0")}` }) : t("auth.resend")}
                      </button>
                      <button
                        type="button"
                        className="au-text-btn"
                        onClick={() => {
                          setStep("email");
                          setCode("");
                          setError("");
                        }}
                      >
                        {t("auth.otherEmail")}
                      </button>
                    </div>
                  </>
                )}
                {error && errorAt === "form" && <p className="au-alert" role="alert">{error}</p>}
              </div>

              <div className="au-foot">
                <button type="submit" className="au-primary" disabled={busy || (step === "code" && code.length !== 6)}>
                  {busy ? <Spinner /> : step === "email" ? t("auth.requestCode") : register ? t("auth.createAccount") : t("auth.signIn")}
                </button>
                {step === "email" && (
                  <Link prefetch={false} href={switchHref} className="au-text-btn au-switch">
                    {switchLabel}
                  </Link>
                )}
              </div>
            </form>
          </section>

          {/* Desktop: Demo + Rechtliches ruhig unter der Karte */}
          <div className="au-desk-extra">
            <button type="button" className="au-text-btn" onClick={() => void startDemo()} disabled={demoBusy}>
              {demoBusy ? <span role="status" aria-label={t("auth.demoNoAccount")} className="inline-grid place-items-center align-middle"><Spinner /></span> : t("auth.demoNoAccount")}
            </button>
            {demoError && <p className="au-error" role="alert">{demoError}</p>}
          </div>
        </div>
      </div>
      <RechtsText text={t("auth.legalNote")} className="is-unten" />
    </main>
  );
}

/** Rechtliches als kleiner Absatz, linksbündig: leise geschrieben, nur die drei Verweise stehen in Tinte (Stefan, 27.12.2026, 00:38). */
function RechtsText({ text, className, ruht = false }: { text: string; className: string; ruht?: boolean }) {
  return (
    <p className={`${className} au-recht`}>
      {text.split(/(\[[^\]]+\]\([a-z]+\))/).map((s, i) => {
        const m = /^\[([^\]]+)\]\(([a-z]+)\)$/.exec(s);
        return m ? <Link prefetch={false} key={i} href={`/${m[2]}`} tabIndex={ruht ? -1 : undefined}>{m[1]}</Link> : s;
      })}
    </p>
  );
}
