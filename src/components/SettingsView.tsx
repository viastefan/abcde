"use client";

/**
 * Einstellungen (Bündel 10 — besser als Pland): Profil (Foto/Name),
 * Datenschutz (eigene Seite: was gespeichert wird, Standort nur beim
 * Starten, Daten-Export + Konto-Löschung), Lizenzen (aus den echten
 * Abhängigkeiten generiert), Sprache (Deutsch fest, Struktur steht),
 * Cache löschen (lokale Daten zurücksetzen, mit Bestätigung) und
 * Abmelden. Textarm, ruhig, eine Ebene pro Thema.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { LOCALES } from "@/lib/i18n";
import { LICENSES } from "@/lib/licenses-data";
import { TARIFE, preisLabelFuer, tarifIdOf, type TarifId } from "@/lib/tarif";
import { getThemeMode, setThemeMode, type ThemeMode } from "@/lib/theme";
import { setDetailBack } from "@/lib/detail-nav";
import Avatar from "./Avatar";
import ImageEditor from "./ImageEditor";
import ConnectorsView from "./ConnectorsView";
import LocationConsentPanel from "./LocationConsentPanel";
import PushPanel from "./PushPanel";
// SettingsAiInput ist geparkt (Stefan, 12.12.2026): Das KI-Feld
// unten in den Einstellungen wird nicht mehr angezeigt.
import { ErrorNote } from "./UiStates";

type Panel = "main" | "profil" | "datenschutz" | "lizenzen" | "sprache" | "konnektoren" | "geraete" | "tarif" | "erscheinungsbild" | "standort" | "benachrichtigungen";

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60";
const labelCls = "mb-1.5 block text-[13px] font-semibold text-soft";

type PrivacyInfo = {
  account: { name: string; email: string; createdAt: string };
  counts: { shifts: number; tasks: number; notifications: number };
  isCompanyOwner: boolean;
  storage: string;
} | null;

function Row({
  title,
  value,
  onClick,
  danger,
}: {
  title: string;
  value?: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-3 py-4 text-left transition hover:opacity-70"
    >
      <span className={`min-w-0 flex-1 text-[16px] font-semibold tracking-tight ${danger ? "text-danger" : ""}`}>
        {title}
      </span>
      {/* Werte rechts (Stefan, 12.12.2026, 11:16 Uhr): waren zu
          dünn/klein/blass — jetzt 15 px, semibold, text-soft statt
          text-faint: kräftiger und besser lesbar, passend zu den
          Titeln links (16 px semibold). */}
      {value && <span className="shrink-0 truncate text-[15px] font-semibold text-soft">{value}</span>}
      {onClick && (
        <span className="shrink-0 text-faint" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </span>
      )}
    </button>
  );
}

function BackButton({ onClick, title }: { onClick: () => void; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={onClick}
        className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ring-line transition hover:bg-fill lg:flex"
        aria-label="Zurück zu den Einstellungen"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <h3 className="text-section font-bold tracking-tight">{title}</h3>
    </div>
  );
}

