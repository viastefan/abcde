"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { captureSource, sourceQueryString } from "@/lib/source";
import NelloSeide from "@/components/neu/NelloSeide";
import { Meldung, Pin } from "@/components/neu/NeuFelder";
import { ZEICHEN } from "@/components/neu/NeuLoginForm";
import NeuRahmen from "@/components/neu/NeuRahmen";
import s from "@/components/neu/login.module.css";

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

/** Einladung annehmen (/einladung/<Token>). Aussehen seit 31.12.2026 wie die Anmeldung (NeuRahmen), die Wege dahinter sind unverändert. */
export default function InviteLandingPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = params.token;
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [kopiert, setKopiert] = useState(false);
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

  const adresse = info?.invitedEmail ? `&id=${encodeURIComponent(info.invitedEmail)}` : "";
  const mailLoginHref = `/login?invite=${token}${adresse}`;
  const abmelden = async (ziel: string) => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.href = ziel;
  };
  const roleName = info?.role === "client" ? "Auftraggeber" : info?.role === "admin" ? "Admin" : "Mitarbeiter";
  const firma = `„${info?.companyName}“`;
  const ich = info?.viewer;
  const fein = <Link prefetch={false} href="/">Was ist {BRAND.name}?</Link>;
  const falsch = Boolean(error && errorAt === "code");
  const social = info?.role !== "admin" && (info?.oauth?.google || info?.oauth?.apple) && (
    <>
      <p className={s.oder}>oder</p>
      <div className={s.wege}>
        {(["google", "apple"] as const).filter((p) => info?.oauth?.[p]).map((p) => <a key={p} href={`/api/auth/oauth/${p}?from=register&invite=${token}${srcQs ? `&${srcQs}` : ""}`}>{ZEICHEN[p]}<span>Mit {p === "google" ? "Google" : "Apple"} beitreten</span></a>)}
      </div>
    </>
  );

  if (!info) return <NeuRahmen fein={fein}><div className={s.form}><div className={s.laedt} role="status" aria-label="Einen Moment"><NelloSeide size={64} /></div></div></NeuRahmen>;
  if (info.status !== "ok") return (
    <NeuRahmen fein={fein}>
      <div className={s.form}>
        <h1>
          {info.status === "expired" ? "Dieser Link ist abgelaufen." : info.status === "revoked" ? "Dieser Link gilt nicht mehr." : "Diesen Link kennen wir nicht."}{" "}
          <span>{info.status === "expired" ? "Bitte die Person, die dich eingeladen hat, um einen neuen." : info.status === "revoked" ? "Die Einladung wurde zurückgezogen." : "Öffne ihn vollständig oder bitte um einen neuen."}</span>
        </h1>
        <Link prefetch={false} href="/login" className={s.haupt}>Zur Anmeldung</Link>
      </div>
    </NeuRahmen>
  );

  const titel = <h1>{info.inviterName} lädt dich ein. <span>{info.companyName}, als {roleName}.</span></h1>;
  const darf = info.role === "client"
    ? "Du siehst deine Objekte und deren Kontrollen und trägst deine eigenen Abnahmen ein. Team-Daten der Firma siehst du nicht."
    : info.role === "admin"
      ? "Du verwaltest Objekte, Team und Zeiten gemeinsam mit dem Inhaber. Melde dich mit der E-Mail-Adresse an, an die die Einladung ging."
      : "Du startest deine Zeiten am Einsatzort, siehst deine Einsätze und Aufgaben, alles in einer App.";

  // Schon angemeldet: vier Fälle, jeder mit genau einer blauen Taste.
  if (ich?.isOwner) return (
    <NeuRahmen fein={fein}>
      <div className={s.form}>
        {titel}
        <p className={s.hinweis}>{info.invitedEmail ? <>Das ist deine Einladung an <b>{info.invitedEmail}</b>. Du leitest {firma} schon selbst. Die Person öffnet den Link in ihrer Mail auf ihrem Gerät und ist mit einem Tipp dabei.</> : <>Du leitest {firma} schon selbst. Teile diesen Link mit deinem Team, jede Person tippt ihn an und ist dabei.</>}</p>
        <button type="button" onClick={() => void navigator.clipboard?.writeText(window.location.href).then(() => setKopiert(true)).catch(() => undefined)}>{kopiert ? "Kopiert" : "Link kopieren"}</button>
        <Link prefetch={false} href="/app" className={s.leise}>Zur App</Link>
      </div>
    </NeuRahmen>
  );
  if (ich?.alreadyMember) return (
    <NeuRahmen fein={fein}>
      <div className={s.form}>{titel}<p className={s.hinweis}>Du bist bereits Mitglied dieser Firma.</p><Link prefetch={false} href="/app" className={s.haupt}>Zur App</Link></div>
    </NeuRahmen>
  );
  if (ich?.loggedIn && info.role === "admin" && info.invitedEmail && ich.email && info.invitedEmail.toLowerCase() !== ich.email) return (
    <NeuRahmen fein={fein}>
      <div className={s.form}>
        {titel}
        <p className={s.hinweis}>Diese Einladung gilt für <b>{info.invitedEmail}</b>. Du bist als <b>{ich.email}</b> angemeldet.</p>
        <button type="button" onClick={() => void abmelden(mailLoginHref)}>Mit {info.invitedEmail} anmelden</button>
      </div>
    </NeuRahmen>
  );
  if (ich?.loggedIn) return (
    <NeuRahmen fein={fein}>
      <div className={s.form}>
        {titel}
        <p className={s.hinweis}>{darf}</p>
        <p className={s.hinweis}>Du trittst mit deinem eigenen Konto bei: <b>{ich.email}</b>. Du landest nie im Konto von {info.inviterName}.</p>
        <Meldung text={error} />
        <button type="button" onClick={() => void accept()} disabled={busy}>{busy ? "Einen Moment …" : `${firma} beitreten`}</button>
        <button type="button" className={s.still} onClick={() => void abmelden(mailLoginHref)}>Mit anderem Konto anmelden</button>
      </div>
    </NeuRahmen>
  );

  // Zur Adresse gibt es schon ein Konto: der Code aus der zweiten Mail.
  if (info.hasCode && info.invitedEmail && stage === "login") return (
    <NeuRahmen fein={fein}>
      <form className={`${s.form} ${s.zwei}`} onSubmit={signInAndJoin} noValidate>
        <h1>Code aus der zweiten Mail. <span>Gerade gesendet an {info.invitedEmail}</span></h1>
        <p className={s.hinweis}>Für diese Adresse gibt es schon ein Konto. Der neue Code gilt 5 Minuten, der aus der Einladung gilt hier nicht.</p>
        <Pin name="one-time-code" wort="Code aus der zweiten Mail" autoFocus code={loginCode} falsch={falsch} laeuft={busy} setzen={(c) => { setLoginCode(c); if (error) setError(""); }} />
        <Meldung text={error} />
        <button type="submit" disabled={busy || loginCode.length !== 6}>{busy ? "Einen Moment …" : `Anmelden und ${firma} beitreten`}</button>
        <Link prefetch={false} href={mailLoginHref} className={s.leise}>Code neu anfordern</Link>
      </form>
    </NeuRahmen>
  );
  // Die Mail trägt einen Code: Name und Code, das Konto entsteht in einem Schritt.
  if (info.hasCode && info.invitedEmail) return (
    <NeuRahmen fein={fein}>
      <form className={s.form} onSubmit={joinWithCode} noValidate>
        {titel}
        <p className={s.hinweis}>{darf}</p>
        <label className={s.feld}><input name="name" autoComplete="name" autoCapitalize="words" enterKeyHint="next" maxLength={80} placeholder=" " value={name} aria-invalid={Boolean(error && errorAt === "name") || undefined} onChange={(e) => { setName(e.target.value); if (error && errorAt === "name") setError(""); }} /><span>Vor- und Nachname</span></label>
        <p className={s.zeile}>Code aus deiner Einladungs-Mail</p>
        <Pin name="invite-code" auto="off" wort="Code aus deiner Einladungs-Mail" code={code} falsch={falsch} laeuft={busy} setzen={(c) => { setCode(c); if (error && errorAt !== "name") setError(""); }} />
        <Meldung text={error} />
        <button type="submit" disabled={busy || name.trim().length < 2 || code.length !== 6}>{busy ? "Einen Moment …" : "Konto anlegen und beitreten"}</button>
        {codeDead ? <Link prefetch={false} href={mailLoginHref} className={s.haupt}>Neuen Code per Mail schicken</Link> : <Link prefetch={false} href={mailLoginHref} className={s.leise}>Kein Code zur Hand? Code per Mail</Link>}
        <p className={s.klein}>Der Code steht in der Einladung an {info.invitedEmail}. Du bekommst dein eigenes Konto, ohne Passwort, und landest nie im Konto von {info.inviterName}.</p>
        {social}
      </form>
    </NeuRahmen>
  );
  return (
    <NeuRahmen fein={fein}>
      <div className={s.form}>
        {titel}
        <p className={s.hinweis}>{darf}</p>
        <Link prefetch={false} href={mailLoginHref} className={s.haupt}>{info.invitedEmail ? `Weiter als ${info.invitedEmail}` : "Mit E-Mail beitreten"}</Link>
        <p className={s.klein}>Du bekommst einen Code per Mail und legst dein eigenes Konto an, oder meldest dich mit deinem bestehenden an. Ein Passwort brauchst du nicht. Du landest nie im Konto von {info.inviterName}.</p>
        {social}
      </div>
    </NeuRahmen>
  );
}
