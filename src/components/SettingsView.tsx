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
import { MARKET_ON } from "@/lib/market-switch";
import HomeCardSwitch from "./HomeCardSwitch";
import { ChoiceTiles, LangFlag, LANG_SAMPLE, ThemePreview } from "./OptionVisuals";
import AiUsagePanel from "./AiUsagePanel";
import AdminTransferPanel from "./AdminTransferPanel";
import TarifCards from "./TarifCards";
import WagesPanel from "./WagesPanel";
import AccountDownloads from "./PdfShare";
import ImportWizard from "./ImportWizard";
import BrandLogo from "./BrandLogo";
import { useCallback, useEffect, useRef, useState } from "react";
import { LANGS, LANG_NAMES } from "@/lib/i18n/core";
import { setLang, useT } from "@/lib/i18n/client";
import { LICENSES } from "@/lib/licenses-data";
import { TARIFE, preisLabelFuer, tarifIdOf, type TarifId } from "@/lib/tarif";
import { getThemeMode, setThemeMode, type ThemeMode } from "@/lib/theme";
import { getIconStyle, setIconStyle, type IconStyle } from "@/lib/icon-style";
import { setDetailBack } from "@/lib/detail-nav";
import Avatar from "./Avatar";
import { ProfileContent } from "./ProfileSheet";
import ConnectorsView from "./ConnectorsView";
import LocationConsentPanel from "./LocationConsentPanel";
import LocationVisibilityPanel from "./LocationVisibilityPanel";
import { meldeProblem } from "./ProblemHost";
import PushPanel, { Toggle } from "./PushPanel";
import { saveAiConsent } from "./AiConsent";
import { savePdf } from "./PdfTiles";
import AccentPicker from "./AccentPicker";
import AvailabilityView from "./AvailabilityView";
// SettingsAiInput ist geparkt (Stefan, 12.12.2026): Das KI-Feld
// unten in den Einstellungen wird nicht mehr angezeigt.
import { ErrorNote } from "./UiStates";

import { WordLoader } from "./Logo";
import ChurnAsk, { type ChurnValue } from "./ChurnAsk";
import EndDialog, { type EndWhat } from "./EndDialog";
type Panel = "main" | "downloads" | "profil" | "verfuegbarkeit" | "datenschutz" | "lizenzen" | "sprache" | "konnektoren" | "geraete" | "tarif" | "erscheinungsbild" | "standort" | "benachrichtigungen" | "kinutzung" | "loehne" | "adminwechsel";

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60";
const labelCls = "mb-1.5 block text-[14px] font-semibold text-soft";

