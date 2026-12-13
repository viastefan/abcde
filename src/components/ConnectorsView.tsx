"use client";

/**
 * „Verbinde deine KI" (Bündel 13): Karten für Claude, ChatGPT und
 * Muse mit echten Markenzeichen — frei stehend OHNE Kachel
 * und groß (Stefan, 15:59 Uhr): Claude-Glyphe = verifiziertes
 * Simple-Icons-Pfade (BrandLogo): Claude, OpenAI, Meta (Muse). Dazu die Schritt-
 * Anleitung (Token erzeugen → MCP-Adresse eintragen → Master-Prompt
 * einfügen), Token-Verwaltung (Klartext nur einmal), eigener
 * Anthropic-Schlüssel (BYOK, maskiert) und der Prüfsicherheits-
 * Abschnitt mit der Firmen-Garantie. Alles echt verkabelt über
 * /api/connectors.
 */
import BrandLogo from "./BrandLogo";
import { useCallback, useEffect, useState } from "react";
import { ErrorNote } from "./UiStates";

const GARANTIE_LINE =
  "Unsere Garantie: Dein Arbeitsprotokoll ist fälschungssicher — jede nachträgliche Änderung bleibt für immer sichtbar.";

type TokenInfo = {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  active: boolean;
  client?: string | null;
};
type ConnectorsData = {
  company: { id: string; name: string } | null;
  mcpUrl: string;
  tokens: TokenInfo[];
  byok: { set: boolean; hint?: string };
  aiMode: string;
  masterPrompt: string;
  masterPromptVersion: string;
};

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60";
const smallBtn =
  "rounded-full bg-fill px-4 py-2 text-[14px] font-semibold transition hover:bg-line disabled:opacity-50";

function CopyButton({ text, label = "Kopieren" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        });
      }}
      className={smallBtn}
    >
      {done ? "Kopiert ✓" : label}
    </button>
  );
}

function Steps() {
  return (
    <ol className="mt-3 flex flex-col gap-1.5 text-[14.5px] font-medium leading-[1.5] text-soft">
      <li>1. Unten ein Zugriffs-Token erzeugen und kopieren.</li>
      <li>2. In deiner KI die MCP-Adresse eintragen und das Token als Bearer-Token hinterlegen.</li>
      <li>3. Den Master-Prompt (unten) einmal in ein neues Gespräch einfügen — fertig.</li>
      <li>Claude, Codex, Muse, ChatGPT und Cursor werden erkannt. Was sie umsetzen, steht live als Bericht auf deiner Startseite.</li>
    </ol>
  );
}

