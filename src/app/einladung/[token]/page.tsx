"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { captureSource, sourceQueryString } from "@/lib/source";
import Logo from "@/components/Logo";

/** Offizielles Google-„G" (wie im AuthForm). */
function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
      <path fill="#63a8f2" d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.64v3.03h3.87c2.26-2.09 3.57-5.16 3.57-8.86z" />
      <path fill="#3d93ef" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3.03c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.13A11.99 11.99 0 0 0 12 24z" />
      <path fill="#3187e3" d="M5.27 14.25A7.2 7.2 0 0 1 4.89 12c0-.78.14-1.54.38-2.25V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.13z" />
      <path fill="#EA4335" d="M12 4.79c1.76 0 3.34.61 4.58 1.8l3.44-3.44A11.98 11.98 0 0 0 12 0 11.99 11.99 0 0 0 1.29 6.62l3.98 3.13C6.22 6.9 8.87 4.79 12 4.79z" />
    </svg>
  );
}

/** Apple-Logo (wie im AuthForm). */
function AppleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 384 512" fill="currentColor" aria-hidden>
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
    </svg>
  );
}

type InviteInfo = {
  status: "ok" | "expired" | "revoked" | "notfound";
  role?: "worker" | "client" | "admin";
  invitedEmail?: string;
  companyName?: string;
  inviterName?: string;
  expiresAt?: string;
  /** Die Einladungs-Mail nennt einen Code: Seite zeigt Name + Code, das Konto entsteht in einem Schritt. */
  hasCode?: boolean;
  oauth?: { google: boolean; apple: boolean };
  viewer?: { loggedIn: boolean; alreadyMember: boolean; isOwner: boolean; email?: string };
};