type PrivacyInfo = {
  account: { name: string; email: string; createdAt: string };
  counts: { shifts: number; tasks: number; notifications: number; pushDevices?: number };
  aiConsentAt?: string | null;
  isCompanyOwner: boolean;
  deletionDueBy?: string;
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
  hilfe: (
    <>
      <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.3 0-2.6-.3-3.7-.8L3 20l.9-5.3A8.5 8.5 0 1 1 21 11.5Z" />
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
  plug: "/icons/logo-mark.svg",
  geraete: "/icons3d/geraet.png",
  downloads: "/icons3d/dokumente.png",
  shield: "/icons3d/kontrolle.png",
  pin: "/icons3d/rundgang.png",
  bell: "/icons3d/glocke.png",
  brush: "/icons3d/einstellungen.png",
  globe: "/icons3d/chat.png",
  file: "/icons3d/vertrag.png",
  hilfe: "/icons3d/beanstandung.png",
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
  on,
}: {
  icon: string;
  title: string;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  first?: boolean;
  /** Statt Chevron ein eigenes Steuerelement rechts (z. B. Schalter). */
  control?: React.ReactNode;
  /** Zwei Spalten am Rechner: dieser Punkt steht gerade rechts. */
  on?: boolean;
}) {
  const inner = (
    <>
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
      <button type="button" onClick={onClick} className={cls} aria-current={on ? "page" : undefined}>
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
  const { t } = useT();
  return (
    <div className="flex items-center gap-3">
      {arrow && (
        <button
          onClick={onClick}
          className="sheet-x grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink transition active:scale-90"
          aria-label={t("nav.back")}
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

/** Platz für Liste und Inhalt nebeneinander? */
function useZweiSpalten() {
  const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const q = window.matchMedia("(min-width: 1024px)");
    const set = () => setOn(q.matches);
    set();
    q.addEventListener("change", set);
    return () => q.removeEventListener("change", set);
  }, []);
  return on;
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
  const { t, lang, locale } = useT();
  const [panel, setPanel] = useState<Panel>("main");
  const wide = useZweiSpalten() && layout === "sheet";
  const [isAdmin, setIsAdmin] = useState(false);
  // Panel-Wunsch von aussen (Willkommens-Sheet „Verbinden", Stefan,
  // 12.12.2026, 11:57 Uhr): Die Shell legt ihn in die sessionStorage,
  // hier wird er EINMAL gelesen und das Panel direkt geöffnet.
  useEffect(() => {
    const on = (e: Event) => {
      const want = (e as CustomEvent<string>).detail;
      if (want) {
        try {
          sessionStorage.removeItem("schifta:settings-panel");
        } catch {}
        setPanel(want as Panel);
      }
    };
    window.addEventListener("schifta:settings-panel", on);
    return () => window.removeEventListener("schifta:settings-panel", on);
  }, []);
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
    onSheetBack(panel !== "main" && !wide ? () => setPanel("main") : null);
    return () => onSheetBack(null);
  }, [panel, layout, onSheetBack, wide]);
  // Erscheinungsbild (Hell/Dunkel/System) — gespeichert pro Gerät,
  // gilt sofort appweit (lib/theme.ts).
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  useEffect(() => {
    setThemeModeState(getThemeMode());
  }, []);
  // Zeichen-Stil (Linie oder 3D), pro Gerät (lib/icon-style.ts).
  const [iconStyle, setIconStyleState] = useState<IconStyle>("linie");
  useEffect(() => { setIconStyleState(getIconStyle()); }, []);
  // Für die Vorschau: liegt die Kachel auf dunklem Grund? (gewählte Kachel ist im Hellen dunkel, im Dunklen hell)
  const isDarkNow = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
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

  const rootRef = useRef<HTMLDivElement | null>(null);

  const loadProfile = useCallback(async () => {
    const res = await fetch("/api/profile", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setProfile({ name: data.me.name, avatarUrl: data.me.avatarUrl });
      setName(data.me.name);
      setIsAdmin(data.me.role === "lead");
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
      setError(t("st.saveFailed"));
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
      setError(t("st.pickImage"));
      return;
    }
    if (file.size > 2_100_000) {
      setError(t("st.imageTooBig"));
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
      setError((res && (await res.json().catch(() => null))?.error) || t("st.photoFailed"));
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
      setError(t("st.removeFailed"));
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
    a.download = "stundello-meine-daten.json";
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
      setError((res && (await res.json().catch(() => null))?.error) || t("st.deleteFailed"));
      return;
    }
    const data = await res.json().catch(() => null);
    if (data?.pending) {
      setDeleteConfirm("");
      setPrivacy((p) => (p ? { ...p, deletionDueBy: data.dueBy } : p));
      return;
    }
    window.location.href = "/";
  }

  async function cancelDeletion() {
    if (busy) return;
    setBusy(true);
    const res = await fetch("/api/privacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancelDeletion" }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) setPrivacy((p) => (p ? { ...p, deletionDueBy: undefined } : p));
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

  /** Der Inhalt eines Punkts, ohne die Hauptliste. */
  const show = (panel: Panel) => {
    if (panel === "profil") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.profil")} />
          <div className="mt-6"><ProfileContent /></div>
        </div>
      );
    }

    if (panel === "verfuegbarkeit") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.verfuegbarkeit")} />
          <div className="mt-6">
            <AvailabilityView />
          </div>
        </div>
      );
    }

    if (panel === "datenschutz") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.datenschutz")} />
          <ul className="mt-6 flex flex-col gap-2.5 rounded-card bg-white p-5 text-[15px] leading-[1.5] text-soft card-soft">
            {["st.priv1", "st.priv2", "st.priv3", "st.priv4", "st.priv5", "st.priv6", "st.priv7"].map((k) => (
              <li key={k}>• {t(k)}</li>
            ))}
          </ul>
          {privacy && (
            <section className="mt-6 rounded-card bg-white p-5 card-soft">
              <h4 className="text-[15px] font-bold tracking-tight">{t("st.storedAboutYou")}</h4>
              <dl className="mt-3 flex flex-col gap-1.5 text-[15px] tabular-nums">
                <div className="flex justify-between"><dt className="text-soft">{t("st.shifts")}</dt><dd className="font-semibold">{privacy.counts.shifts}</dd></div>
                <div className="flex justify-between"><dt className="text-soft">{t("section.tasks")}</dt><dd className="font-semibold">{privacy.counts.tasks}</dd></div>
                <div className="flex justify-between"><dt className="text-soft">{t("st.notifications")}</dt><dd className="font-semibold">{privacy.counts.notifications}</dd></div>
                <div className="flex justify-between"><dt className="text-soft">{t("st.pushDevices")}</dt><dd className="font-semibold">{privacy.counts.pushDevices ?? 0}</dd></div>
              </dl>
            </section>
          )}
          {privacy && (
            <section className="mt-6 rounded-card bg-white p-5 card-soft">
              <div className="flex items-center justify-between gap-4">
                <h4 className="text-[15px] font-bold tracking-tight">{t("ai.ok.row")}</h4>
                <Toggle
                  on={Boolean(privacy.aiConsentAt)}
                  label={t("ai.ok.row")}
                  onClick={() => {
                    const yes = !privacy.aiConsentAt;
                    void saveAiConsent(yes).then((ok) => ok && setPrivacy((p) => (p ? { ...p, aiConsentAt: yes ? new Date().toISOString() : null } : p)));
                  }}
                />
              </div>
              <p className="mt-2 text-[15px] leading-[1.5] text-soft">{t("ai.ok.text")}</p>
            </section>
          )}
          <a href="/datenschutz" target="_blank" rel="noreferrer" className="mt-6 flex h-12 items-center justify-center rounded-full bg-fill text-base font-semibold transition hover:bg-line">
            {t("st.readPolicy")}
          </a>
          <button
            onClick={() => void savePdf("/api/export/pdf?kind=all").then((ok) => { if (!ok) setError(t("pdf.failed")); })}
            className="mt-3 w-full rounded-full bg-ink py-3.5 text-base font-semibold text-paper transition active:scale-[0.99]"
          >
            {t("st.allPdf")}
          </button>
          <button
            onClick={() => void exportData()}
            className="mt-6 w-full rounded-full bg-fill py-3.5 text-base font-semibold transition hover:bg-line"
          >
            {t("st.downloadData")}
          </button>
          <section className="mt-8 rounded-card bg-danger/5 p-5 card-soft">
            <h4 className="text-[15px] font-bold tracking-tight text-danger">{t("st.deleteAccount")}</h4>
            {privacy?.deletionDueBy ? (
              <>
                <p className="mt-2 text-[15px] leading-[1.5] text-soft">
                  {t("st.deletePending").replace("{date}", new Date(privacy.deletionDueBy).toLocaleDateString("de-DE"))}
                </p>
                <button
                  onClick={() => void cancelDeletion()}
                  disabled={busy}
                  className="mt-4 w-full rounded-full bg-fill py-3 text-base font-semibold text-ink transition disabled:opacity-40"
                >
                  {t("st.deleteCancel")}
                </button>
              </>
            ) : (
              <>
                <p className="mt-2 text-[15px] leading-[1.5] text-soft">
                  {privacy?.isCompanyOwner ? t("st.ownerDeleteInfo") : t("st.enterEmail")}
                </p>
                <input
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  placeholder={userEmail}
                  autoCapitalize="none"
                  className={`${inputCls} mt-3`}
                  aria-label={t("st.emailConfirm")}
                />
                {error && <ErrorNote>{error}</ErrorNote>}
                <button
                  onClick={() => void deleteAccount()}
                  disabled={busy || deleteConfirm.trim().toLowerCase() !== userEmail.toLowerCase()}
                  className="mt-4 w-full rounded-full bg-danger py-3 text-base font-semibold text-white transition disabled:opacity-40"
                >
                  {privacy?.isCompanyOwner ? t("st.ownerDeleteBtn") : t("st.deleteForever")}
                </button>
              </>
            )}
          </section>
        </div>
      );
    }

    if (panel === "standort") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.standort")} />
          {/* Team-Paket (13.12.2026): eigene Wahl zuerst — Live an/aus und
              wer es sehen darf; darunter die Freigabe durch den Admin. */}
          <LocationVisibilityPanel />
          <LocationConsentPanel userEmail={userEmail} />
        </div>
      );
    }

    if (panel === "benachrichtigungen") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.benachrichtigungen")} />
          <div className="mt-6">
            <PushPanel isAdmin={isAdmin} />
          </div>
        </div>
      );
    }

    if (panel === "konnektoren") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.connectAi")} />
          <div className="mt-6">
            <ConnectorsView />
          </div>
        </div>
      );
    }

    if (panel === "lizenzen") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.licenses")} />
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
          <p className="mt-4 text-[14px] text-faint">{t("st.frameworkNote")}</p>
          <p className="mt-2 text-[14px] text-faint">{t("st.aiNote")} <a href="/datenschutz" target="_blank" rel="noreferrer" className="underline underline-offset-4">{t("ai.ok.more")}</a></p>
        </div>
      );
    }

    if (panel === "tarif") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("nav.plans")} />
          <TarifPanel />
          <LifecyclePanel userEmail={userEmail} onLogout={onLogout} />
        </div>
      );
    }

    if (panel === "erscheinungsbild") {
      const options: { id: ThemeMode; label: string; hint: string }[] = [
        { id: "hell", label: t("settings.themeLight"), hint: t("settings.themeLightHint") },
        { id: "dunkel", label: t("settings.themeDark"), hint: t("settings.themeDarkHint") },
        { id: "system", label: t("settings.themeSystem"), hint: t("settings.themeSystemHint") },
      ];
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.erscheinungsbild")} />
          <div className="mt-6">
            <ChoiceTiles
              options={options.map((o) => ({ id: o.id, label: o.label, visual: <ThemePreview mode={o.id} /> }))}
              value={themeMode}
              activeLabel={t("settings.active")}
              onChange={(id) => {
                setThemeMode(id);
                setThemeModeState(id);
              }}
            />
          </div>
          <p key={themeMode} className="mt-5 animate-rise text-center text-[15px] font-medium text-soft">
            {options.find((o) => o.id === themeMode)?.hint}
          </p>
          <AccentPicker />
          {/* Zeichen-Stil: Linie (Standard) oder die 3D-Zeichen, pro Gerät. */}
          <section className="mt-8" aria-label={t("settings.icons")}>
            <h3 className="text-[17px] font-bold tracking-tight">{t("settings.icons")}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {(["linie", "3d"] as IconStyle[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={iconStyle === v}
                  onClick={() => { setIconStyle(v); setIconStyleState(v); }}
                  className={`flex flex-col items-center gap-2.5 rounded-[22px] px-4 py-5 text-[15.5px] font-bold transition ${iconStyle === v ? "bg-ink text-paper" : "bg-fill text-ink"}`}
                >
                  <span className="flex items-center gap-3" aria-hidden>
                    {["home", "kalender", "team"].map((n) => (
                      // „./" im Pfad: so greift der Hell/Dunkel- und Stil-Tausch aus zeichen.css hier nicht, die Vorschau zeigt genau ihren Stil.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={n} className="keep-icon" src={`/icons3d/${v === "3d" ? "glas/" : "./"}${(iconStyle === v) !== isDarkNow ? "dunkel/" : ""}${n}.png`} alt="" width={30} height={30} />
                    ))}
                  </span>
                  {t(v === "3d" ? "settings.icons3d" : "settings.iconsLine")}
                </button>
              ))}
            </div>
          </section>
          <p className="mt-6 text-sm font-medium text-soft">
            {t("settings.themeNote")}
          </p>
        </div>
      );
    }

    if (panel === "loehne") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={tarifStand?.isOwner ? t("st.wages") : t("st.earnings")} />
          <WagesPanel className="mt-6" />
        </div>
      );
    }

    if (panel === "adminwechsel") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.transferAdmin")} />
          <AdminTransferPanel className="mt-6" />
        </div>
      );
    }

    if (panel === "kinutzung") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.aiUsage")} />
          <AiUsagePanel className="mt-6" />
        </div>
      );
    }

    if (panel === "downloads") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.downloads")} />
          <AccountDownloads className="mt-6" />
        </div>
      );
    }

    if (panel === "geraete") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.geraete")} />
          <p className="mt-4 text-[14.5px] leading-snug text-soft">
            {t("st.devicesHint")}
          </p>
          <ul className="mt-5 flex flex-col gap-2.5">
            {(deviceSessions || []).map((s2) => (
              <li key={s2.sid} className="flex items-center gap-3 rounded-card bg-white p-4 card-soft">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-[15.5px] font-bold tracking-tight">
                    {s2.device}
                    {s2.current && (
                      <span className="rounded-full px-2 py-0.5 text-[14px] font-bold tg tg-blue">
                        {t("st.thisDevice")}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[14px] font-medium text-soft">
                    {t("st.lastActive", {
                      when: `${new Date(s2.lastSeenAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}, ${t("time.clock", { time: new Date(s2.lastSeenAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false }) })}`,
                    })}
                  </span>
                </span>
                {!s2.current && (
                  <button
                    type="button"
                    onClick={() => void revokeSession(s2.sid)}
                    className="shrink-0 rounded-full bg-fill px-4 py-2 text-[14px] font-semibold text-danger transition hover:bg-danger/10"
                  >
                    {t("st.signOut")}
                  </button>
                )}
              </li>
            ))}
            {deviceSessions === null && <li><WordLoader size={24} inline /></li>}
            {deviceSessions !== null && deviceSessions.length === 0 && (
              <li className="text-sm text-soft">{t("st.noSessions")}</li>
            )}
          </ul>
          <AccountDownloads only={["security"]} className="mt-5" />
          {deviceSessions && deviceSessions.length > 1 && (
            <button
              type="button"
              onClick={() => void revokeOthers()}
              className="mt-5 w-full rounded-full bg-fill py-3 text-[14.5px] font-semibold text-danger transition hover:bg-danger/10"
            >
              {t("st.signOutOthers")}
            </button>
          )}
        </div>
      );
    }

    if (panel === "sprache") {
      return (
        <div className={layout === "page" ? "w-full max-w-2xl" : undefined}>
          <BackButton arrow={layout === "page"} onClick={() => setPanel("main")} title={t("settings.sprache")} />
          <ul className="mt-6 flex flex-col rounded-card bg-white px-5 py-1 card-soft">
            {LANGS.map((l) => (
              <li key={l}>
                <button
                  type="button"
                  onClick={() => setLang(l, false)}
                  className="flex w-full items-center gap-4 py-3.5 text-left"
                  aria-pressed={lang === l}
                  lang={l}
                >
                  <LangFlag lang={l} size={36} />
                  <span className="flex-1">
                    <span className="block text-[16px] font-semibold tracking-tight">{LANG_NAMES[l]}</span>
                    <span className="block text-[14px] font-medium text-soft">{LANG_SAMPLE[l]}</span>
                  </span>
                  {lang === l && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white" aria-label={t("settings.active")}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M4 12.5l5 5L20 6.5" />
                      </svg>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm font-medium text-soft">{t("settings.langHint")}</p>
        </div>
      );
    }
    return null;
  };
  const inside = show(wide && panel === "main" ? "profil" : panel);
  if (inside && !wide) return inside;

  const page = layout === "page";
  const tarif = tarifStand ? TARIFE[tarifStand.tarif] : null;
  const list = (
    <div ref={rootRef} className={page ? "st-page w-full pb-10" : wide ? "st-liste" : "relative pb-10"}>
      {/* Grosser fetter Titel (nur Sheet — in der Seiten-Ansicht trägt
          die Shell-Kopfzeile den Titel bereits). */}
      {!page && <h2 className="pt-7 text-title font-bold">{t("nav.settings")}</h2>}

      {/* TARIF-KARTE (Muse-Vorlage: die grosse Karte unter dem Titel
          ist der Plan-Block — hier der echte aktuelle Tarif mit
          Status und dem Verwalten-Link in Primär). */}
      <section className={`${page ? "st-plan" : "st-tarif mt-6"} rounded-card bg-white p-5 card-soft`}>
        <h3 className="text-[21px] font-bold leading-tight tracking-tight">
          {tarif ? `Stundello ${tarif.name}` : t("settings.yourPlan")}
        </h3>
        <p className="mt-1.5 text-[15px] font-medium leading-snug text-soft">
          {!tarifStand
            ? t("settings.oneMoment")
            : tarifStand.tarif === "free"
              ? t("settings.freeNote")
              : `${tarifStand.tarifSeit ? t("settings.activeSince", { date: new Date(tarifStand.tarifSeit).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) }) : t("settings.activeWord")} · ${preisLabelFuer(tarifStand.tarif, { tarif: tarifStand.tarif })}`}
        </p>
        {tarifStand?.companyName && (
          <p className="mt-1 text-[15px] font-medium leading-snug text-soft">
            {tarifStand.companyName}
            {tarifStand.memberCount ? ` · ${tarifStand.memberCount} ${tarifStand.memberCount === 1 ? t("settings.member") : t("settings.members")}` : ""}
          </p>
        )}
        <div className="mt-4 pt-1">
          <button
            type="button"
            onClick={() => setPanel("tarif")}
            className="text-[15.5px] font-semibold text-primary transition hover:opacity-70"
          >
            {t("settings.managePlan")}
          </button>
        </div>
      </section>

      {/* GRUPPE 1 — Konto & Verbindung (Muse-Vorlage, Karte 1). */}
      <div className="mt-5">
        <GroupCard>
          <GroupRow icon="profil" title={t("settings.profil")} first on={wide && (panel === "profil" || panel === "main")} onClick={() => setPanel("profil")} />
          <GroupRow icon="calendar" title={t("settings.verfuegbarkeit")} on={wide && (panel === "verfuegbarkeit")} onClick={() => setPanel("verfuegbarkeit")} />
          {tarifStand?.companyName && (
            <GroupRow icon="loehne" title={tarifStand.isOwner ? t("settings.wages") : t("settings.earnings")} on={wide && (panel === "loehne")} onClick={() => setPanel("loehne")} />
          )}
          {MARKET_ON && <GroupRow icon="profil" title={t("pk.mine")} onClick={() => { try { sessionStorage.setItem("schifta:market-card", "1"); } catch { /* ohne Speicher öffnet sich nur der Marktplatz */ } window.dispatchEvent(new Event("schifta:close-settings")); window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "market" } })); window.dispatchEvent(new Event("schifta:market-card")); }} />}
          {MARKET_ON && <GroupRow icon="loehne" title={t("section.market")} onClick={() => { window.dispatchEvent(new Event("schifta:close-settings")); window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "market" } })); }} />}
          <GroupRow icon="plug" title={t("settings.konnektoren")} on={wide && (panel === "konnektoren")} onClick={() => setPanel("konnektoren")} control={<span className="st-ki" aria-hidden>{(["claude", "openai", "meta", "cursor"] as const).map((b) => <i key={b}><BrandLogo id={b} size={17} /></i>)}<i className="is-plus">+</i></span>} />
          {tarifStand?.isOwner && (
            <GroupRow icon="kinutzung" title={t("settings.aiUsage")} on={wide && (panel === "kinutzung")} onClick={() => setPanel("kinutzung")} />
          )}
          {tarifStand?.isOwner && (
            <GroupRow icon="importieren" title={t("settings.importData")} onClick={() => setImportOpen(true)} />
          )}
          {tarifStand?.isOwner && (
            <GroupRow icon="profil" title={t("settings.transferAdmin")} on={wide && (panel === "adminwechsel")} onClick={() => setPanel("adminwechsel")} />
          )}
          <GroupRow icon="geraete" title={t("settings.geraete")} on={wide && (panel === "geraete")} onClick={() => setPanel("geraete")} />
          <GroupRow icon="downloads" title={t("settings.downloads")} on={wide && (panel === "downloads")} onClick={() => setPanel("downloads")} />
          <GroupRow icon="shield" title={t("settings.datenschutz")} on={wide && (panel === "datenschutz")} onClick={() => setPanel("datenschutz")} />
          <GroupRow icon="pin" title={t("settings.location")} on={wide && (panel === "standort")} onClick={() => setPanel("standort")} />
        </GroupCard>
      </div>

      {/* GRUPPE 2 — App (Muse-Vorlage, Karte 2). */}
      <div className="mt-5">
        <GroupCard>
          <GroupRow icon="bell" title={t("settings.benachrichtigungen")} first on={wide && (panel === "benachrichtigungen")} onClick={() => setPanel("benachrichtigungen")} />
          <GroupRow icon="brush" title={t("settings.erscheinungsbild")} on={wide && (panel === "erscheinungsbild")} onClick={() => setPanel("erscheinungsbild")} />
          {tarifStand?.isOwner && (
            <>
              <GroupRow icon="kinutzung" title={t("settings.homeKis")} control={<HomeCardSwitch id="kis" label={t("settings.homeKis")} />} />
              <GroupRow icon="profil" title={t("settings.homeFirstSteps")} control={<HomeCardSwitch id="firstSteps" label={t("settings.homeFirstSteps")} />} />
            </>
          )}
          <GroupRow icon="globe" title={t("settings.sprache")} on={wide && (panel === "sprache")} onClick={() => setPanel("sprache")} control={<span className="flex shrink-0 items-center gap-1.5 text-[14px] font-semibold text-soft">{LANG_NAMES[lang]}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-faint"><path d="M9 5l7 7-7 7" /></svg></span>} />
          <GroupRow icon="file" title={t("settings.licenses")} on={wide && (panel === "lizenzen")} onClick={() => setPanel("lizenzen")} />
          {/* Hilfe geht mit einem Tipp an uns: dasselbe Fenster wie beim Schütteln (ProblemHost). */}
          <GroupRow icon="hilfe" title={t("settings.help")} onClick={() => meldeProblem()} />
          {/* Docs-Zugang: die Stundello-Docs auf der Website. */}
          <GroupRow icon="book" title={t("settings.docs")} href="/docs" />
          <GroupRow
            icon="play"
            title={t("settings.intro")}
            onClick={() => window.dispatchEvent(new CustomEvent("schifta:open-onboarding"))}
          />
        </GroupCard>
      </div>

      {/* GRUPPE 3 — Gerät & Konto schliessen. */}
      <div className="mt-5">
        <GroupCard>
          <GroupRow
            icon="trash"
            title={cacheState === "done" ? t("settings.cacheCleared") : t("settings.clearCache")}
            first
            onClick={cacheState === "done" ? undefined : () => setCacheState("confirm")}
          />
          <GroupRow icon="logout" title={t("nav.logout")} danger onClick={onLogout} />
        </GroupCard>
      </div>

      {cacheState === "confirm" && (
        <div className="mt-5 rounded-card bg-white p-5 card-soft">
          <p className="text-[15px] font-semibold tracking-tight">{t("settings.cacheQ")}</p>
          <p className="mt-1 text-sm text-soft">{t("settings.cacheHint")}</p>
          <div className="mt-4 flex gap-2">
            <button onClick={() => setCacheState("idle")} className="flex-1 rounded-full bg-fill py-2.5 text-sm font-semibold transition hover:bg-line">
              {t("common.cancel")}
            </button>
            <button onClick={() => void clearCache()} className="flex-1 rounded-full bg-danger py-2.5 text-sm font-semibold text-white">
              {t("common.delete")}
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
  if (!wide) return list;
  // Am Rechner wie in Claude (Stefan, 29.12.2026): links die Liste, rechts der Inhalt. Nichts klappt auf, nichts springt.
  return (
    <div className="st-zwei">
      <nav aria-label={t("nav.settings")}>{list}</nav>
      <section key={panel}>{inside}</section>
    </div>
  );
}

/**
 * Tarif-Bereich der Einstellungen (Stefan, 11.12.2026): Wechsel über
 * PATCH /api/company/tarif, Preise aus lib/tarif.ts. Nur der Inhaber
 * bucht, und zwar für die ganze Firma.
 */
function TarifPanel() {
  return (
    <div className="mt-5">
      <TarifCards wide />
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
  const { t, locale } = useT();
  type Member = { name: string; email: string; memberRole: string };
  const [stand, setStand] = useState<{
    companyName: string;
    isOwner: boolean;
    members: Member[];
    cancelledAt?: string;
    cancelEffectiveAt?: string;
  } | null>(null);
  const [confirm, setConfirm] = useState<"" | "leave" | "cancel" | `remove:${string}`>("");
  const [churn, setChurn] = useState<ChurnValue>({ reason: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // Zugang beenden: erst die Vorschau auf die geplanten Einsätze (EndDialog), dann das Ende.
  const [ending, setEnding] = useState<EndWhat | null>(null);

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
        setNote(t("st.left"));
        window.dispatchEvent(new Event("schifta:company-changed"));
        setTimeout(onLogout, 1200);
        return;
      }
      setNote(
        action === "cancel"
          ? t("st.cancelledNote", { date: d?.effectiveAt ? new Date(d.effectiveAt).toLocaleDateString(locale) : t("st.monthEnd") })
          : action === "cancel.undo"
            ? t("st.cancelUndone")
            : t("st.doneLogged"),
      );
      void load();
    } else {
      setNote(d?.error || t("common.tryAgain"));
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
      <h3 className="text-[17px] font-bold tracking-[-0.01em]">{t("st.adminLegal")}</h3>
      <p className="mt-1 text-[14px] font-medium leading-snug text-soft">
        {t("st.adminLegalHint")}
      </p>

      {stand.isOwner && others.length > 0 && (
        <div className="mt-4">
          <p className="text-[14px] font-bold uppercase tracking-[0.02em] text-faint">{t("st.removeMembers")}</p>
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
                    onClick={() => setEnding({ kind: "member", email: m.email, name: m.name })}
                    className="shrink-0 rounded-full bg-white px-3.5 py-1.5 text-[14px] font-bold text-danger shadow-sm transition disabled:opacity-50"
                  >
                    {t("st.remove")}
                  </button>
                </div>
                {confirm === `remove:${m.email}` && (
                  <div className={confirmBox}>
                    <p className="text-[14px] font-medium leading-snug">
                      {t("st.removeConfirm", { name: m.name })}
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button type="button" disabled={busy} onClick={() => void act("member.remove", { email: m.email })} className={confirmBtn}>
                        {t("st.yesRemove")}
                      </button>
                      <button type="button" onClick={() => setConfirm("")} className={cancelBtn}>
                        {t("common.cancel")}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <EndDialog
            what={ending}
            heirs={stand.members.filter((x) => x.memberRole !== "client" && x.email !== (ending?.kind === "member" ? ending.email : "")).map((x) => ({ email: x.email, name: x.name }))}
            onClose={() => setEnding(null)}
            onDone={() => { setNote(t("st.doneLogged")); void load(); }}
          />
        </div>
      )}

      {!stand.isOwner && (
        <div className="mt-4">
          {confirm === "leave" ? (
            <div className={confirmBox}>
              <p className="text-[14px] font-medium leading-snug">
                {t("st.leaveConfirm", { company: stand.companyName })}
              </p>
              <div className="mt-2.5 flex gap-2">
                <button type="button" disabled={busy} onClick={() => void act("leave")} className={confirmBtn}>
                  {t("st.yesLeave")}
                </button>
                <button type="button" onClick={() => setConfirm("")} className={cancelBtn}>
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => setConfirm("leave")} className={dangerBtn}>
              {t("st.leaveCompany")}
            </button>
          )}
        </div>
      )}

      {stand.isOwner && (
        <div className="mt-4">
          <p className="text-[14px] font-bold uppercase tracking-[0.02em] text-faint">{t("st.cancelSub")}</p>
          {stand.cancelledAt ? (
            <>
              <p className="mt-2 rounded-2xl bg-fill px-4 py-3 text-[14px] font-medium leading-snug">
                {t("st.cancelledUntil", { date: stand.cancelEffectiveAt ? new Date(stand.cancelEffectiveAt).toLocaleDateString(locale) : t("st.monthEnd") })}
              </p>
              <button type="button" disabled={busy} onClick={() => void act("cancel.undo")} className="mt-2.5 w-full rounded-full bg-fill py-3 text-[14.5px] font-semibold text-soft transition hover:bg-line disabled:opacity-50">
                {t("st.undoCancel")}
              </button>
            </>
          ) : confirm === "cancel" ? (
            <div className={confirmBox}>
              <p className="text-[14px] font-medium leading-snug">
                {t("st.cancelConfirm", { company: stand.companyName })}
              </p>
              <div className="mt-4">
                <ChurnAsk value={churn} onChange={setChurn} />
              </div>
              <div className="mt-4 flex gap-2">
                <button type="button" disabled={busy} onClick={() => void act("cancel", { reason: churn.reason, reasonNote: churn.note })} className={confirmBtn}>
                  {t("st.yesCancel")}
                </button>
                <button type="button" onClick={() => setConfirm("")} className={cancelBtn}>
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => setConfirm("cancel")} className={`${dangerBtn} mt-2`}>
              {t("st.cancelSubEnd")}
            </button>
          )}
        </div>
      )}

      {note && <p className="mt-3 rounded-2xl bg-secondary-soft px-4 py-3 text-[14px] font-medium">{note}</p>}
    </section>
  );
}
