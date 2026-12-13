"use client";

/**
 * Einstellungen — Aufbau seit 12.12.2026 (12:22 Uhr) exakt nach der
 * Muse-App-Vorlage: grosses Sheet, fetter Titel „Einstellungen",
 * darunter die TARIF-KARTE (aktueller Plan + Status + „Tarif
 * verwalten"), darunter Gruppen-Karten mit Linien-Icon-Zeilen
 * (Icon links, Titel, Chevron rechts, feine Trenner nur in den
 * Karten). Beim Scrollen schrumpft der Titel in eine zentrierte
 * Glas-Kopfzeile. Darunter die Panels: Profil (Foto/Name),
 * Datenschutz (eigene Seite: was gespeichert wird, Standort nur beim
 * Starten, Daten-Export + Konto-Löschung), Lizenzen (aus den echten
 * Abhängigkeiten generiert), Sprache (Deutsch fest, Struktur steht),
 * Cache löschen (lokale Daten zurücksetzen, mit Bestätigung) und
 * Abmelden. Textarm, ruhig, eine Ebene pro Thema.
 */
import AiUsagePanel from "./AiUsagePanel";
import AdminTransferPanel from "./AdminTransferPanel";
import WagesPanel from "./WagesPanel";
import AccountDownloads from "./PdfShare";
import ImportWizard from "./ImportWizard";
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
import LocationVisibilityPanel from "./LocationVisibilityPanel";
import PushPanel from "./PushPanel";
import AvailabilityView from "./AvailabilityView";
// SettingsAiInput ist geparkt (Stefan, 12.12.2026): Das KI-Feld
// unten in den Einstellungen wird nicht mehr angezeigt.
import { ErrorNote } from "./UiStates";

import { IrisLoader } from "./IrisMoments";
type Panel = "main" | "downloads" | "profil" | "verfuegbarkeit" | "datenschutz" | "lizenzen" | "sprache" | "konnektoren" | "geraete" | "tarif" | "erscheinungsbild" | "standort" | "benachrichtigungen" | "kinutzung" | "loehne" | "adminwechsel";

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60";
const labelCls = "mb-1.5 block text-[14px] font-semibold text-soft";

type PrivacyInfo = {
  account: { name: string; email: string; createdAt: string };
  counts: { shifts: number; tasks: number; notifications: number };
  isCompanyOwner: boolean;
  storage: string;
} | null;

/**
 * Linien-Icons der Einstellungs-Zeilen (Stefan, 12.12.2026,
 * 12:22 Uhr — Muse-Vorlage 1:1): dünner Strich (1.8), runde Enden,
 * 24er-Raster, immer in Textfarbe — keine 3D-/Farb-Icons in den
 * Einstellungen, die Ruhe der Vorlage zählt.
 */
const SETTINGS_ICONS: Record<string, React.ReactNode> = {
  importieren: (
    <>
      <path d="M12 4v10" />
      <path d="M8 10l4 4 4-4" />
      <path d="M5 16v2.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V16" />
    </>
  ),
  profil: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20c.8-3.4 3.6-5 7-5s6.2 1.6 7 5" />
    </>
  ),
  plug: (
    <>
      <path d="M9 3v5M15 3v5" />
      <path d="M6.5 8h11v4a5.5 5.5 0 0 1-11 0V8z" />
      <path d="M12 17.5V21" />
    </>
  ),
  geraete: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7 2.8v5.4c0 4.6-3 7.7-7 9.3-4-1.6-7-4.7-7-9.3V5.8L12 3z" />
      <path d="M9 11.6l2.2 2.2 4.2-4.2" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6.7-5.3-6.7-10.2a6.7 6.7 0 1 1 13.4 0C18.7 15.7 12 21 12 21z" />
      <circle cx="12" cy="10.6" r="2.4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
      <path d="M3.5 10h17" />
      <path d="M8 3v4M16 3v4" />
      <path d="M7.5 14.5h3M13.5 14.5h3M7.5 17.5h3" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </>
  ),
  brush: (
    <>
      <path d="M15.5 4.5l4 4L8 20H4v-4L15.5 4.5z" />
      <path d="M13.5 6.5l4 4" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" />
    </>
  ),
  file: (
    <>
      <path d="M14 2.5H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-11z" />
      <path d="M14 2.5v6h6" />
      <path d="M9 13h6M9 17h6" />
    </>
  ),
  book: (
    <>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4a2 2 0 0 0-2-2H6.5A2.5 2.5 0 0 0 4 4.5v15z" />
      <path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" />
    </>
  ),
  play: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 8.5l6 3.5-6 3.5z" />
    </>
  ),
  send: (
    <>
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18" />
      <path d="M8 6V4a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 16 4v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
};

