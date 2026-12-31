"use client";

import { MARKET_ON } from "@/lib/market-switch";
import { useEffect, useRef, useState } from "react";
import AddressSearch from "./AddressSearch";
import { createPortal } from "react-dom";
import { WordLoader } from "./Logo";
import LeadHeading from "./LeadHeading";
import MarketPlace, { type PlacePick } from "./MarketPlace";
import { RADII } from "@/lib/market-data";
import RegionPicker from "./RegionPicker";
import { setActiveRegion, type Region } from "@/lib/region";
import { clearJoin, pendingJoin } from "@/lib/joinCode";

/**
 * Erster Einstieg nach dem Login (Stefan, 13.12.2026): Wer noch keiner
 * Firma angehört, wird gefragt „Unternehmen oder Mitarbeiter?".
 *  - Unternehmen: Firmenname → Branche → ERSTES OBJEKT → Dashboard
 *    (das Objekt steht danach als Karte auf der Home des Admins).
 *  - Mitarbeiter: Einladungs-Code → Beitritt.
 * Danach (13.12.2026): „Womit fängst du an?" — erstes Objekt, erster
 * Mitarbeiter oder Daten übernehmen; was offen bleibt, steht auf der
 * Home als „Erste Schritte".
 * Davor (15.12.2026): „Nutzt du schon eine andere App?" — wer wechselt,
 * landet direkt im Umzug (Screenshots, Dateien, Text), wer mit seiner KI
 * einrichtet, bekommt die Umzugs-Schritte gleich im Kopiertext.
 * „Später" legt den Einstieg nur für diese Sitzung beiseite; die
 * „Los geht's"-Karte auf der Home bleibt als zweiter Weg bestehen.
 * Alle Aufrufe laufen über dieselben Server-Routen wie bisher
 * (/api/company create|join, /api/sites) — keine neue Berechtigung.
 */
/** Womit bisher geplant wurde. „neu" = nichts zu übernehmen. */
const SOURCES: { id: string; title: string; name: string }[] = [
  { id: "neu", title: "Nein, ich fange neu an", name: "" },
  { id: "pland", title: "Pland", name: "Pland" },
  { id: "papershift", title: "Papershift", name: "Papershift" },
  { id: "shyftplan", title: "shyftplan", name: "shyftplan" },
  { id: "crewmeister", title: "Crewmeister", name: "Crewmeister" },
  { id: "excel", title: "Excel oder Google Tabellen", name: "Excel" },
  { id: "papier", title: "Papier oder WhatsApp", name: "Papier und WhatsApp" },
  { id: "andere", title: "Eine andere App", name: "deiner alten App" },
];
const INDUSTRIES = ["Reinigung", "Handwerk", "Pflege", "Gastro", "Büro", "Sonstiges"];

async function call(url: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: res.ok, error: d.error };
  } catch {
    return { ok: false, error: "Keine Verbindung — bitte kurz warten und noch einmal versuchen." };
  } finally {
    clearTimeout(t);
  }
}

type Step = "choose" | "free" | "land" | "name" | "industry" | "how" | "from" | "ai" | "start" | "site" | "person" | "code" | "done";