export default function SettingsView({
  userName,
  userEmail,
  onLogout,
  layout = "sheet",
}: {
  userName: string;
  userEmail: string;
  onLogout: () => void;
  /**
   * "page" (Desktop-Bereich): Karten-Grid in sinnvoller Maximalbreite,
   * zentriert — Spalten nach Inhalt, Karten einer Reihe gleich hoch.
   * "sheet" (Standard): gestapelte Liste wie bisher (Mobil/Sheet).
   */
  layout?: "page" | "sheet";
}) {
  const [panel, setPanel] = useState<Panel>("main");
  // Panel-Wunsch von aussen (Willkommens-Sheet „Verbinden", Stefan,
  // 12.12.2026, 11:57 Uhr): Die Shell legt ihn in die sessionStorage,
  // hier wird er EINMAL gelesen und das Panel direkt geöffnet.
  useEffect(() => {
    try {
      const want = sessionStorage.getItem("schifta:settings-panel");
      if (want) {
        sessionStorage.removeItem("schifta:settings-panel");
        setPanel(want as Panel);
      }
    } catch {
      /* ignorieren */
    }
  }, []);

  // Detail-Navigation (Stefan, 20:42 Uhr): In einem Panel sitzt der
  // Zurück-Button oben in der Kopfzeile anstelle des Profilbilds.
  useEffect(() => {
    if (panel !== "main") setDetailBack(() => setPanel("main"));
    else setDetailBack(null);
    return () => setDetailBack(null);
  }, [panel]);
  // Erscheinungsbild (Hell/Dunkel/System) — gespeichert pro Gerät,
  // gilt sofort appweit (lib/theme.ts).
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  useEffect(() => {
    setThemeModeState(getThemeMode());
  }, []);
  const [liveOptIn, setLiveOptIn] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d?.me) setLiveOptIn(Boolean(d.me.liveLocationOptIn)); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const toggleLive = (next: boolean) => {
    setLiveOptIn(next);
    void fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ liveLocationOptIn: next }),
    }).catch(() => undefined);
  };
  const [profile, setProfile] = useState<{ name: string; avatarUrl?: string } | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [privacy, setPrivacy] = useState<PrivacyInfo>(null);
  const [deviceSessions, setDeviceSessions] = useState<
    { sid: string; device: string; createdAt: string; lastSeenAt: string; current: boolean }[] | null
  >(null);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [cacheState, setCacheState] = useState<"idle" | "confirm" | "done">("idle");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadProfile = useCallback(async () => {
    const res = await fetch("/api/profile", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setProfile({ name: data.me.name, avatarUrl: data.me.avatarUrl });
      setName(data.me.name);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const loadSessions = useCallback(async () => {
    const res = await fetch("/api/auth/sessions", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setDeviceSessions((await res.json()).sessions || []);
  }, []);

  useEffect(() => {
    if (panel === "geraete") void loadSessions();
  }, [panel, loadSessions]);

  async function revokeSession(sid: string) {
    await fetch("/api/auth/sessions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sid }),
    }).catch(() => null);
    void loadSessions();
  }

  async function revokeOthers() {
    await fetch("/api/auth/sessions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ others: true }),
    }).catch(() => null);
    void loadSessions();
  }

  useEffect(() => {
    if (panel !== "datenschutz") return;
    void (async () => {
      const res = await fetch("/api/privacy", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setPrivacy(await res.json());
    })();
  }, [panel]);

  async function saveName() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError("Speichern ging nicht.");
      return;
    }
    setSaved(true);
    setTimeout(() => window.location.reload(), 600);
  }

  /* Profilfoto (Stefan, 20:39 Uhr + Bild-Editor 23:50 Uhr): Datei
     wird zuerst im Editor zugeschnitten (Zoom + Position), dann
     OPTIMISTISCH hochgeladen — bei Fehler Rückbau + Meldung. */
  const [avatarEditFile, setAvatarEditFile] = useState<File | null>(null);

  function pickAvatar(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Bitte ein Bild auswählen.");
      return;
    }
    if (file.size > 2_100_000) {
      setError("Das Bild ist zu groß (max. 2 MB).");
      return;
    }
    setError(null);
    setAvatarEditFile(file);
  }

  async function uploadAvatar(dataUrl: string) {
    const previous = profile;
    setProfile((p) => (p ? { ...p, avatarUrl: dataUrl } : p));
    setBusy(true);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatar: dataUrl }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setProfile(previous);
      setError((res && (await res.json().catch(() => null))?.error) || "Foto ging nicht.");
      return;
    }
    const d = await res.json().catch(() => null);
    if (d?.me?.avatarUrl) setProfile((p) => (p ? { ...p, avatarUrl: d.me.avatarUrl } : p));
    window.dispatchEvent(new CustomEvent("schifta:profile-changed"));
  }

  async function removeAvatar() {
    if (!profile?.avatarUrl || busy) return;
    const previous = profile;
    setProfile((p) => (p ? { ...p, avatarUrl: undefined } : p));
    setBusy(true);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatar: null }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setProfile(previous);
      setError("Entfernen ging nicht — bitte erneut versuchen.");
      return;
    }
    window.dispatchEvent(new CustomEvent("schifta:profile-changed"));
  }

  async function exportData() {
    const res = await fetch("/api/privacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "export" }),
    }).catch(() => null);
    if (!res?.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "schifta-meine-daten.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function deleteAccount() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/privacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "deleteAccount", confirm: deleteConfirm }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError((res && (await res.json().catch(() => null))?.error) || "Löschen ging nicht.");
      return;
    }
    window.location.href = "/";
  }

  /** Cache löschen: lokale App-Daten (Browser-Speicher + Caches) zurücksetzen. */
  async function clearCache() {
    try {
      localStorage.clear();
      sessionStorage.clear();
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      /* Speicher nicht verfügbar — trotzdem als erledigt zeigen. */
    }
    setCacheState("done");
  }

  if (panel === "profil") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Profil" />
        {/* Profilbild-Karte nach Festag-Vorbild: Vorschau links,
            Aktionen daneben (Hochladen/Ersetzen + Entfernen),
            darunter die ehrliche Format-Zeile. */}
        <div className="mt-6 rounded-card bg-white p-5 card-soft">
          <div className="flex items-center gap-4">
            <Avatar name={profile?.name || userName} email={userEmail} avatarUrl={profile?.avatarUrl} size={88} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    pickAvatar(e.target.files?.[0]);
                    e.currentTarget.value = "";
                  }}
                />
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                  className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary/85 disabled:opacity-50"
                >
                  {busy ? "Lädt …" : profile?.avatarUrl ? "Bild ersetzen" : "Bild hochladen"}
                </button>
                {profile?.avatarUrl && (
                  <button
                    onClick={() => void removeAvatar()}
                    disabled={busy}
                    className="rounded-full bg-fill px-4 py-2 text-sm font-semibold text-danger transition hover:bg-danger/10 disabled:opacity-50"
                  >
                    Entfernen
                  </button>
                )}
              </div>
              <p className="mt-2.5 text-[13px] font-medium leading-snug text-soft">
                PNG, JPG oder WebP, bis 2 MB. Ohne Bild zeigen wir ruhig deine Initialen.
              </p>
            </div>
          </div>
        </div>
        <ImageEditor
          open={avatarEditFile !== null}
          file={avatarEditFile}
          title="Profilbild zuschneiden"
          onClose={() => setAvatarEditFile(null)}
          onDone={(dataUrl) => {
            setAvatarEditFile(null);
            void uploadAvatar(dataUrl);
          }}
        />
        <div className="mt-6">
          <label className={labelCls} htmlFor="st-name">Name</label>
          <input id="st-name" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
        </div>
        <p className="mt-3 text-sm text-faint">{userEmail}</p>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button
          onClick={() => void saveName()}
          disabled={busy || !name.trim() || name.trim() === profile?.name}
          className="mt-5 w-full rounded-full bg-primary py-3.5 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
        >
          {saved ? "Gespeichert ✓" : busy ? "Speichert …" : "Speichern"}
        </button>
      </div>
    );
  }

  if (panel === "datenschutz") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Datenschutz" />
        <ul className="mt-6 flex flex-col gap-2.5 rounded-card bg-white p-5 text-[15px] leading-[1.5] text-soft card-soft">
          <li>• Arbeitszeiten, Pausen und Fahrten — für deinen Stundenzettel.</li>
          <li>• Standort nur im Moment des Schichtstarts, nie im Hintergrund.</li>
          <li>• Live-Standort nur mit beidem: Freigabe deines Admins und deinem eigenen Opt-in — und nur, solange deine Schicht läuft. Beim Schicht beenden endet er von selbst.</li>
          <li>• Fotos nur in Rundgängen und der Session-Story.</li>
          <li>• Keine Werbung, kein Verkauf deiner Daten.</li>
          <li>• KI-Verbindung nur, wenn du sie selbst aktivierst: Deine verbundene KI (z. B. Claude) sieht dann Pläne, Aufgaben und Zeiten deiner Firma — Widerruf jederzeit in „Verbinde deine KI".</li>
          <li>• Fälschungssicher protokolliert: Jede Schicht und Änderung steht in einer Prüfsummen-Kette — nachträgliche Änderungen bleiben sichtbar.</li>
        </ul>
        {privacy && (
          <section className="mt-6 rounded-card bg-white p-5 card-soft">
            <h4 className="text-[15px] font-bold tracking-tight">Über dich gespeichert</h4>
            <dl className="mt-3 flex flex-col gap-1.5 text-[15px] tabular-nums">
              <div className="flex justify-between"><dt className="text-soft">Schichten</dt><dd className="font-semibold">{privacy.counts.shifts}</dd></div>
              <div className="flex justify-between"><dt className="text-soft">Aufgaben</dt><dd className="font-semibold">{privacy.counts.tasks}</dd></div>
              <div className="flex justify-between"><dt className="text-soft">Hinweise</dt><dd className="font-semibold">{privacy.counts.notifications}</dd></div>
            </dl>
          </section>
        )}
        <button
          onClick={() => void exportData()}
          className="mt-6 w-full rounded-full bg-fill py-3.5 text-base font-semibold transition hover:bg-line"
        >
          Meine Daten herunterladen
        </button>
        <section className="mt-8 rounded-card bg-danger/5 p-5 card-soft">
          <h4 className="text-[15px] font-bold tracking-tight text-danger">Konto löschen</h4>
          {privacy?.isCompanyOwner ? (
            <p className="mt-2 text-sm leading-[1.5] text-soft">
              Dein Konto trägt deine Firma — Löschen geht erst nach der Firmen-Auflösung.
            </p>
          ) : (
            <>
              <p className="mt-2 text-sm text-soft">E-Mail zur Bestätigung eingeben:</p>
              <input
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder={userEmail}
                autoCapitalize="none"
                className={`${inputCls} mt-3`}
                aria-label="E-Mail zur Bestätigung"
              />
              {error && <ErrorNote>{error}</ErrorNote>}
              <button
                onClick={() => void deleteAccount()}
                disabled={busy || deleteConfirm.trim().toLowerCase() !== userEmail.toLowerCase()}
                className="mt-4 w-full rounded-full bg-danger py-3 text-base font-semibold text-white transition disabled:opacity-40"
              >
                Endgültig löschen
              </button>
            </>
          )}
        </section>
      </div>
    );
  }

  if (panel === "standort") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Standort-Freigabe" />
        <LocationConsentPanel userEmail={userEmail} />
      </div>
    );
  }

  if (panel === "benachrichtigungen") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Benachrichtigungen" />
        <div className="mt-6">
          <PushPanel />
        </div>
      </div>
    );
  }

  if (panel === "konnektoren") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Verbinde deine KI" />
        <div className="mt-6">
          <ConnectorsView />
        </div>
      </div>
    );
  }

  if (panel === "lizenzen") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Lizenzen" />
        <ul className="mt-6 flex flex-col rounded-card bg-white px-5 py-1 card-soft">
          {LICENSES.map((l, i) => (
            <li key={l.name} className={`flex items-baseline gap-3 py-3.5 ${i > 0 ? "" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold tracking-tight">{l.name}</span>
                {l.author && <span className="block truncate text-[13px] text-faint">{l.author}</span>}
              </span>
              <span className="shrink-0 text-[13px] tabular-nums text-faint">{l.version}</span>
              <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[11px] font-semibold text-soft">{l.license}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] text-faint">React und Next.js laufen als Framework mit (MIT).</p>
      </div>
    );
  }

  if (panel === "tarif") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Preise" />
        <TarifPanel />
        <LifecyclePanel userEmail={userEmail} onLogout={onLogout} />
      </div>
    );
  }

  if (panel === "erscheinungsbild") {
    const options: { id: ThemeMode; label: string; hint: string }[] = [
      { id: "hell", label: "Hell", hint: "Immer hell — wie bisher." },
      { id: "dunkel", label: "Dunkel", hint: "Immer dunkel, ruhig und kontraststark." },
      { id: "system", label: "System", hint: "Folgt der Einstellung deines Geräts." },
    ];
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Erscheinungsbild" />
        <ul className="mt-6 flex flex-col rounded-card bg-white px-5 py-1 card-soft">
          {options.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => {
                  setThemeMode(o.id);
                  setThemeModeState(o.id);
                }}
                className="flex w-full items-center gap-3 py-4 text-left"
                aria-pressed={themeMode === o.id}
              >
                <span className="flex-1">
                  <span className="block text-[16px] font-semibold tracking-tight">{o.label}</span>
                  <span className="block text-[13.5px] font-medium text-soft">{o.hint}</span>
                </span>
                {themeMode === o.id && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white" aria-label="Aktiv">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M4 12.5l5 5L20 6.5" />
                    </svg>
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm font-medium text-soft">
          Die Wahl wird auf diesem Gerät gespeichert und gilt sofort — in der App und auf der Website.
        </p>
      </div>
    );
  }

  if (panel === "geraete") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Geräte & Sitzungen" />
        <p className="mt-4 text-[14.5px] leading-snug text-soft">
          Du bleibst auf deinen Geräten angemeldet. Meldest du ein Gerät hier ab, ist es
          beim nächsten Öffnen ausgeloggt.
        </p>
        <ul className="mt-5 flex flex-col gap-2.5">
          {(deviceSessions || []).map((s2) => (
            <li key={s2.sid} className="flex items-center gap-3 rounded-card bg-white p-4 card-soft">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[15.5px] font-bold tracking-tight">
                  {s2.device}
                  {s2.current && (
                    <span className="rounded-full bg-primary-faint px-2 py-0.5 text-[11.5px] font-bold text-primary">
                      Dieses Gerät
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-[13px] font-medium text-soft">
                  Zuletzt aktiv:{" "}
                  {new Date(s2.lastSeenAt).toLocaleDateString("de-DE", { day: "numeric", month: "short" })},{" "}
                  {new Date(s2.lastSeenAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr
                </span>
              </span>
              {!s2.current && (
                <button
                  type="button"
                  onClick={() => void revokeSession(s2.sid)}
                  className="shrink-0 rounded-full bg-fill px-4 py-2 text-[13.5px] font-semibold text-danger transition hover:bg-danger/10"
                >
                  Abmelden
                </button>
              )}
            </li>
          ))}
          {deviceSessions === null && <li className="text-sm text-soft">Einen Moment …</li>}
          {deviceSessions !== null && deviceSessions.length === 0 && (
            <li className="text-sm text-soft">Keine gespeicherten Sitzungen.</li>
          )}
        </ul>
        {deviceSessions && deviceSessions.length > 1 && (
          <button
            type="button"
            onClick={() => void revokeOthers()}
            className="mt-5 w-full rounded-full bg-fill py-3 text-[14.5px] font-semibold text-danger transition hover:bg-danger/10"
          >
            Alle anderen Geräte abmelden
          </button>
        )}
      </div>
    );
  }

  if (panel === "sprache") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton onClick={() => setPanel("main")} title="Sprache" />
        <ul className="mt-6 flex flex-col rounded-card bg-white px-5 py-1 card-soft">
          {LOCALES.map((l) => (
            <li key={l.id} className="flex items-center gap-3 py-4">
              <span className="flex-1 text-[16px] font-semibold tracking-tight">{l.label}</span>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white" aria-label="Aktiv">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 12.5l5 5L20 6.5" />
                </svg>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-faint">Weitere Sprachen folgen.</p>
      </div>
    );
  }

  const page = layout === "page";
  const cardLi = page ? "h-full rounded-card bg-white p-2 card-soft" : "";
  return (
    // Skalierung nach unten (Stefan, 12.12.2026, 11:15 Uhr): Im
    // Sheet ist die Ansicht eine Flex-Spalte über die volle Höhe —
    // der Schluss-Block (App + Abmelden) sitzt per mt-auto sauber
    // am unteren Ende statt gedrängt am Inhalt zu kleben, dazu
    // grosszügiger Boden-Abstand (pb-10) statt knapper Kante.
    <div className={page ? "mx-auto w-full max-w-5xl" : "flex min-h-full flex-col pb-10"}>
      {/* Profil-Kopf: Foto/Initialen + Name + E-Mail */}
      <div className="flex items-center gap-3.5">
        <Avatar name={profile?.name || userName} email={userEmail} avatarUrl={profile?.avatarUrl} size={56} />
        <div className="min-w-0">
          <p className="truncate text-[17px] font-bold tracking-tight">{profile?.name || userName}</p>
          <p className="truncate text-sm font-medium text-soft">{userEmail}</p>
        </div>
      </div>

      <ul className={page ? "mt-8 grid auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-3" : "mt-6 flex flex-col"}>
        <li className={cardLi}><Row title="Profil" value="Foto & Name" onClick={() => setPanel("profil")} /></li>
        <li className={cardLi}><Row title="Preise" value="Free / Team / Ultra" onClick={() => setPanel("tarif")} />
        {/* Docs-Zugang (Stefan, 20:30 Uhr): Die Schifta-Docs auf der
            Website — aufgebaut wie die Festag-Docs. */}
        <a
          href="/docs"
          className="flex w-full items-center gap-3 py-4 text-left transition hover:opacity-70"
        >
          <span className="min-w-0 flex-1 text-[16px] font-semibold tracking-tight">Docs & Hilfe</span>
          <span className="shrink-0 truncate text-[15px] font-semibold text-soft">Anleitungen</span>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-faint">
            <path d="M7 17L17 7M9 7h8v8" />
          </svg>
        </a></li>
        <li className={cardLi}><Row title="Erscheinungsbild" value="Hell · Dunkel · System" onClick={() => setPanel("erscheinungsbild")} /></li>
        <li className={cardLi}><Row title="Verbinde deine KI" value="Claude · ChatGPT · Muse" onClick={() => setPanel("konnektoren")} /></li>
        <li className={cardLi}><Row title="Standort-Freigabe" value="Admin-Genehmigung" onClick={() => setPanel("standort")} /></li>
        <li className={cardLi}><Row title="Benachrichtigungen" value="Push · Ruhezeiten" onClick={() => setPanel("benachrichtigungen")} /></li>
        <li className={cardLi}><Row title="Datenschutz" onClick={() => setPanel("datenschutz")} /></li>
        <li className={cardLi}><Row title="Geräte & Sitzungen" value="Angemeldet bleiben" onClick={() => setPanel("geraete")} /></li>
        <li className={cardLi}><Row title="Einführung ansehen" value="Die App-Tour" onClick={() => window.dispatchEvent(new CustomEvent("schifta:open-onboarding"))} /></li>
        <li className={cardLi}>
          <div className="flex items-center justify-between gap-3 py-3.5">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold tracking-tight">Live-Standort während der Schicht</p>
              <p className="text-[13px] text-faint">Nur im Einsatz + mit Admin-Freigabe (siehe „Standort-Freigabe").</p>
            </div>
            <button
              role="switch"
              aria-checked={liveOptIn}
              aria-label="Live-Standort während der Schicht teilen"
              onClick={() => toggleLive(!liveOptIn)}
              className={`relative h-8 w-[52px] shrink-0 rounded-full transition ${liveOptIn ? "bg-live" : "bg-line"}`}
            >
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${liveOptIn ? "left-6" : "left-1"}`} />
            </button>
          </div>
        </li>
        <li className={cardLi}><Row title="Sprache" value="Deutsch" onClick={() => setPanel("sprache")} /></li>
        <li className={cardLi}><Row title="Lizenzen" onClick={() => setPanel("lizenzen")} /></li>
      </ul>

      <div className="mt-auto">
      <h4 className="mt-8 text-[13px] font-bold uppercase tracking-[0.02em] text-faint">App</h4>
      {cacheState === "confirm" ? (
        <div className="mt-2 rounded-card bg-white p-5 card-soft">
          <p className="text-[15px] font-semibold tracking-tight">Lokale Daten löschen?</p>
          <p className="mt-1 text-sm text-soft">Nur dieses Gerät — deine Zeiten bleiben gespeichert.</p>
          <div className="mt-4 flex gap-2">
            <button onClick={() => setCacheState("idle")} className="flex-1 rounded-full bg-fill py-2.5 text-sm font-semibold transition hover:bg-line">
              Abbrechen
            </button>
            <button onClick={() => void clearCache()} className="flex-1 rounded-full bg-danger py-2.5 text-sm font-semibold text-white">
              Löschen
            </button>
          </div>
        </div>
      ) : (
        <ul className="mt-1 flex flex-col">
          <li>
            <Row
              title={cacheState === "done" ? "Cache gelöscht ✓" : "Cache löschen"}
              onClick={cacheState === "done" ? undefined : () => setCacheState("confirm")}
            />
          </li>
        </ul>
      )}

      <button
        onClick={onLogout}
        className="mt-8 w-full rounded-full bg-fill py-3.5 text-base font-semibold text-danger transition hover:bg-danger/10"
      >
        Abmelden
      </button>

      {/* KI-Eingabefeld unten ist RAUS (Stefan, 12.12.2026,
          11:15 Uhr): Das Feld am unteren Rand der Einstellungen
          entfällt — die Komponente SettingsAiInput bleibt geparkt
          im Code (wie der AiComposer), wird hier aber nicht mehr
          angezeigt. Die Einstellungen enden sauber mit „Abmelden". */}
      </div>
    </div>
  );
}

/**
 * Tarif-Bereich der Einstellungen (Stefan, 11.12.2026): aktueller
 * Tarif groß, Team als Upgrade-Fläche, Wechsel Ende-zu-Ende über
 * PATCH /api/company/tarif. Der Preis steht in EINER Config-Zeile
 * (TEAM_PREIS_EUR_PRO_PERSON in lib/tarif.ts) — solange er nicht
 * gesetzt ist, zeigt die Fläche ehrlich „Preis folgt" und es wird
 * nichts abgebucht. Nur der Inhaber kann wechseln.
 */
function TarifPanel() {
  const [stand, setStand] = useState<{ tarif: TarifId; tarifSeit?: string; isOwner: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    if (d?.company) {
      setStand({
        tarif: tarifIdOf(d.company),
        tarifSeit: d.company.tarifSeit,
        isOwner: Boolean(d.isOwner),
      });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function wechseln(ziel: TarifId) {
    setBusy(true);
    setNote("");
    const res = await fetch("/api/company/tarif", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tarif: ziel }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (res?.ok) {
      setNote(
        ziel === "free"
          ? "Zurück auf Free. Deine Daten bleiben alle erhalten."
          : `${TARIFE[ziel].name} ist aktiv — alles freigeschaltet. Viel Spaß!`,
      );
      void load();
    } else {
      setNote(d?.error || "Das hat nicht geklappt — bitte erneut versuchen.");
    }
  }

  if (!stand) {
    return <p className="py-10 text-center text-[14.5px] font-medium text-soft">Dein Tarif lädt …</p>;
  }
  const aktuell = TARIFE[stand.tarif];
  const stufe: Record<TarifId, number> = { free: 0, team: 1, ultra: 2 };
  const upgrades = (Object.keys(TARIFE) as TarifId[]).filter((id) => stufe[id] > stufe[stand.tarif]);
  return (
    <div className="mt-5">
      {/* Aktueller Tarif — groß und deutlich */}
      <section className="rounded-card bg-primary-faint p-5 ring-1 ring-primary/20">
        <p className="text-[12px] font-bold uppercase tracking-[0.02em] text-primary">Aktueller Tarif</p>
        <h3 className="mt-1 text-[26px] font-bold leading-[1.05] tracking-tight">Schifta {aktuell.name}</h3>
        <p className="mt-1 text-[14.5px] font-medium text-soft">
          {stand.tarif !== "free"
            ? `Aktiv${stand.tarifSeit ? ` seit ${new Date(stand.tarifSeit).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}` : ""} · ${preisLabelFuer(stand.tarif)}`
            : "Kostenlos — kein Ablauf, keine Kündigung nötig."}
        </p>
        <ul className="mt-3.5 flex flex-col gap-1.5">
          {aktuell.features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-[14.5px] font-medium leading-snug">
              <span aria-hidden className="mt-0.5 font-bold text-primary">✓</span>
              {f}
            </li>
          ))}
        </ul>
      </section>

      {/* Upgrade-Flächen für alle höheren Tarife */}
      {upgrades.map((id) => {
        const ziel = TARIFE[id];
        return (
          <section key={id} className="mt-4 rounded-card bg-primary p-5 text-white">
            <p className="text-[12px] font-bold uppercase tracking-[0.02em] text-white/70">Upgrade</p>
            <h3 className="mt-1 text-[24px] font-bold leading-[1.08] tracking-tight">Schifta {ziel.name}</h3>
            <p className="mt-1 text-[15px] font-semibold text-white/90">{preisLabelFuer(id)}</p>
            <ul className="mt-3.5 flex flex-col gap-1.5">
              {ziel.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-[14.5px] font-medium leading-snug text-white/95">
                  <span aria-hidden className="mt-0.5 font-bold">✓</span>
                  {f}
                </li>
              ))}
            </ul>
            {stand.isOwner ? (
              <button
                type="button"
                onClick={() => void wechseln(id)}
                disabled={busy}
                className="mt-4 w-full rounded-full bg-white py-3 text-[15px] font-bold text-primary transition hover:bg-white/85 disabled:opacity-50"
              >
                {busy ? "Einen Moment …" : `${ziel.name} aktivieren`}
              </button>
            ) : (
              <p className="mt-4 text-[13.5px] font-medium text-white/80">
                Das Upgrade aktiviert dein Admin — sprich ihn einfach an.
              </p>
            )}
            <p className="mt-3 text-[12.5px] font-medium leading-snug text-white/65">
              Ehrlich: Solange der Preis noch nicht feststeht, wird nichts abgebucht —
              {` ${ziel.name} läuft bis dahin ohne Abrechnung.`}
            </p>
          </section>
        );
      })}

      {stand.tarif !== "free" && stand.isOwner && (
        <button
          type="button"
          onClick={() => void wechseln("free")}
          disabled={busy}
          className="mt-4 w-full rounded-full bg-fill py-3 text-[14.5px] font-semibold text-soft transition hover:bg-line disabled:opacity-50"
        >
          Zu Free wechseln
        </button>
      )}
      {note && <p className="mt-3 rounded-2xl bg-secondary-soft px-4 py-3 text-[14px] font-medium">{note}</p>}
    </div>
  );
}