/** Farbige 3D-Icons der Seitenleiste auch in den Einstellungen
 *  (feste Regel: keine Linien-Icons, wo es 3D-Icons gibt). */
const SETTINGS_3D: Record<string, string> = {
  profil: "/icons3d/team.png",
  calendar: "/icons3d/kalender.png",
  plug: "/icons3d/zauber.png",
  geraete: "/icons3d/geraet.png",
  downloads: "/icons3d/dokumente.png",
  shield: "/icons3d/kontrolle.png",
  pin: "/icons3d/rundgang.png",
  bell: "/icons3d/glocke.png",
  brush: "/icons3d/einstellungen.png",
  globe: "/icons3d/chat.png",
  file: "/icons3d/vertrag.png",
  book: "/icons3d/dokumente.png",
  send: "/icons3d/rundgang.png",
  kinutzung: "/icons3d/uhr.png",
  loehne: "/icons3d/rechnung.png",
};

function SettingsIcon({ name }: { name: string }) {
  const src = SETTINGS_3D[name];
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" aria-hidden className="h-[26px] w-[26px] shrink-0 object-contain" />;
  }
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="shrink-0"
    >
      {SETTINGS_ICONS[name]}
    </svg>
  );
}

/**
 * Eine Zeile in einer Gruppen-Karte der Einstellungen (Muse-Vorlage):
 * Linien-Icon links, Titel, Chevron rechts. Der feine Trenner sitzt
 * NUR innerhalb der Karte und beginnt auf Texthöhe (ab Icon-Kante) —
 * ausserhalb der Karten gibt es keine Linien.
 */
function GroupRow({
  icon,
  title,
  onClick,
  href,
  danger,
  first,
  control,
}: {
  icon: string;
  title: string;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  first?: boolean;
  /** Statt Chevron ein eigenes Steuerelement rechts (z. B. Schalter). */
  control?: React.ReactNode;
}) {
  const inner = (
    <>
      {!first && <span aria-hidden className="absolute left-[40px] right-0 top-0 h-px bg-ink/10" />}
      <SettingsIcon name={icon} />
      <span className={`min-w-0 flex-1 text-[16px] font-semibold tracking-tight ${danger ? "text-danger" : ""}`}>
        {title}
      </span>
      {control}
      {!control && (onClick || href) && (
        <span className="shrink-0 text-faint" aria-hidden>
          {href ? (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 17L17 7M9 7h8v8" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 5l7 7-7 7" />
            </svg>
          )}
        </span>
      )}
    </>
  );
  const cls = "relative flex w-full items-center gap-3.5 py-4 text-left transition hover:opacity-70";
  if (href) {
    return (
      <li>
        <a href={href} className={cls}>
          {inner}
        </a>
      </li>
    );
  }
  // Mit eigenem Steuerelement (Schalter) und ohne Ziel: keine Taste um
  // die Taste (verschachtelte <button> sind ungültig) — eine Zeile.
  if (control && !onClick) {
    return (
      <li>
        <div className="relative flex w-full items-center gap-3.5 py-4 text-left">{inner}</div>
      </li>
    );
  }
  return (
    <li>
      <button type="button" onClick={onClick} className={cls}>
        {inner}
      </button>
    </li>
  );
}

/** Gruppen-Karte: weisse Fläche (Dunkel: Fill-Stufe), ruhige Ecken. */
function GroupCard({ children }: { children: React.ReactNode }) {
  return <ul className="rounded-card bg-white px-5 card-soft">{children}</ul>;
}

