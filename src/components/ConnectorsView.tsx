"use client";

/**
 * „Verbinde deine KI" (Bündel 13): Karten für Claude, ChatGPT und
 * Muse mit echten Markenzeichen — frei stehend OHNE Kachel
 * und groß (Stefan, 15:59 Uhr): Claude-Glyphe = verifiziertes
 * Asset, OpenAI- und Cursor-Zeichen als SVG. Dazu die Schritt-
 * Anleitung (Token erzeugen → MCP-Adresse eintragen → Master-Prompt
 * einfügen), Token-Verwaltung (Klartext nur einmal), eigener
 * Anthropic-Schlüssel (BYOK, maskiert) und der Prüfsicherheits-
 * Abschnitt mit der Firmen-Garantie. Alles echt verkabelt über
 * /api/connectors.
 */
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
  "rounded-full bg-fill px-4 py-2 text-[13px] font-semibold transition hover:bg-line disabled:opacity-50";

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
          Muse = Cursor-Zeichen, jeweils frei stehend. */}
      <section className="rounded-card p-5 ring-1 ring-line">
        <div className="flex items-center gap-3.5">
          <img src="/connectors/claude-glyph.png" alt="Claude" width={44} height={44} className="shrink-0" />
          <h4 className="text-[17px] font-bold tracking-tight">Claude</h4>
        </div>
        <p className="mt-2.5 text-[14.5px] font-medium leading-[1.5] text-soft">In Claude: Einstellungen → Connectors → eigenen Connector mit der MCP-Adresse anlegen.</p>
        <Steps />
      </section>

      <section className="rounded-card p-5 ring-1 ring-line">
        <div className="flex items-center gap-3.5">
          <svg width="42" height="42" viewBox="0 0 24 24" fill="currentColor" className="shrink-0 text-ink" role="img" aria-label="ChatGPT">
            <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
          </svg>
          <h4 className="text-[17px] font-bold tracking-tight">ChatGPT</h4>
        </div>
        <p className="mt-2.5 text-[14.5px] font-medium leading-[1.5] text-soft">In ChatGPT: Einstellungen → Apps &amp; Connectors → MCP-Server mit der Adresse unten verbinden.</p>
        <Steps />
      </section>

      <section className="rounded-card p-5 ring-1 ring-line">
        <div className="flex items-center gap-3.5">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="currentColor" className="shrink-0 text-ink" role="img" aria-label="Muse">
            <path d="M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23" />
          </svg>
          <h4 className="text-[17px] font-bold tracking-tight">Muse</h4>
        </div>
        <p className="mt-2.5 text-[14.5px] font-medium leading-[1.5] text-soft">In Muse: Settings → MCP → Server hinzufügen, Adresse und Token eintragen.</p>
        <Steps />
      </section>

      {/* MCP-Adresse + Token */}
      <section className="rounded-card p-5 ring-1 ring-line">
        <h4 className="text-[15px] font-bold tracking-tight">Deine MCP-Adresse</h4>
        <div className="mt-2 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-xl bg-fill px-3 py-2.5 text-[13px]">{data.mcpUrl}</code>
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
                <p className="text-[13px] font-semibold">Nur jetzt sichtbar — gleich kopieren:</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="min-w-0 flex-1 break-all text-[12px]">{newToken}</code>
                  <CopyButton text={newToken} />
                </div>
              </div>
            )}
            <ul className="mt-4 flex flex-col divide-y divide-divider">
              {data.tokens.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold tracking-tight">{t.label}</span>
                    <span className="block text-[12px] text-faint">
                      {t.active ? "Aktiv" : "Widerrufen"} · erzeugt {new Date(t.createdAt).toLocaleDateString("de-DE")}
                      {t.lastUsedAt ? ` · zuletzt genutzt ${new Date(t.lastUsedAt).toLocaleDateString("de-DE")}` : ""}
                    </span>
                  </span>
                  {t.active && (
                    <button onClick={() => void revoke(t.id)} disabled={busy} className="shrink-0 text-[13px] font-semibold text-danger disabled:opacity-50">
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
      <section className="rounded-card p-5 ring-1 ring-line">
        <div className="flex items-center justify-between gap-3">
          <h4 className="text-[15px] font-bold tracking-tight">Master-Prompt für deine KI</h4>
          <CopyButton text={data.masterPrompt} label="Prompt kopieren" />
        </div>
        <p className="mt-1 text-[13px] text-faint">Version {data.masterPromptVersion} · liegt auch als docs/master-prompt.md im Projekt.</p>
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-semibold text-primary">Prompt ansehen</summary>
          <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl bg-fill p-4 text-[12.5px] leading-[1.55]">{data.masterPrompt}</pre>
        </details>
      </section>

      {/* Eigener Schlüssel (BYOK) */}
      <section className="rounded-card p-5 ring-1 ring-line">
        <h4 className="text-[15px] font-bold tracking-tight">Eigener Anthropic-Schlüssel</h4>
        <p className="mt-1 text-[14px] leading-[1.5] text-soft">
          Optional: Mit deinem eigenen Schlüssel arbeitet die App-KI über dein Anthropic-Konto.
          Er bleibt verschlüsselt auf dem Server, wird nie protokolliert und nur maskiert gezeigt.
        </p>
        <p className="mt-2 text-[13px] text-faint">
          Aktueller Modus:{" "}
          {data.aiMode === "eigener-schluessel"
            ? "Dein eigener Schlüssel ist aktiv."
            : data.aiMode === "projekt-schluessel"
              ? "Projekt-Schlüssel aktiv."
              : "Regel-Modus ohne KI-Schlüssel — ehrlich gekennzeichnet, kein heimliches Modell."}
        </p>
        {data.byok.set ? (
          <div className="mt-3 flex items-center gap-3">
            <code className="rounded-xl bg-fill px-3 py-2 text-[13px]">…{data.byok.hint}</code>
            <button onClick={() => void deleteByok()} disabled={busy} className="text-[13px] font-semibold text-danger disabled:opacity-50">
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
      <section className="rounded-card p-5 ring-1 ring-line">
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