/**
 * Verwaltung & Recht (Stefan, 23:24 Uhr): Austritt, Entfernen durch
 * den Admin, Abo-Kündigung — jeder Schritt mit Sicherheitsabfrage und
 * Eintrag im fälschungssicheren Protokoll (Hash-Kette). Zeiten und
 * Protokolle werden NIE gelöscht, nur Zugänge beendet bzw. Projekte
 * archiviert — so bleibt die Aufbewahrung gewahrt.
 */
function LifecyclePanel({ userEmail, onLogout }: { userEmail: string; onLogout: () => void }) {
  type Member = { name: string; email: string; memberRole: string };
  const [stand, setStand] = useState<{
    companyName: string;
    isOwner: boolean;
    members: Member[];
    cancelledAt?: string;
    cancelEffectiveAt?: string;
  } | null>(null);
  const [confirm, setConfirm] = useState<"" | "leave" | "cancel" | `remove:${string}`>("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    if (d?.company) {
      setStand({
        companyName: d.company.name,
        isOwner: Boolean(d.isOwner),
        members: (d.members || []) as Member[],
        cancelledAt: d.company.cancelledAt,
        cancelEffectiveAt: d.company.cancelEffectiveAt,
      });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(action: string, extra?: Record<string, unknown>) {
    setBusy(true);
    setNote("");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    setConfirm("");
    if (res?.ok) {
      if (action === "leave") {
        setNote("Du bist ausgetreten. Deine Zeiten bleiben bei der Firma dokumentiert.");
        window.dispatchEvent(new Event("schifta:company-changed"));
        setTimeout(onLogout, 1200);
        return;
      }
      setNote(
        action === "cancel"
          ? `Gekündigt — wirksam zum ${d?.effectiveAt ? new Date(d.effectiveAt).toLocaleDateString("de-DE") : "Monatsende"}. Alle Daten bleiben erhalten.`
          : action === "cancel.undo"
            ? "Kündigung zurückgenommen."
            : "Erledigt — im Protokoll festgehalten.",
      );
      void load();
    } else {
      setNote(d?.error || "Das hat nicht geklappt — bitte erneut versuchen.");
    }
  }

  if (!stand) return null;
  const others = stand.members.filter((m) => m.email.toLowerCase() !== userEmail.toLowerCase());
  const dangerBtn =
    "w-full rounded-full bg-fill py-3 text-[14.5px] font-semibold text-danger transition hover:bg-line disabled:opacity-50";
  const confirmBox = "mt-3 rounded-2xl bg-danger/10 px-4 py-3.5";
  const confirmBtn =
    "rounded-full bg-danger px-4 py-2 text-[13.5px] font-bold text-white transition disabled:opacity-50";
  const cancelBtn = "rounded-full bg-white/70 px-4 py-2 text-[13.5px] font-semibold text-soft";

  return (
    <section className="mt-6 rounded-card bg-white p-5 card-soft">
      <h3 className="text-[17px] font-bold tracking-[-0.01em]">Verwaltung &amp; Recht</h3>
      <p className="mt-1 text-[13.5px] font-medium leading-snug text-soft">
        Jeder Schritt wird im fälschungssicheren Protokoll festgehalten (wer, wann, was).
        Zeiten und Protokolle werden nie gelöscht — nur Zugänge beendet.
      </p>

      {stand.isOwner && others.length > 0 && (
        <div className="mt-4">
          <p className="text-[13px] font-bold uppercase tracking-[0.02em] text-faint">Mitglieder entfernen</p>
          <ul className="mt-2 flex flex-col gap-2">
            {others.map((m) => (
              <li key={m.email} className="rounded-2xl bg-fill px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold">{m.name}</span>
                    <span className="block truncate text-[12.5px] text-faint">{m.email}</span>
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirm(confirm === `remove:${m.email}` ? "" : `remove:${m.email}`)}
                    className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-bold text-danger shadow-sm transition disabled:opacity-50"
                  >
                    Entfernen
                  </button>
                </div>
                {confirm === `remove:${m.email}` && (
                  <div className={confirmBox}>
                    <p className="text-[13.5px] font-medium leading-snug">
                      Zugang von {m.name} sofort beenden? Die Zeiten der Person bleiben dokumentiert und im Protokoll vermerkt.
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button type="button" disabled={busy} onClick={() => void act("member.remove", { email: m.email })} className={confirmBtn}>
                        Ja, entfernen
                      </button>
                      <button type="button" onClick={() => setConfirm("")} className={cancelBtn}>
                        Abbrechen
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!stand.isOwner && (
        <div className="mt-4">
          {confirm === "leave" ? (
            <div className={confirmBox}>
              <p className="text-[13.5px] font-medium leading-snug">
                Wirklich aus „{stand.companyName}" austreten? Dein Zugang endet, deine Zeiten bleiben bei der Firma dokumentiert.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button type="button" disabled={busy} onClick={() => void act("leave")} className={confirmBtn}>
                  Ja, austreten
                </button>
                <button type="button" onClick={() => setConfirm("")} className={cancelBtn}>
                  Abbrechen
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => setConfirm("leave")} className={dangerBtn}>
              Firma verlassen (austreten)
            </button>
          )}
        </div>
      )}

      {stand.isOwner && (
        <div className="mt-4">
          <p className="text-[13px] font-bold uppercase tracking-[0.02em] text-faint">Abo kündigen</p>
          {stand.cancelledAt ? (
            <>
              <p className="mt-2 rounded-2xl bg-fill px-4 py-3 text-[13.5px] font-medium leading-snug">
                Gekündigt — wirksam zum{" "}
                {stand.cancelEffectiveAt ? new Date(stand.cancelEffectiveAt).toLocaleDateString("de-DE") : "Monatsende"}.
                Bis dahin läuft alles weiter; alle Daten und Zeiten bleiben erhalten.
              </p>
              <button type="button" disabled={busy} onClick={() => void act("cancel.undo")} className="mt-2.5 w-full rounded-full bg-fill py-3 text-[14.5px] font-semibold text-soft transition hover:bg-line disabled:opacity-50">
                Kündigung zurücknehmen
              </button>
            </>
          ) : confirm === "cancel" ? (
            <div className={confirmBox}>
              <p className="text-[13.5px] font-medium leading-snug">
                Abo für „{stand.companyName}" kündigen? Frist: wirksam zum Monatsende. Es wird nichts gelöscht —
                alle Zeiten, Protokolle und Daten bleiben erhalten und sind weiter einsehbar.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button type="button" disabled={busy} onClick={() => void act("cancel")} className={confirmBtn}>
                  Ja, kündigen
                </button>
                <button type="button" onClick={() => setConfirm("")} className={cancelBtn}>
                  Abbrechen
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => setConfirm("cancel")} className={`${dangerBtn} mt-2`}>
              Abo kündigen (zum Monatsende)
            </button>
          )}
        </div>
      )}

      {note && <p className="mt-3 rounded-2xl bg-secondary-soft px-4 py-3 text-[14px] font-medium">{note}</p>}
    </section>
  );
}