function BackButton({ onClick, title, arrow = false }: { onClick: () => void; title: string; arrow?: boolean }) {
  // Im Sheet sitzt der runde Pfeil oben links im Sheet-Kopf (Sheet
  // onBack) — hier steht dann nur der Titel. Auf der Seite (Desktop)
  // derselbe runde Knopf, nur Icon, kein Rand.
  return (
    <div className="flex items-center gap-3">
      {arrow && (
        <button
          onClick={onClick}
          className="sheet-x grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink transition active:scale-90"
          aria-label="Eine Ebene zurück"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      <h3 className="text-section font-bold tracking-tight">{title}</h3>
    </div>
  );
}

type TarifStand = {
  tarif: TarifId;
  tarifSeit?: string;
  isOwner: boolean;
  companyName?: string;
  memberCount?: number;
};

/** Tarif-Stand der eigenen Firma — EINE Quelle für die Tarif-Karte
 *  der Hauptansicht und das Tarif-Panel. */
async function loadTarifStand(): Promise<TarifStand | null> {
  const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
  if (!res?.ok) return null;
  const d = await res.json().catch(() => null);
  if (!d?.company) return null;
  return {
    tarif: tarifIdOf(d.company),
    tarifSeit: d.company.tarifSeit,
    isOwner: Boolean(d.isOwner),
    companyName: d.company.name,
    memberCount: Array.isArray(d.members) ? d.members.length : undefined,
  };
}

export default function SettingsView({
  userName,
  userEmail,
  onLogout,
  layout = "sheet",
  onSheetBack,
}: {
  userName: string;
  userEmail: string;
  onLogout: () => void;
  /** Im Sheet: meldet die „Ebene zurück"-Aktion an das Sheet (runder
   *  Pfeil oben links) — null auf der Hauptebene. */
  onSheetBack?: (fn: (() => void) | null) => void;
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
  useEffect(() => {
    if (layout !== "sheet" || !onSheetBack) return;
    onSheetBack(panel !== "main" ? () => setPanel("main") : null);
    return () => onSheetBack(null);
  }, [panel, layout, onSheetBack]);
  // Erscheinungsbild (Hell/Dunkel/System) — gespeichert pro Gerät,
  // gilt sofort appweit (lib/theme.ts).
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  useEffect(() => {
    setThemeModeState(getThemeMode());
  }, []);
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

  // Tarif-Karte der Hauptansicht (Muse-Vorlage: die grosse Karte
  // direkt unter dem Titel zeigt den aktuellen Plan + Status).
  const [tarifStand, setTarifStand] = useState<TarifStand | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadTarifStand().then((s) => {
      if (alive) setTarifStand(s);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Scroll-Zustand für die schrumpfende Kopfzeile (Muse-Vorlage,
  // Screen 2): Ab ~40 px Scrollen blendet die kompakte Glas-Leiste
  // ein. Der Scroll-Behälter gehört dem Sheet (overflow-y-auto) —
  // wir suchen ihn ab der Wurzel aufwärts und hören passiv zu.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (layout !== "sheet" || panel !== "main") return;
    const el = rootRef.current;
    if (!el) return;
    let p: HTMLElement | null = el.parentElement;
    while (p) {
      const oy = getComputedStyle(p).overflowY;
      if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) break;
      p = p.parentElement;
    }
    if (!p) return;
    const scroller = p;
    const on = () => setScrolled(scroller.scrollTop > 40);
    on();
    scroller.addEventListener("scroll", on, { passive: true });
    return () => scroller.removeEventListener("scroll", on);
  }, [layout, panel]);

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
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Profil" />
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
              <p className="mt-2.5 text-[14px] font-medium leading-snug text-soft">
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
          className="mt-5 w-full rounded-full bg-ink py-3 text-base font-semibold text-paper transition hover:opacity-90 disabled:opacity-50"
        >
          {saved ? "Gespeichert ✓" : busy ? "Speichert …" : "Speichern"}
        </button>
      </div>
    );
  }

  if (panel === "verfuegbarkeit") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Verfügbarkeit & Pensum" />
        <div className="mt-6">
          <AvailabilityView />
        </div>
      </div>
    );
  }

  if (panel === "datenschutz") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Datenschutz" />
        <ul className="mt-6 flex flex-col gap-2.5 rounded-card bg-white p-5 text-[15px] leading-[1.5] text-soft card-soft">
          <li>• Arbeitszeiten, Pausen und Fahrten — für deinen Stundenzettel.</li>
          <li>• Standort nur im Moment des Schichtstarts, nie im Hintergrund.</li>
          <li>• Live-Standort nur mit beidem: Freigabe deines Admins und deinem eigenen Opt-in — und nur, solange deine Schicht läuft. Sehen dürfen ihn nur die, die du unter „Standort“ wählst (Team, nur Admin oder niemand). Beim Schichtende endet er von selbst.</li>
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
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Standort-Freigabe" />
        {/* Team-Paket (13.12.2026): eigene Wahl zuerst — Live an/aus und
            wer es sehen darf; darunter die Freigabe durch den Admin. */}
        <LocationVisibilityPanel />
        <LocationConsentPanel userEmail={userEmail} />
      </div>
    );
  }

  if (panel === "benachrichtigungen") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Benachrichtigungen" />
        <div className="mt-6">
          <PushPanel />
        </div>
      </div>
    );
  }

  if (panel === "konnektoren") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Verbinde deine KI" />
        <div className="mt-6">
          <ConnectorsView />
        </div>
      </div>
    );
  }

  if (panel === "lizenzen") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Lizenzen" />
        <ul className="mt-6 flex flex-col rounded-card bg-white px-5 py-1 card-soft">
          {LICENSES.map((l, i) => (
            <li key={l.name} className={`flex items-baseline gap-3 py-3.5 ${i > 0 ? "" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold tracking-tight">{l.name}</span>
                {l.author && <span className="block truncate text-[14px] text-faint">{l.author}</span>}
              </span>
              <span className="shrink-0 text-[14px] tabular-nums text-faint">{l.version}</span>
              <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[14px] font-semibold text-soft">{l.license}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[14px] text-faint">React und Next.js laufen als Framework mit (MIT).</p>
      </div>
    );
  }

  if (panel === "tarif") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Preise" />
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
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Erscheinungsbild" />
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
                  <span className="block text-[14px] font-medium text-soft">{o.hint}</span>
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

  if (panel === "loehne") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={tarifStand?.isOwner ? "Löhne" : "Einkünfte"} />
        <WagesPanel className="mt-6" />
      </div>
    );
  }

  if (panel === "adminwechsel") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Admin übergeben" />
        <AdminTransferPanel className="mt-6" />
      </div>
    );
  }

  if (panel === "kinutzung") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="KI-Nutzung" />
        <AiUsagePanel className="mt-6" />
      </div>
    );
  }

  if (panel === "downloads") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Downloads" />
        <AccountDownloads className="mt-6" />
      </div>
    );
  }

  if (panel === "geraete") {
    return (
      <div className={layout === "page" ? "mx-auto w-full max-w-2xl" : undefined}>
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Geräte & Sitzungen" />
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
                    <span className="rounded-full px-2 py-0.5 text-[14px] font-bold tg tg-blue">
                      Dieses Gerät
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-[14px] font-medium text-soft">
                  Zuletzt aktiv:{" "}
                  {new Date(s2.lastSeenAt).toLocaleDateString("de-DE", { day: "numeric", month: "short" })},{" "}
                  {new Date(s2.lastSeenAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr
                </span>
              </span>
              {!s2.current && (
                <button
                  type="button"
                  onClick={() => void revokeSession(s2.sid)}
                  className="shrink-0 rounded-full bg-fill px-4 py-2 text-[14px] font-semibold text-danger transition hover:bg-danger/10"
                >
                  Abmelden
                </button>
              )}
            </li>
          ))}
          {deviceSessions === null && <li><IrisLoader size={24} inline /></li>}
          {deviceSessions !== null && deviceSessions.length === 0 && (
            <li className="text-sm text-soft">Keine gespeicherten Sitzungen.</li>
          )}
        </ul>
        <AccountDownloads only={["security"]} className="mt-5" />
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
        <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title="Sprache" />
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
  const tarif = tarifStand ? TARIFE[tarifStand.tarif] : null;
  return (
    <div ref={rootRef} className={page ? "mx-auto w-full max-w-2xl pb-10" : "relative pb-10"}>
      {/* Kompakte Glas-Kopfzeile (nur Sheet): Beim Scrollen schrumpft
          der grosse Titel in diese zentrierte Leiste — sie klebt oben
          im Scroll-Fluss (sticky), der Inhalt läuft als Glas darunter
          durch, das X des Sheets bleibt oben rechts sichtbar
          (Muse-Vorlage Screen 2, Stefan 12.12.2026, 12:22 Uhr). */}
      {!page && (
        <div
          aria-hidden={!scrolled}
          className={`sticky top-0 z-30 -mx-5 px-5 transition-all duration-300 ${
            scrolled ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-1 opacity-0"
          }`}
          style={{ marginBottom: -52 }}
        >
          <div className="flex h-[52px] items-start justify-center pt-1.5">
            <div className="flex h-10 items-center rounded-full bg-paper/80 px-6 shadow-chip ring-1 ring-ink/10 backdrop-blur-xl">
              <span className="text-[15px] font-bold tracking-tight">Einstellungen</span>
            </div>
          </div>
        </div>
      )}

      {/* Grosser fetter Titel (nur Sheet — in der Seiten-Ansicht trägt
          die Shell-Kopfzeile den Titel bereits). */}
      {!page && <h2 className="pt-7 text-title font-bold">Einstellungen</h2>}

      {/* TARIF-KARTE (Muse-Vorlage: die grosse Karte unter dem Titel
          ist der Plan-Block — hier der echte aktuelle Tarif mit
          Status und dem Verwalten-Link in Primär). */}
      <section className={`${page ? "" : "mt-6"} rounded-card bg-white p-5 card-soft`}>
        <h3 className="text-[21px] font-bold leading-tight tracking-tight">
          {tarif ? `Schifta ${tarif.name}` : "Dein Tarif"}
        </h3>
        <p className="mt-1.5 text-[15px] font-medium leading-snug text-soft">
          {!tarifStand
            ? "Einen Moment …"
            : tarifStand.tarif === "free"
              ? "Kostenlos — kein Ablauf, keine Kündigung nötig."
              : `Aktiv${tarifStand.tarifSeit ? ` seit ${new Date(tarifStand.tarifSeit).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}` : ""} · ${preisLabelFuer(tarifStand.tarif, { tarif: tarifStand.tarif })}`}
        </p>
        {tarifStand?.companyName && (
          <p className="mt-1 text-[15px] font-medium leading-snug text-soft">
            {tarifStand.companyName}
            {tarifStand.memberCount ? ` · ${tarifStand.memberCount} ${tarifStand.memberCount === 1 ? "Mitglied" : "Mitglieder"}` : ""}
          </p>
        )}
        <div className="mt-4 border-t border-ink/10 pt-3.5">
          <button
            type="button"
            onClick={() => setPanel("tarif")}
            className="text-[15.5px] font-semibold text-primary transition hover:opacity-70"
          >
            Tarif verwalten
          </button>
        </div>
      </section>

      {/* GRUPPE 1 — Konto & Verbindung (Muse-Vorlage, Karte 1). */}
      <div className="mt-5">
        <GroupCard>
          <GroupRow icon="profil" title="Profil" first onClick={() => setPanel("profil")} />
          <GroupRow icon="calendar" title="Verfügbarkeit & Pensum" onClick={() => setPanel("verfuegbarkeit")} />
          {tarifStand?.companyName && (
            <GroupRow icon="loehne" title={tarifStand.isOwner ? "Löhne" : "Einkünfte"} onClick={() => setPanel("loehne")} />
          )}
          <GroupRow icon="plug" title="Konnektoren" onClick={() => setPanel("konnektoren")} />
          {tarifStand?.isOwner && (
            <GroupRow icon="kinutzung" title="KI-Nutzung" onClick={() => setPanel("kinutzung")} />
          )}
          {tarifStand?.isOwner && (
            <GroupRow icon="importieren" title="Daten übernehmen" onClick={() => setImportOpen(true)} />
          )}
          {tarifStand?.isOwner && (
            <GroupRow icon="profil" title="Admin übergeben" onClick={() => setPanel("adminwechsel")} />
          )}
          <GroupRow icon="geraete" title="Geräte & Sitzungen" onClick={() => setPanel("geraete")} />
          <GroupRow icon="downloads" title="Downloads" onClick={() => setPanel("downloads")} />
          <GroupRow icon="shield" title="Datenschutz" onClick={() => setPanel("datenschutz")} />
          <GroupRow icon="pin" title="Standort" onClick={() => setPanel("standort")} />
        </GroupCard>
      </div>

      {/* GRUPPE 2 — App (Muse-Vorlage, Karte 2). */}
      <div className="mt-5">
        <GroupCard>
          <GroupRow icon="bell" title="Benachrichtigungen" first onClick={() => setPanel("benachrichtigungen")} />
          <GroupRow icon="brush" title="Erscheinungsbild" onClick={() => setPanel("erscheinungsbild")} />
          <GroupRow icon="globe" title="Sprache" onClick={() => setPanel("sprache")} />
          <GroupRow icon="file" title="Lizenzen" onClick={() => setPanel("lizenzen")} />
          {/* Docs-Zugang: die Schifta-Docs auf der Website. */}
          <GroupRow icon="book" title="Docs & Hilfe" href="/docs" />
          <GroupRow
            icon="play"
            title="Einführung ansehen"
            onClick={() => window.dispatchEvent(new CustomEvent("schifta:open-onboarding"))}
          />
        </GroupCard>
      </div>

      {/* GRUPPE 3 — Gerät & Konto schliessen. */}
      <div className="mt-5">
        <GroupCard>
          <GroupRow
            icon="trash"
            title={cacheState === "done" ? "Cache gelöscht ✓" : "Cache löschen"}
            first
            onClick={cacheState === "done" ? undefined : () => setCacheState("confirm")}
          />
          <GroupRow icon="logout" title="Abmelden" danger onClick={onLogout} />
        </GroupCard>
      </div>

      {cacheState === "confirm" && (
        <div className="mt-5 rounded-card bg-white p-5 card-soft">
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
      )}

      <ImportWizard open={importOpen} onClose={() => setImportOpen(false)} />

      {/* KI-Eingabefeld unten ist RAUS (Stefan, 12.12.2026,
          11:15 Uhr): Die Einstellungen enden sauber mit den
          Gruppen-Karten — kein Eingabefeld am unteren Rand. */}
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
    const s = await loadTarifStand();
    if (s) setStand({ tarif: s.tarif, tarifSeit: s.tarifSeit, isOwner: s.isOwner });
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
    return <IrisLoader className="py-10" text="Dein Tarif lädt …" />;
  }
  const aktuell = TARIFE[stand.tarif];
  const stufe: Record<TarifId, number> = { free: 0, team: 1, ultra: 2 };
  const upgrades = (Object.keys(TARIFE) as TarifId[]).filter((id) => stufe[id] > stufe[stand.tarif]);
  return (
    <div className="mt-5">
      {/* Aktueller Tarif — groß und deutlich */}
      <section className="rounded-card bg-primary-faint p-5 ring-1 ring-primary/20">
        <p className="text-[14px] font-bold uppercase tracking-[0.02em] text-primary">Aktueller Tarif</p>
        <h3 className="mt-1 text-[26px] font-bold leading-[1.05] tracking-tight">Schifta {aktuell.name}</h3>
        <p className="mt-1 text-[14.5px] font-medium text-soft">
          {stand.tarif !== "free"
            ? `Aktiv${stand.tarifSeit ? ` seit ${new Date(stand.tarifSeit).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}` : ""} · ${preisLabelFuer(stand.tarif, { tarif: stand.tarif })}`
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
            <p className="text-[14px] font-bold uppercase tracking-[0.02em] text-white/70">Upgrade</p>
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
              <p className="mt-4 text-[14px] font-medium text-white/80">
                Das Upgrade aktiviert dein Admin — sprich ihn einfach an.
              </p>
            )}
            <p className="mt-3 text-[14px] font-medium leading-snug text-white/65">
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
    "rounded-full bg-danger px-4 py-2 text-[14px] font-bold text-white transition disabled:opacity-50";
  const cancelBtn = "rounded-full bg-white/70 px-4 py-2 text-[14px] font-semibold text-soft";

  return (
    <section className="mt-6 rounded-card bg-white p-5 card-soft">
      <h3 className="text-[17px] font-bold tracking-[-0.01em]">Verwaltung &amp; Recht</h3>
      <p className="mt-1 text-[14px] font-medium leading-snug text-soft">
        Jeder Schritt wird im fälschungssicheren Protokoll festgehalten (wer, wann, was).
        Zeiten und Protokolle werden nie gelöscht — nur Zugänge beendet.
      </p>

      {stand.isOwner && others.length > 0 && (
        <div className="mt-4">
          <p className="text-[14px] font-bold uppercase tracking-[0.02em] text-faint">Mitglieder entfernen</p>
          <ul className="mt-2 flex flex-col gap-2">
            {others.map((m) => (
              <li key={m.email} className="rounded-2xl bg-fill px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold">{m.name}</span>
                    <span className="block truncate text-[14px] text-faint">{m.email}</span>
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirm(confirm === `remove:${m.email}` ? "" : `remove:${m.email}`)}
                    className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[14px] font-bold text-danger shadow-sm transition disabled:opacity-50"
                  >
                    Entfernen
                  </button>
                </div>
                {confirm === `remove:${m.email}` && (
                  <div className={confirmBox}>
                    <p className="text-[14px] font-medium leading-snug">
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
              <p className="text-[14px] font-medium leading-snug">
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
          <p className="text-[14px] font-bold uppercase tracking-[0.02em] text-faint">Abo kündigen</p>
          {stand.cancelledAt ? (
            <>
              <p className="mt-2 rounded-2xl bg-fill px-4 py-3 text-[14px] font-medium leading-snug">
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
              <p className="text-[14px] font-medium leading-snug">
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