export default function InviteLandingPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = params.token;
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Herkunft des Besuchs (Lead-Messung) für die Social-Login-Links.
  const [srcQs, setSrcQs] = useState("");
  useEffect(() => {
    setSrcQs(sourceQueryString());
  }, []);

  // Code aus der Einladungs-Mail (26.12.2026): Name + Code eingeben, das Konto entsteht dabei und tritt bei.
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [errorAt, setErrorAt] = useState<"name" | "code" | "form">("form");
  // „login": Zur Adresse gibt es schon ein Konto, dann fragt die Seite nach dem frischen Anmelde-Code.
  const [stage, setStage] = useState<"invite" | "login">("invite");
  const [loginCode, setLoginCode] = useState("");
  // Code aus der Mail gilt nicht mehr (zu oft eingegeben oder ersetzt): der Weg per neuer Mail rückt nach vorn.
  const [codeDead, setCodeDead] = useState(false);
  useEffect(() => {
    // Der Knopf in der Mail trägt den Code hinter der Raute mit: gleich eintragen, dann aus der Adresszeile nehmen.
    const m = /[#&]code=(\d{6})(?:&|$)/.exec(window.location.hash);
    if (!m) return;
    setCode(m[1]);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  useEffect(() => {
    let alive = true;
    fetch(`/api/invite/${token}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as InviteInfo;
        if (alive) setInfo(res.status === 404 ? { status: "notfound" } : data);
      })
      .catch(() => alive && setInfo({ status: "notfound" }));
    return () => {
      alive = false;
    };
  }, [token]);

  async function accept() {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/invite/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: captureSource() }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res?.ok) {
      setError(data?.error || "Beitritt fehlgeschlagen.");
      return;
    }
    router.push("/app");
    router.refresh();
  }

  async function joinWithCode(e: React.FormEvent) {
    e.preventDefault();
    if (busy || name.trim().length < 2 || code.length !== 6) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/invite/${token}/code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, name: name.trim(), source: captureSource() }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string; reason?: string; next?: string; needName?: boolean };
    if (res?.ok && data?.next === "login-code") {
      setBusy(false);
      setStage("login");
      setLoginCode("");
      return;
    }
    if (res?.ok) {
      router.push("/app");
      router.refresh();
      return;
    }
    setBusy(false);
    setErrorAt(data?.needName ? "name" : data?.reason === "wrong" || data?.reason === "format" ? "code" : "form");
    setError(data?.error || "Keine Verbindung. Bitte versuch es noch einmal.");
    if (data?.reason === "wrong") setCode("");
    if (data?.reason === "locked" || data?.reason === "none") setCodeDead(true);
  }

  async function signInAndJoin(e: React.FormEvent) {
    e.preventDefault();
    if (busy || loginCode.length !== 6 || !info?.invitedEmail) return;
    // Zwei Mails, zwei Codes (Stefan, 30.12.2026, 04:19): Wer hier den Code aus der Einladung tippt, bekommt gesagt,
    // welcher gemeint ist, und verbraucht keinen Versuch.
    if (code && loginCode === code) {
      setError("Das ist der Code aus der Einladung. Hier gehört der Code aus der zweiten Mail hin, sie kam gerade eben mit dem Betreff „Anmelde-Code“.");
      return;
    }
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/code/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: info.invitedEmail, code: loginCode, inviteToken: token, source: captureSource() }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string; reason?: string };
    if (res?.ok) {
      router.push("/app");
      router.refresh();
      return;
    }
    setBusy(false);
    setErrorAt(data?.reason === "wrong" || data?.reason === "format" ? "code" : "form");
    setError(data?.error || "Keine Verbindung. Bitte versuch es noch einmal.");
    if (data?.reason === "wrong") setLoginCode("");
  }

  const socialBtn = "flex w-full items-center justify-center gap-3 rounded-full py-3.5 text-base font-semibold transition";
  // Felder der Code-Annahme: Fläche statt Rahmen, Fokus als dunkler Ring (nie blau).
  const fieldCls = "h-12 w-full rounded-full bg-fill px-5 text-[16px] font-medium text-ink outline-none transition placeholder:text-faint focus:ring-2 focus:ring-ink";
  const codeCls = "h-14 w-full rounded-full bg-fill px-5 text-center text-[24px] font-bold tabular-nums tracking-[0.3em] text-ink outline-none transition placeholder:text-faint focus:ring-2 focus:ring-ink";
  const labelCls = "mb-1.5 block px-1 text-[14px] font-semibold text-soft";
  const mainBtn = "flex w-full items-center justify-center gap-2.5 rounded-full bg-ink py-3.5 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50";
  const errBox = "rounded-2xl bg-danger/10 px-4 py-3 text-[14px] font-medium leading-[1.45] text-danger";
  const spinner = <span aria-hidden className="h-[18px] w-[18px] animate-spin rounded-full border-[2.5px] border-current border-r-transparent" />;
  const mailLoginHref = `/login?invite=${token}${info?.invitedEmail ? `&id=${encodeURIComponent(info.invitedEmail)}` : ""}`;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-16">
      <div className="pt-[max(1.25rem,env(safe-area-inset-top))]">
        <a href="/login" className="inline-flex h-11 items-center gap-1.5 text-[16px] font-bold text-ink">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          Zurück
        </a>
      </div>
      <div className="flex flex-1 flex-col justify-center py-6">
        <div className="animate-rise flex flex-col items-center text-center">
          <Logo size={50} />
          <h1 className="mt-8 text-headline font-bold tracking-tight">Du wurdest eingeladen</h1>
        </div>

        <div className="animate-rise mt-8 rounded-card p-6 shadow-card ring-1 ring-line" style={{ animationDelay: "90ms" }}>
          {!info ? (
            <p className="text-center text-[15px] text-faint">Einen Moment …</p>
          ) : info.status === "notfound" ? (
            <p className="text-center text-[15px] leading-[1.55] text-soft">
              Dieser Einladungslink ist unbekannt. Bitte prüfe, ob du den vollständigen Link geöffnet hast — oder
              bitte die einladende Person um einen neuen Link.
            </p>
          ) : info.status === "expired" ? (
            <p className="text-center text-[15px] leading-[1.55] text-soft">
              Dieser Einladungslink ist abgelaufen. Bitte die einladende Person um einen neuen Link.
            </p>
          ) : info.status === "revoked" ? (
            <p className="text-center text-[15px] leading-[1.55] text-soft">
              Dieser Einladungslink wurde widerrufen und ist nicht mehr gültig.
            </p>
          ) : (
            <>
              <p className="text-center text-[17px] leading-[1.55]">
                <strong className="font-semibold">{info.inviterName}</strong> lädt dich zu{" "}
                <strong className="font-semibold">„{info.companyName}"</strong> ein
                {info.role === "client" ? " — als Auftraggeber." : info.role === "admin" ? " — als Admin." : " — als Mitarbeiter."}
              </p>
              <p className="mt-3 text-center text-[15px] leading-[1.55] text-soft">
                {info.role === "client"
                  ? "Du siehst deine Objekte und deren Kontrollen und trägst deine eigenen Abnahmen ein. Team-Daten der Firma siehst du nicht."
                  : info.role === "admin"
                  ? "Du verwaltest Objekte, Team und Zeiten gemeinsam mit dem Inhaber. Melde dich mit der E-Mail-Adresse an, an die die Einladung ging."
                  : "Du startest deine Zeiten am Einsatzort, siehst deine Einsätze und Aufgaben — alles in einer App."}
              </p>

              {info.viewer?.isOwner ? (
                <>
                  <p className="mt-5 rounded-2xl bg-fill px-4 py-3 text-center text-[15px] leading-[1.5] text-soft">
                    {info.invitedEmail
                      ? `Das ist deine Einladung an ${info.invitedEmail}. Du leitest „${info.companyName}" schon selbst. Die Person öffnet den Link in ihrer Mail auf ihrem Gerät und ist mit einem Tipp dabei.`
                      : `Du leitest „${info.companyName}" schon selbst. Teile diesen Link mit deinem Team, jede Person tippt ihn an und ist dabei.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(window.location.href).catch(() => undefined)}
                    className="mt-4 flex w-full items-center justify-center rounded-full bg-ink py-3 text-base font-semibold text-white transition hover:bg-ink/70"
                  >
                    Link kopieren
                  </button>
                  <Link prefetch={false} href="/app" className="mt-2 flex w-full items-center justify-center rounded-full py-3 text-base font-semibold text-soft">
                    Zur App
                  </Link>
                </>
              ) : info.viewer?.alreadyMember ? (
                <>
                  <p className="mt-5 rounded-2xl bg-fill px-4 py-3 text-center text-sm text-soft">
                    Du bist bereits Mitglied dieser Firma.
                  </p>
                  <Link prefetch={false}
                    href="/app"
                    className="mt-4 flex w-full items-center justify-center rounded-full bg-ink py-3 text-base font-semibold text-white transition hover:bg-ink/70"
                  >
                    Zur App
                  </Link>
                </>
              ) : info.viewer?.loggedIn && info.invitedEmail && info.viewer.email && info.invitedEmail.toLowerCase() !== info.viewer.email && info.role === "admin" ? (
                <>
                  <p className="mt-5 rounded-2xl bg-fill px-4 py-3 text-center text-[15px] leading-[1.5] text-soft">
                    Diese Einladung gilt für {info.invitedEmail}. Du bist als {info.viewer.email} angemeldet.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
                      window.location.href = `/login?invite=${token}&id=${encodeURIComponent(info.invitedEmail || "")}`;
                    }}
                    className="mt-4 w-full rounded-full bg-ink py-3 text-base font-semibold text-white transition hover:bg-ink/70"
                  >
                    Mit {info.invitedEmail} anmelden
                  </button>
                </>
              ) : info.viewer?.loggedIn ? (
                <>
                  <p className="mt-5 rounded-2xl bg-fill px-4 py-3 text-center text-[15px] leading-[1.5] text-soft">
                    Du trittst mit deinem eigenen Konto bei: <strong className="font-semibold text-ink">{info.viewer.email}</strong>. Du landest nie im Konto von {info.inviterName}.
                  </p>
                  <button
                    onClick={accept}
                    disabled={busy}
                    className="mt-6 w-full rounded-full bg-ink py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                  >
                    {busy ? "Einen Moment …" : `„${info.companyName}" beitreten`}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
                      window.location.href = `/login?invite=${token}${info.invitedEmail ? `&id=${encodeURIComponent(info.invitedEmail)}` : ""}`;
                    }}
                    className="mt-2 w-full rounded-full py-3 text-base font-semibold text-soft"
                  >
                    Mit anderem Konto anmelden
                  </button>
                  {error && <p className="mt-3 text-center text-sm text-danger">{error}</p>}
                </>
              ) : info.hasCode && info.invitedEmail && stage === "login" ? (
                <form onSubmit={signInAndJoin} noValidate className="mt-6">
                  <p className="rounded-2xl bg-fill px-4 py-3 text-center text-[15px] leading-[1.5] text-soft">
                    Für <strong className="font-semibold text-ink">{info.invitedEmail}</strong> gibt es schon ein Konto. Wir haben dir gerade eine zweite Mail mit einem neuen Code geschickt, er gilt 5 Minuten. Der Code aus der Einladung gilt hier nicht.
                  </p>
                  <label htmlFor="inv-login-code" className={`${labelCls} mt-5`}>Code aus der zweiten Mail</label>
                  <input
                    id="inv-login-code"
                    name="one-time-code"
                    className={codeCls}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="one-time-code"
                    enterKeyHint="done"
                    autoFocus
                    maxLength={9}
                    placeholder="••••••"
                    value={loginCode}
                    onChange={(e) => {
                      setLoginCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                      if (error) setError("");
                    }}
                    aria-invalid={Boolean(error && errorAt === "code")}
                  />
                  {error && <p role="alert" className={`${errBox} mt-3`}>{error}</p>}
                  <button type="submit" disabled={busy || loginCode.length !== 6} className={`${mainBtn} mt-5`}>
                    {busy ? <>{spinner}Einen Moment …</> : `Anmelden und „${info.companyName}" beitreten`}
                  </button>
                  <Link prefetch={false} href={mailLoginHref} className="mt-2 flex w-full items-center justify-center rounded-full py-3 text-base font-semibold text-soft">
                    Code neu anfordern
                  </Link>
                </form>
              ) : info.hasCode && info.invitedEmail ? (
                <>
                  <form onSubmit={joinWithCode} noValidate className="mt-6">
                    <label htmlFor="inv-name" className={labelCls}>Dein Name</label>
                    <input
                      id="inv-name"
                      name="name"
                      className={fieldCls}
                      autoComplete="name"
                      autoCapitalize="words"
                      enterKeyHint="next"
                      maxLength={80}
                      placeholder="Vor- und Nachname"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (error && errorAt === "name") setError("");
                      }}
                      aria-invalid={Boolean(error && errorAt === "name")}
                    />
                    <label htmlFor="inv-code" className={`${labelCls} mt-4`}>Code aus deiner Einladungs-Mail</label>
                    <input
                      id="inv-code"
                      name="invite-code"
                      className={codeCls}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      enterKeyHint="done"
                      maxLength={9}
                      placeholder="••••••"
                      value={code}
                      onChange={(e) => {
                        setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                        if (error && errorAt !== "name") setError("");
                      }}
                      aria-invalid={Boolean(error && errorAt === "code")}
                    />
                    {error && <p role="alert" className={`${errBox} mt-3`}>{error}</p>}
                    <button type="submit" disabled={busy || name.trim().length < 2 || code.length !== 6} className={`${mainBtn} mt-5`}>
                      {busy ? <>{spinner}Einen Moment …</> : "Konto anlegen und beitreten"}
                    </button>
                  </form>
                  <p className="mt-3 text-center text-[14px] leading-[1.5] text-soft">
                    Der Code steht in der Einladung an <strong className="font-semibold text-ink">{info.invitedEmail}</strong>. Damit legst du dein eigenes Konto an und bist gleich im Team. Ein Passwort brauchst du nicht. Du landest nie im Konto von {info.inviterName}.
                  </p>
                  <Link prefetch={false}
                    href={mailLoginHref}
                    className={
                      codeDead
                        ? "mt-4 flex w-full items-center justify-center rounded-full bg-fill py-3 text-base font-semibold text-ink transition hover:bg-line"
                        : "mt-2 flex w-full items-center justify-center rounded-full py-3 text-center text-base font-semibold text-soft"
                    }
                  >
                    {codeDead ? "Neuen Code per Mail schicken" : "Kein Code zur Hand? Code per Mail"}
                  </Link>
                  {info.role !== "admin" && (info.oauth?.google || info.oauth?.apple) && (
                    <>
                      <div className="my-5 flex items-center gap-4" aria-hidden>
                        <span className="h-px flex-1 bg-line" />
                        <span className="text-[13px] font-medium text-faint">oder</span>
                        <span className="h-px flex-1 bg-line" />
                      </div>
                      <div className="flex flex-col gap-3">
                        {info.oauth?.google && (
                          <a href={`/api/auth/oauth/google?from=register&invite=${token}${srcQs ? `&${srcQs}` : ""}`} className={`${socialBtn} bg-white text-ink ring-1 ring-line hover:bg-fill`}>
                            <GoogleIcon />
                            Mit Google beitreten
                          </a>
                        )}
                        {info.oauth?.apple && (
                          <a href={`/api/auth/oauth/apple?from=register&invite=${token}${srcQs ? `&${srcQs}` : ""}`} className={`${socialBtn} bg-ink text-white hover:bg-ink/70`}>
                            <AppleIcon />
                            Mit Apple beitreten
                          </a>
                        )}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
                  <Link prefetch={false}
                    href={`/login?invite=${token}${info.invitedEmail ? `&id=${encodeURIComponent(info.invitedEmail)}` : ""}`}
                    className="mt-6 flex w-full items-center justify-center rounded-full bg-ink py-3.5 text-base font-semibold text-white transition hover:bg-ink/70"
                  >
                    {info.invitedEmail ? `Weiter als ${info.invitedEmail}` : "Mit E-Mail beitreten"}
                  </Link>
                  <p className="mt-3 text-center text-[14px] leading-[1.5] text-soft">
                    Du bekommst einen Code per Mail und legst dein eigenes Konto an, oder meldest dich mit deinem bestehenden an. Ein Passwort brauchst du nicht. Du landest nie im Konto von {info.inviterName}.
                  </p>
                  {info.role !== "admin" && (info.oauth?.google || info.oauth?.apple) && (
                    <>
                      <div className="my-5 flex items-center gap-4" aria-hidden>
                        <span className="h-px flex-1 bg-line" />
                        <span className="text-[13px] font-medium text-faint">oder</span>
                        <span className="h-px flex-1 bg-line" />
                      </div>
                      <div className="flex flex-col gap-3">
                        {info.oauth?.google && (
                          <a href={`/api/auth/oauth/google?from=register&invite=${token}${srcQs ? `&${srcQs}` : ""}`} className={`${socialBtn} bg-white text-ink ring-1 ring-line hover:bg-fill`}>
                            <GoogleIcon />
                            Mit Google beitreten
                          </a>
                        )}
                        {info.oauth?.apple && (
                          <a href={`/api/auth/oauth/apple?from=register&invite=${token}${srcQs ? `&${srcQs}` : ""}`} className={`${socialBtn} bg-ink text-white hover:bg-ink/70`}>
                            <AppleIcon />
                            Mit Apple beitreten
                          </a>
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>

        <p className="animate-rise mt-8 text-center text-sm text-soft" style={{ animationDelay: "180ms" }}>
          <Link prefetch={false} href="/" className="font-medium text-link underline underline-offset-4">
            Was ist {BRAND.name}?
          </Link>
        </p>
      </div>
    </main>
  );
}