export default function ConnectorsView() {
  const [data, setData] = useState<ConnectorsData | null>(null);
  const [label, setLabel] = useState("Meine KI");
  const [newToken, setNewToken] = useState<string | null>(null);
  const [byokKey, setByokKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/connectors", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setData(await res.json());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/connectors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    setBusy(false);
    const json = res ? await res.json().catch(() => null) : null;
    if (!res?.ok) {
      setError(json?.error || "Das ging gerade nicht.");
      return null;
    }
    return json;
  }

  async function createToken() {
    const json = await post({ action: "token.create", label: label.trim() || "KI-Verbindung" });
    if (json?.token) {
      setNewToken(json.token);
      setSavedNote("Token erzeugt — er wird nur jetzt vollständig gezeigt.");
      await load();
    }
  }

  async function revoke(id: string) {
    await post({ action: "token.revoke", id });
    await load();
  }

  async function saveByok() {
    const json = await post({ action: "byok.set", key: byokKey });
    if (json) {
      setByokKey("");
      setSavedNote("Schlüssel gespeichert — er bleibt auf dem Server und wird nur maskiert gezeigt.");
      await load();
    }
  }

  async function deleteByok() {
    await post({ action: "byok.delete" });
    setSavedNote("Schlüssel gelöscht.");
    await load();
  }

  if (!data) return <p className="text-sm text-faint">Lädt …</p>;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] leading-[1.5] text-soft">
        Deine eigene KI steuert Schifta live: Pläne und Aufgaben lesen und anlegen, Team-Nachrichten
        schicken, Zeiten abrufen, Kunden-Berichte erzeugen. Es gelten deine Rechte — jede Aktion der
        KI steht im Protokoll.
      </p>
      {error && <ErrorNote>{error}</ErrorNote>}
      {savedNote && <p className="text-sm font-semibold text-primary">{savedNote}</p>}

      {/* Karten der drei KIs — Logos OHNE Hintergrund-Kachel und
          größer (Stefan, 11.12.2026, 15:59 Uhr): Claude = verifizierte
          Glyphe (Original-Asset), ChatGPT = OpenAI-Zeichen,
          Muse = Meta-Zeichen (Muse ist Metas KI), jeweils frei stehend. */}
      <section className="rounded-card bg-white p-5 card-soft">
        <div className="flex items-center gap-3.5">
          <BrandLogo id="claude" size={40} label="Claude" />
          <h4 className="text-[17px] font-bold tracking-tight">Claude</h4>
        </div>
        <p className="mt-2.5 text-[14.5px] font-medium leading-[1.5] text-soft">In Claude: Einstellungen → Connectors → eigenen Connector mit der MCP-Adresse anlegen.</p>
        <Steps />
      </section>

      <section className="rounded-card bg-white p-5 card-soft">
        <div className="flex items-center gap-3.5">
          <BrandLogo id="openai" size={40} label="ChatGPT" className="text-ink" />
          <h4 className="text-[17px] font-bold tracking-tight">ChatGPT</h4>
        </div>
        <p className="mt-2.5 text-[14.5px] font-medium leading-[1.5] text-soft">In ChatGPT: Einstellungen → Apps &amp; Connectors → MCP-Server mit der Adresse unten verbinden.</p>
        <Steps />
      </section>

      <section className="rounded-card bg-white p-5 card-soft">
        <div className="flex items-center gap-3.5">
          <BrandLogo id="meta" size={40} label="Muse von Meta" />
          <h4 className="text-[17px] font-bold tracking-tight">Muse</h4>
        </div>
        <p className="mt-2.5 text-[14.5px] font-medium leading-[1.5] text-soft">In Muse: Settings → MCP → Server hinzufügen, Adresse und Token eintragen.</p>
        <Steps />
      </section>

      {/* MCP-Adresse + Token */}
      <section className="rounded-card bg-white p-5 card-soft">
        <h4 className="text-[15px] font-bold tracking-tight">Deine MCP-Adresse</h4>
        <div className="mt-2 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-xl bg-fill px-3 py-2.5 text-[14px]">{data.mcpUrl}</code>
          <CopyButton text={data.mcpUrl} />
        </div>
        {!data.company && (
          <p className="mt-3 text-sm text-soft">Tokens brauchen eine Firma — lege zuerst deine Firma an oder tritt einer bei.</p>
        )}
        {data.company && (
          <>
            <div className="mt-4 flex gap-2">
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className={inputCls}
                placeholder="Name, z. B. Mein Claude"
                aria-label="Token-Name"
              />
              <button onClick={() => void createToken()} disabled={busy} className="shrink-0 rounded-full bg-primary px-5 text-[14px] font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50">
                Token erzeugen
              </button>
            </div>
            {newToken && (
              <div className="mt-3 rounded-2xl bg-fill p-3">
                <p className="text-[14px] font-semibold">Nur jetzt sichtbar — gleich kopieren:</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="min-w-0 flex-1 break-all text-[14px]">{newToken}</code>
                  <CopyButton text={newToken} />
                </div>
              </div>
            )}
            <ul className="mt-4 flex flex-col">
              {data.tokens.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold tracking-tight">{t.label}</span>
                    <span className="block text-[14px] text-faint">
                      {t.active ? (t.client ? `Verbunden mit ${t.client}` : "Aktiv") : "Widerrufen"}, erzeugt {new Date(t.createdAt).toLocaleDateString("de-DE")}
                      {t.lastUsedAt ? `, zuletzt genutzt ${new Date(t.lastUsedAt).toLocaleDateString("de-DE")}` : ""}
                    </span>
                  </span>
                  {t.active && (
                    <button onClick={() => void revoke(t.id)} disabled={busy} className="shrink-0 text-[14px] font-semibold text-danger disabled:opacity-50">
                      Widerrufen
                    </button>
                  )}
                </li>
              ))}
              {!data.tokens.length && <li className="py-3 text-sm text-faint">Noch kein Token.</li>}
            </ul>
          </>
        )}
      </section>

      {/* Master-Prompt */}
      <section className="rounded-card bg-white p-5 card-soft">
        <div className="flex items-center justify-between gap-3">
          <h4 className="text-[15px] font-bold tracking-tight">Master-Prompt für deine KI</h4>
          <CopyButton text={data.masterPrompt} label="Prompt kopieren" />
        </div>
        <p className="mt-1 text-[14px] text-faint">Version {data.masterPromptVersion} · liegt auch als docs/master-prompt.md im Projekt.</p>
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-semibold text-primary">Prompt ansehen</summary>
          <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl bg-fill p-4 text-[14px] leading-[1.55]">{data.masterPrompt}</pre>
        </details>
      </section>

      {/* Eigener Schlüssel (BYOK) */}
      <section className="rounded-card bg-white p-5 card-soft">
        <h4 className="text-[15px] font-bold tracking-tight">Eigener Anthropic-Schlüssel</h4>
        <p className="mt-1 text-[14px] leading-[1.5] text-soft">
          Optional: Mit deinem eigenen Schlüssel arbeitet die App-KI über dein Anthropic-Konto.
          Er bleibt verschlüsselt auf dem Server, wird nie protokolliert und nur maskiert gezeigt.
        </p>
        <p className="mt-2 text-[14px] text-faint">
          Aktueller Modus:{" "}
          {data.aiMode === "eigener-schluessel"
            ? "Dein eigener Schlüssel ist aktiv."
            : data.aiMode === "projekt-schluessel"
              ? "Projekt-Schlüssel aktiv."
              : "Regel-Modus ohne KI-Schlüssel — ehrlich gekennzeichnet, kein heimliches Modell."}
        </p>
        {data.byok.set ? (
          <div className="mt-3 flex items-center gap-3">
            <code className="rounded-xl bg-fill px-3 py-2 text-[14px]">…{data.byok.hint}</code>
            <button onClick={() => void deleteByok()} disabled={busy} className="text-[14px] font-semibold text-danger disabled:opacity-50">
              Schlüssel löschen
            </button>
          </div>
        ) : (
          <div className="mt-3 flex gap-2">
            <input
              type="password"
              value={byokKey}
              onChange={(e) => setByokKey(e.target.value)}
              className={inputCls}
              placeholder="sk-ant-…"
              autoComplete="off"
              aria-label="Eigener Anthropic-API-Schlüssel"
            />
            <button onClick={() => void saveByok()} disabled={busy || byokKey.trim().length < 20} className="shrink-0 rounded-full bg-primary px-5 text-[14px] font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50">
              Speichern
            </button>
          </div>
        )}
      </section>

      {/* Prüfsicherheit + Garantie */}
      <section className="rounded-card bg-white p-5 card-soft">
        <div className="flex items-start gap-3">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-primary" aria-hidden>
            <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
          <div>
            <h4 className="text-[15px] font-bold tracking-tight">Fälschungssicher protokolliert</h4>
            <p className="mt-1 text-[14px] font-semibold leading-[1.5]">{GARANTIE_LINE}</p>
          </div>
        </div>
        <ul className="mt-3 flex flex-col gap-1.5 text-[14px] leading-[1.5] text-soft">
          <li>• Jede Schicht, Unterschrift und Änderung steht in einer Prüfsummen-Kette: Jeder Eintrag enthält die Prüfsumme des vorherigen — eine nachträgliche Änderung bricht die Kette und wird sichtbar.</li>
          <li>• Für Lohnbüro und Steuerberater: Exporte tragen einen Prüfvermerk mit Prüf-ID und sind gegen das Protokoll nachprüfbar.</li>
          <li>• Ehrlich: Die Kette beweist Manipulation, sie verhindert sie nicht. Sie ist kein amtliches Siegel und ersetzt keine Steuerberatung.</li>
          <li>• Datenweitergabe nur an die KI, die du selbst verbindest — Widerruf jederzeit per Token-Widerruf oder Schlüssel-Löschung.</li>
        </ul>
      </section>
    </div>
  );
}