export default function FirstSetup({ userName, onDone }: { userName: string; onDone: () => void }) {
  const [step, setStep] = useState<Step>("choose");
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [region, setRegion] = useState<Region | null>(null);

  // Vorschlag aus der Verbindung, damit es meist nur ein Tipp auf „Weiter" ist.
  useEffect(() => {
    void fetch("/api/region").then((r) => r.json()).then((d) => d?.suggestion && setRegion((cur) => cur || d.suggestion)).catch(() => undefined);
  }, []);
  const [siteName, setSiteName] = useState("");
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [personName, setPersonName] = useState("");
  const [personEmail, setPersonEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(false);

  const first = userName.trim().split(/\s+/)[0] || "";
  const [role, setRole] = useState<"" | "company" | "worker" | "free">("");
  const [place, setPlace] = useState<PlacePick | null>(null);
  const [radiusKm, setRadius] = useState(25);
  const [business, setBusiness] = useState(false);
  const [startWith, setStartWith] = useState<"" | "site" | "person" | "import">("");
  const [how, setHow] = useState<"" | "guide" | "ai">("");
  const [from, setFrom] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [promptFor, setPromptFor] = useState("");
  const token = useRef("");
  const [copied, setCopied] = useState(false);

  // Von der Website „Mit Code beitreten": direkt in die Code-Eingabe.
  useEffect(() => {
    const p = pendingJoin();
    if (!p) return;
    setRole("worker");
    if (p.code) setCode(p.code);
    setStep("code");
  }, []);

  // Abschluss: die Iris schreibt ein Erfolgswort, dann geht es ins Dashboard.
  useEffect(() => {
    if (step !== "done") return;
    window.dispatchEvent(new Event("schifta:company-changed"));
    const t = window.setTimeout(() => onDone(), 2900);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function finish() {
    window.dispatchEvent(new Event("schifta:company-changed"));
    onDone();
  }
  function later() {
    try {
      sessionStorage.setItem("schifta:onboarding-later", "1");
    } catch {
      /* ignorieren */
    }
    onDone();
  }
  function back() {
    setError("");
    setStep(
      step === "industry" ? "name" : step === "how" ? "industry" : step === "name" ? "land" : step === "code" || step === "land" || step === "free" ? "choose" : step === "site" || step === "person" ? "start" : step === "start" || step === "ai" ? "from" : step === "from" ? "how" : step,
    );
  }

  /** Kopiertext für die eigene KI (Vorlage Stripe „Help me get started",
      Stefan, 13.12.2026, 23:30 Uhr): echte MCP-Adresse und ein frischer
      Zugangs-Token, der nur hier einmal vollständig steht. Versprochen
      wird nur, was die Stundello-Werkzeuge können. */
  async function prepareAi() {
    if (aiPrompt && promptFor === from) return;
    setAiPrompt("");
    setPromptFor(from);
    const [info, tok] = await Promise.all([
      fetch("/api/connectors", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      // Wer die Antwort ändert, bekommt denselben Zugang, nicht einen zweiten.
      token.current
        ? Promise.resolve({ token: token.current })
        : fetch("/api/connectors", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "token.create", label: "Einrichtung mit KI" }),
          })
            .then((r) => r.json())
            .catch(() => null),
    ]);
    token.current = tok?.token || "";
    const old = SOURCES.find((x) => x.id === from && x.id !== "neu");
    const url = info?.mcpUrl || `${window.location.origin}/api/mcp`;
    const bearer = tok?.token || "(Token in Stundello unter Einstellungen → Konnektoren erzeugen)";
    setAiPrompt(
      [
        `Hilf mir, Stundello für meinen Betrieb „${name.trim()}“${industry ? ` (${industry})` : ""} einzurichten.`,
        "",
        "Geh diese Schritte der Reihe nach durch:",
        "",
        "1. Mit Stundello verbinden:",
        `  - Füge ${url} als MCP-Server hinzu.`,
        `  - Melde dich mit diesem Zugangs-Token als Bearer an: ${bearer}`,
        "  - Prüfe, ob das Werkzeug stundello_team_list verfügbar ist. Falls nicht, lade die Werkzeuge neu oder starte ein neues Gespräch.",
        ...(old
          ? [
              `2. Hol meine Daten aus ${old.name}:`,
              "  - Bitte mich um Screenshots, Exporte oder Text mit Team, Objekten, Plänen und Zeiten. Lies alles ab und rate nichts.",
            ]
          : [
              "2. Lerne meinen Betrieb kennen:",
              "  - Frag mich nach meinen Objekten, meinem Team und den festen Zeiten je Objekt.",
            ]),
        "  - Lies mit stundello_team_list und stundello_schedule_list, was schon angelegt ist.",
        "3. Trag alles ein:",
        "  - Übernimm Listen mit stundello_import in dieser Reihenfolge: employees, sites, schedule, tasks, times.",
        "  - Prüfe jede Liste zuerst mit mode pruefen und zeig mir, was neu ist und was fehlt. Mitarbeiter brauchen eine E-Mail, Objekte eine Postleitzahl.",
        "  - Erst nach meinem Ja übernimmst du sie mit mode uebernehmen und consent true.",
        "  - Einzelne Schichten legst du mit stundello_schedule_create an, Aufgaben mit stundello_task_create.",
        "  - Mitarbeiter lade ich selbst in der Stundello-App ein.",
        "",
        "Fasse danach zusammen, was eingerichtet ist und was noch offen ist.",
      ].join("\n"),
    );
  }

  async function createCompany() {
    if (busy) return;
    setBusy(true);
    setError("");
    // Firma nur einmal anlegen — bei „Objekt später nachtragen" nicht doppelt.
    if (!created) {
      const r = await call("/api/company", { action: "create", name: name.trim(), industry, region });
      if (r.ok && region?.state) setActiveRegion(region);
      if (!r.ok) {
        setBusy(false);
        setError(r.error || "Das hat nicht geklappt — bitte noch einmal versuchen.");
        return;
      }
      setCreated(true);
      window.dispatchEvent(new Event("schifta:company-changed"));
    }
    setBusy(false);
    setStep("how");
  }

  async function addPerson() {
    if (busy || !personName.trim() || !personEmail.trim()) return;
    setBusy(true);
    setError("");
    const r = await call("/api/admin/members", { name: personName.trim(), email: personEmail.trim() });
    setBusy(false);
    if (!r.ok) {
      setError(r.error || "Die Einladung hat nicht geklappt — bitte noch einmal versuchen.");
      return;
    }
    setStep("done");
  }

  /** Daten übernehmen: Einstieg schließen, Assistent über die Home öffnen. */
  function openImport() {
    try {
      sessionStorage.setItem("schifta:open-import", "1");
      const old = SOURCES.find((x) => x.id === from)?.name;
      if (old) sessionStorage.setItem("schifta:import-source", old);
    } catch {
      /* ignorieren */
    }
    finish();
    window.setTimeout(() => window.dispatchEvent(new CustomEvent("schifta:open-import")), 120);
  }

  async function addSite() {
    if (busy || !siteName.trim()) return;
    setBusy(true);
    setError("");
    const r = await call("/api/sites", { name: siteName.trim(), address: address.trim() || undefined });
    setBusy(false);
    if (!r.ok) {
      setError(r.error || "Das Objekt ließ sich nicht anlegen — bitte noch einmal versuchen.");
      return;
    }
    setStep("done");
  }

  /** Selbstständig: Profil für den Marktplatz, eine Firma braucht es nicht. */
  async function goFree() {
    if (busy || !place) return;
    setBusy(true);
    setError("");
    const r = await call("/api/market", { action: "profile", place, radiusKm, business });
    setBusy(false);
    if (!r.ok) return setError(r.error || "Das hat nicht geklappt. Bitte noch einmal.");
    setStep("done");
  }

  async function join() {
    if (busy || !code.trim()) return;
    setBusy(true);
    setError("");
    const r = await call("/api/company", { action: "join", code: code.trim() });
    setBusy(false);
    if (!r.ok) {
      setError("Dieser Code gehört zu keiner Firma — bitte prüfe ihn bei deinem Admin.");
      return;
    }
    clearJoin();
    setStep("done");
  }

  // Fortschritt je Weg: Unternehmen 5 Schritte, Mitarbeiter 2.
  const order: Step[] = role === "free" ? ["choose", "free"] : role === "worker" ? ["choose", "code"] : how === "ai" ? ["choose", "land", "name", "industry", "how", "from", "ai"] : ["choose", "land", "name", "industry", "how", "from", "start", startWith === "person" ? "person" : "site"];
  const idx = Math.max(0, order.indexOf(step));
  const pct = step === "done" ? 100 : Math.round(((idx + 1) / (order.length + 0.4)) * 100);

  const canNext =
    step === "choose" ? Boolean(role)
    : step === "free" ? Boolean(place && business)
    : step === "land" ? Boolean(region?.state)
    : step === "name" ? Boolean(name.trim())
    : step === "industry" ? Boolean(industry)
    : step === "how" ? Boolean(how)
    : step === "from" ? Boolean(from)
    : step === "ai" ? Boolean(aiPrompt)
    : step === "start" ? Boolean(startWith)
    : step === "site" ? Boolean(siteName.trim())
    : step === "person" ? Boolean(personName.trim() && personEmail.trim())
    : step === "code" ? Boolean(code.trim())
    : false;

  function next() {
    if (!canNext || busy) return;
    if (step === "choose") setStep(role === "free" ? "free" : role === "worker" ? "code" : "land");
    else if (step === "free") void goFree();
    else if (step === "land") setStep("name");
    else if (step === "name") setStep("industry");
    else if (step === "industry") void createCompany();
    else if (step === "how") setStep("from");
    else if (step === "from") {
      if (how === "ai") {
        void prepareAi();
        setStep("ai");
      } else if (from === "neu") setStep("start");
      else openImport();
    } else if (step === "ai") {
      finish();
    } else if (step === "start") {
      if (startWith === "import") openImport();
      else setStep(startWith as Step);
    } else if (step === "site") void addSite();
    else if (step === "person") void addPerson();
    else if (step === "code") void join();
  }
  const skip = () => (created ? finish() : later());
  const canBack = step !== "choose" && step !== "done";
  const nextLabel =
    busy ? "Einen Moment …"
    : step === "site" ? "Objekt anlegen"
    : step === "person" ? "Einladen"
    : step === "code" ? "Beitreten"
    : step === "free" ? "Fertig"
    : step === "ai" ? "Zum Dashboard"
    : step === "from" && how === "guide" && from && from !== "neu" ? "Übernehmen"
    : "Weiter";

  const Opt = ({ on, onPick, title, text, round, icon }: { on: boolean; onPick: () => void; title: string; text?: string; round?: boolean; icon?: string }) => (
    <button type="button" role={round ? "radio" : "checkbox"} aria-checked={on} onClick={onPick} className="fs-opt">
      <span className={`fs-box ${round ? "is-round" : ""}`} aria-hidden>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="fs-opt-t">{title}</span>
        {text && <span className="fs-opt-d">{text}</span>}
      </span>
      {icon && <img src={`/icons3d/${icon}.png`} alt="" aria-hidden width={44} height={44} draggable={false} className="fs-opt-i" />}
    </button>
  );

  return createPortal(
    <div className="fs-root" role="dialog" aria-modal="true" aria-label="Willkommen bei Stundello">
      {/* Aufbau wie die Stripe-Einrichtung (Stefan, 13.12.2026, 23:27 Uhr):
          Wortmarke links, Fortschritt rechts, große Frage „fett + grau im
          selben Satz", Auswahl als Karten mit Häkchen, unten Zurück,
          Überspringen und Weiter. */}
      <div className="fs-top">
        <span className="fs-word">Stundello</span>
        <span className="fs-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <i style={{ width: `${pct}%` }} />
        </span>
      </div>

      <div className="fs-body">
        <form
          key={step}
          className="fs-in animate-rise"
          onSubmit={(e) => {
            e.preventDefault();
            next();
          }}
        >
          {step === "choose" && (
            <>
              <LeadHeading strong={first ? `Willkommen, ${first}. Wie nutzt du Stundello?` : "Willkommen. Wie nutzt du Stundello?"} soft="Du kannst das später jederzeit ändern." />
              <div className="fs-opts" role="radiogroup">
                <Opt round on={role === "company"} onPick={() => setRole("company")} icon="rolle-betrieb" title="Als Unternehmen" text="Ich leite einen Betrieb und plane mein Team." />
                <Opt round on={role === "worker"} onPick={() => setRole("worker")} icon="rolle-team" title="Als Mitarbeiter" text="Ich habe einen Einladungs-Code von meinem Admin." />
                {MARKET_ON && <Opt round on={role === "free"} onPick={() => setRole("free")} icon="rolle-frei" title="Auf eigene Rechnung" text="Ich bin selbstständig und suche Aufträge in meiner Nähe." />}
              </div>
            </>
          )}

          {step === "free" && (
            <>
              <LeadHeading strong="Wo möchtest du arbeiten?" soft="Du siehst sofort, was in deiner Nähe frei ist." />
              <div className="mk mt-7">
                <MarketPlace value={place} onPick={setPlace} />
                <div className="mk-chips is-fill" role="radiogroup" aria-label="Umkreis">{RADII.map((r) => <button key={r} type="button" aria-pressed={radiusKm === r} onClick={() => setRadius(r)}>{r} km</button>)}</div>
                <button type="button" role="switch" aria-checked={business} className="ko-follow" onClick={() => setBusiness(!business)}><span><b>Ich arbeite selbstständig</b>Mit angemeldetem Gewerbe. Rechnung und Steuer machst du selbst.</span><i aria-hidden /></button>
              </div>
              {error && <p role="alert" className="fs-err">{error}</p>}
            </>
          )}

          {step === "land" && (
            <>
              <LeadHeading strong="Wo arbeitet ihr?" soft="Danach richten sich Feiertage, Pausen und Regeln." />
              <div className="mt-7"><RegionPicker key={region?.country || "-"} value={region} onChange={setRegion} /></div>
            </>
          )}

          {step === "name" && (
            <>
              <LeadHeading strong="Wie heißt dein Unternehmen?" soft="So steht es auf Plänen, Berichten und Rechnungen." />
              <input className="fs-input" placeholder="Firmenname" aria-label="Firmenname" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </>
          )}

          {step === "industry" && (
            <>
              <LeadHeading strong="In welcher Branche arbeitest du?" soft="Danach richten sich Vorschläge und Vorlagen." />
              <div className="fs-opts" role="radiogroup">
                {INDUSTRIES.map((i) => (
                  <Opt key={i} round on={industry === i} onPick={() => setIndustry(i)} title={i} />
                ))}
              </div>
              {error && <p role="alert" className="fs-err">{error}</p>}
            </>
          )}

          {step === "how" && (
            <>
              <LeadHeading strong="Wie möchtest du Stundello einrichten?" soft="Wähle den Weg, der zu deinem Arbeiten passt." />
              <div className="fs-opts" role="radiogroup">
                <button type="button" role="radio" aria-checked={how === "guide"} onClick={() => setHow("guide")} className="fs-pic">
                  <span className="fs-art" aria-hidden>
                    <span className="fs-mock fs-mock-dash">
                      <i className="fs-m-top" />
                      <span className="fs-m-side"><i /><i /><i /><i /></span>
                      <span className="fs-m-main"><i /><i /><i className="is-wide" /></span>
                    </span>
                  </span>
                  <span className="fs-pic-t">Im Dashboard einrichten</span>
                  <span className="fs-pic-d">Schritt für Schritt: erstes Objekt, Team einladen, Daten übernehmen.</span>
                </button>
                <button type="button" role="radio" aria-checked={how === "ai"} onClick={() => setHow("ai")} className="fs-pic">
                  <span className="fs-art" aria-hidden>
                    <span className="fs-mock fs-mock-ai">
                      <i className="fs-m-line" />
                      <i className="fs-m-line is-short" />
                      <span className="fs-m-input">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l1.9 5.6 5.6 1.9-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.9L12 2.5zM19 15.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6z" /></svg>
                        <b>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
                        </b>
                      </span>
                    </span>
                  </span>
                  <span className="fs-pic-t">Mit einem KI-Tool starten</span>
                  <span className="fs-pic-d">Verbinde Claude, ChatGPT, Cursor oder Codex. Deine KI übernimmt deine alten Daten, plant Schichten und legt Aufgaben an.</span>
                </button>
              </div>
            </>
          )}

          {step === "from" && (
            <>
              <LeadHeading strong="Nutzt du schon eine andere App?" soft="Dann nehmen wir alles mit, Screenshots reichen." />
              <div className="fs-opts fs-opts-2" role="radiogroup">
                {SOURCES.map((x) => (
                  <Opt key={x.id} round on={from === x.id} onPick={() => setFrom(x.id)} title={x.title} />
                ))}
              </div>
            </>
          )}

          {step === "ai" && (
            <>
              <LeadHeading strong="Mit deiner KI einrichten." soft="Kopiere diesen Text in Claude, ChatGPT, Cursor oder Codex. Der Zugang steht nur hier einmal vollständig." />
              <div className="fs-prompt">
                {aiPrompt ? <pre>{aiPrompt}</pre> : <div className="grid place-items-center py-10"><WordLoader geduld /></div>}
                <button
                  type="button"
                  disabled={!aiPrompt}
                  onClick={() => {
                    void navigator.clipboard?.writeText(aiPrompt).then(() => {
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2200);
                    });
                  }}
                  className="fs-copy"
                >
                  {copied ? "Kopiert" : "Text kopieren"}
                </button>
              </div>
            </>
          )}

          {step === "start" && (
            <>
              <LeadHeading strong="Womit möchtest du anfangen?" soft="Was offen bleibt, steht danach auf deinem Dashboard." />
              <div className="fs-opts" role="radiogroup">
                <Opt round on={startWith === "site"} onPick={() => setStartWith("site")} title="Erstes Objekt anlegen" text="Wo arbeitet dein Team? Das Objekt erscheint als Karte im Dashboard." />
                <Opt round on={startWith === "person"} onPick={() => setStartWith("person")} title="Ersten Mitarbeiter einladen" text="Die Einladung kommt per E-Mail, angemeldet wird mit einem Code." />
                <Opt round on={startWith === "import"} onPick={() => setStartWith("import")} title="Daten übernehmen" text="Aus Screenshots, Excel, PDF oder deinem Kalender. Stundello prüft alles vor dem Speichern." />
              </div>
            </>
          )}

          {step === "person" && (
            <>
              <LeadHeading strong="Wer arbeitet mit?" soft="Die Einladung kommt per E-Mail." />
              <input className="fs-input" placeholder="Name" aria-label="Name" value={personName} onChange={(e) => setPersonName(e.target.value)} autoComplete="off" autoFocus />
              <input className="fs-input" placeholder="E-Mail" aria-label="E-Mail" type="email" inputMode="email" value={personEmail} onChange={(e) => setPersonEmail(e.target.value)} autoComplete="off" />
              {error && <p role="alert" className="fs-err">{error}</p>}
            </>
          )}

          {step === "site" && (
            <>
              <LeadHeading strong="Dein erstes Objekt." soft="Wo arbeitet dein Team?" />
              <input className="fs-input" placeholder="Name, z. B. Praxis Dr. Sommer" aria-label="Objektname" value={siteName} onChange={(e) => setSiteName(e.target.value)} autoFocus />
              <AddressSearch value={address} onChange={setAddress} wrapCls="relative" className="fs-input" placeholder="Adresse (optional)" ariaLabel="Adresse" autoComplete="street-address" showPlaces={false} onPickAddress={(a) => setAddress(a.label)} />
              {error && <p role="alert" className="fs-err">{error}</p>}
            </>
          )}

          {step === "code" && (
            <>
              <LeadHeading strong="Dein Einladungs-Code." soft="Den bekommst du von deinem Admin." />
              <input
                className="fs-input uppercase tracking-[0.18em] placeholder:normal-case placeholder:tracking-normal"
                placeholder="z. B. K7P2QX"
                aria-label="Einladungs-Code"
                autoCapitalize="characters"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoFocus
              />
              {error && <p role="alert" className="fs-err">{error}</p>}
            </>
          )}

          {step === "done" && (
            <div className="fs-done">
              <WordLoader geduld size={30} />
            </div>
          )}
          <button type="submit" hidden aria-hidden tabIndex={-1} />
        </form>
      </div>

      {step !== "done" && (
        <div className="fs-bar-wrap">
          <div className="fs-bar">
            {canBack ? (
              <button type="button" onClick={back} className="fs-back">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M19 12H5M11 6l-6 6 6 6" />
                </svg>
                Zurück
              </button>
            ) : (
              <span className="mr-auto" />
            )}
            {step !== "ai" && (
              <button type="button" onClick={skip} className="fs-skip">
                Später
              </button>
            )}
            <button type="button" onClick={next} disabled={!canNext || busy} className="fs-next">
              {nextLabel}
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
