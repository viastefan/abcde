"use client";

import { isValidElement, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { TARIFE, preisLabelFuer, tarifIdOf, type TarifId } from "@/lib/tarif";
import { FarbenPersonSync, RoleHaloAvatar, RoleMark } from "./RoleHalo";
import WishButton from "./WishButton";
import Logo from "./Logo";
import { roleKindOf, type RoleKind } from "@/lib/rolehalo";
import { setAdminEmail } from "@/lib/admin-ring";
import PreiseSheet from "./PreiseSheet";
import type { MemberRole, Shift, UserRole } from "@/lib/types";
import Avatar from "./Avatar";
import WelcomeSplash from "./WelcomeSplash";
import SpellOverlay from "./SpellOverlay";
import ShiftEndOverlay from "./ShiftEndOverlay";
import InviteSheetHost, { INVITE_EVENT } from "./InviteSheet";
import CreateMenuSheet, { CREATE_EVENT, GO_TIMESHEET_EVENT, type CreateKind } from "./CreateMenuSheet";
import AppSearchSheet from "./AppSearchSheet";
import ConnectorWelcomeSheet from "./ConnectorWelcomeSheet";
import { GlobalProjectCreateSheet, CREATE_PROJECT_EVENT } from "./ProjectCreateSheet";
import AppTopBar from "./AppTopBar";
import FloatingTabBar from "./FloatingTabBar";
import NotificationsBell from "./NotificationsBell";
import InspectionsView from "./InspectionsView";
// AiComposer-Import geparkt (Eingabefeld ausgeblendet, Stefan 19:24 Uhr):
// import AiComposer from "./AiComposer";
// AppComposer geparkt (14.12.2026): nicht mehr im Dashboard.
import HomeView, { type HomeSection } from "./HomeView";
import Clock from "./Clock";
import WeekView from "./WeekView";
import QuickTaskHost, { QUICK_TASK_EVENT } from "./QuickTask";
import PersonMenuHost from "./PersonMenu";
import { AiSignDock, AiSignHost } from "./AiSign";
import TeamCalendar from "./TeamCalendar";
import ContractsView from "./ContractsView";
import InvoicesView from "./InvoicesView";
import WalkView from "./WalkView";
import AdminView from "./AdminView";
import InboxView from "./InboxView";
import ChatView from "./ChatView";
import TasksManageView from "./TasksManageView";
import AbsencesView from "./AbsencesView";
import MaterialsView from "./MaterialsView";
import AccountDownloads from "./PdfShare";
import FormsView from "./FormsView";
import DevicesView from "./DevicesView";
import DocumentsView from "./DocumentsView";
import SettingsView from "./SettingsView";
import GameView from "./GameView";
import AssignView from "./AssignView";
import ObjectsView from "./objects/ObjectsView";
import ObjectIcon from "./ObjectIcon";
import Onboarding from "./Onboarding";
import RoleBadge from "./RoleBadge";
import { roleBadgeLabel } from "@/lib/rolebadge";
import { noteServerTime } from "@/lib/servertime";
import { startQueueSync } from "@/lib/offlinequeue";
import Sheet from "./Sheet";
import { useReorder } from "@/lib/useReorder";
import { useT } from "@/lib/i18n/client";

export type Tab = "home" | "inbox" | "schedule" | "timesheet" | "chat" | "admin";
type Section = HomeSection | "contracts" | "invoices" | "walk" | "inspections" | "devices" | "documents" | "objects";

const ICONS: Record<string, ReactNode> = {
  home: <path d="M4 11.5L12 4l8 7.5M6 10v9.5h12V10" />,
  // Hinweise (Bündel 10): Glocke = System-Meldungen — klar getrennt
  // vom Chat (Sprechblase = Nachrichten ans Team).
  inbox: (
    <>
      <path d="M18 16.2H6c.8-1.3 1.4-2.5 1.4-4.7a4.6 4.6 0 0 1 9.2 0c0 2.2.6 3.4 1.4 4.7Z" />
      <path d="M10.2 19.5a1.9 1.9 0 0 0 3.6 0" />
    </>
  ),
  schedule: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4" />
    </>
  ),
  timesheet: (
    <>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 9.5V13l2.5 2M9.5 3.5h5" />
    </>
  ),
  chat: (
    <>
      <path d="M20 4.5H4v11h4.5V20L13 15.5h7z" />
      <path d="M7.5 8.5h9M7.5 11.5h5.5" />
    </>
  ),
  admin: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5M16 5.8a3.2 3.2 0 1 1 0 5.9M17.5 15.3c1.7.6 2.7 1.9 3 4.2" />
    </>
  ),
  tasks: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2.5" />
      <path d="M9 4.5V3h6v1.5M9 10h6M9 13.5h6M9 17h4" />
    </>
  ),
  inspection: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2.5" />
      <path d="M9 4.5V3h6v1.5M9 13.5l2.2 2.2L15.5 11" />
    </>
  ),
  contracts: (
    <>
      <path d="M6 3.5h8L19 8.5v12H6z" />
      <path d="M13.5 3.5v5.5H19M9 13h6M9 16.5h6" />
    </>
  ),
  invoices: (
    <>
      <path d="M6 3.5h12V20l-2-1.4L14 20l-2-1.4L10 20l-2-1.4L6 20z" />
      <path d="M9 8h6M9 11.5h6" />
    </>
  ),
  walk: (
    <>
      <path d="M12 21s-6.5-5.4-6.5-10.4a6.5 6.5 0 1 1 13 0C18.5 15.6 12 21 12 21z" />
      <circle cx="12" cy="10.8" r="2.4" />
    </>
  ),
  devices: (
    <>
      <rect x="4" y="7" width="16" height="11" rx="2.5" />
      <path d="M8.5 18.5 10 21h4l1.5-2.5M8 11.5h8" />
    </>
  ),
  documents: (
    <>
      <path d="M6 3.5h8L19 8.5v12H6z" />
      <path d="M13.5 3.5v5.5H19" />
    </>
  ),
  fortschritt: (
    <>
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
      <path d="M7 6H4.5a2.5 2.5 0 0 0 2.6 4.5" />
      <path d="M17 6h2.5a2.5 2.5 0 0 1-2.6 4.5" />
    </>
  ),
  assign: (
    <>
      <path d="M12 3l1.7 4.6L18 9.3l-4.3 1.7L12 15.6l-1.7-4.6L6 9.3l4.3-1.7z" />
      <path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.24.6.86 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" />
    </>
  ),
};

/* 3D-Icons für ALLE Sidebar-Einträge (Stefan, 12.12.2026, 11:13 Uhr):
   Echte farbige Clay-3D-Icons im selben Stil wie die Sanduhr —
   ersetzt die dünnen Linien-Icons in der Sidebar (mobil + Desktop).
   Schlüssel = ICONS-Schlüssel, damit jede Konstruktionsstelle per
   icon3d() umschalten kann. */
const ICON3D: Record<string, string> = {
  home: "/icons3d/home.png",
  inbox: "/icons3d/glocke.png",
  schedule: "/icons3d/kalender.png",
  timesheet: "/icons3d/uhr.png",
  chat: "/icons3d/chat.png",
  admin: "/icons3d/team.png",
  tasks: "/icons3d/aufgaben.png",
  inspection: "/icons3d/kontrolle.png",
  contracts: "/icons3d/vertrag.png",
  invoices: "/icons3d/rechnung.png",
  walk: "/icons3d/rundgang.png",
  devices: "/icons3d/geraet.png",
  documents: "/icons3d/dokumente.png",
  fortschritt: "/icons3d/pokal.png",
  assign: "/icons3d/zauber.png",
  settings: "/icons3d/einstellungen.png",
  objects: "/icons3d/objekte.png",
};

function icon3d(key: string, size = 27): ReactNode {
  const src = ICON3D[key];
  if (!src) return ICONS[key];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" aria-hidden className="object-contain" style={{ width: size, height: size }} />
  );
}

/** Zusätzliche Suchwörter je Tab (unsichtbar, nur für die Suche). */
const TAB_WORDS: Partial<Record<Tab, string>> = {
  home: "start übersicht dashboard schicht beginnen neu starten uhr",
  inbox: "hinweise benachrichtigungen meldungen",
  schedule: "kalender plan schichten dienstplan",
  timesheet: "zeit stunden woche historie stundenzettel",
  chat: "nachrichten schreiben",
  admin: "team mitarbeiter personen einladen",
};

/** Einstellungs-Panels als Such-Ziele. */
const SETTINGS_TARGETS: { key: string; label: string; kind: "settings"; icon: string; words?: string }[] = [
  { key: "profil", label: "Profil", kind: "settings", icon: "/icons3d/einstellungen.png", words: "name foto bild passwort konto" },
  { key: "verfuegbarkeit", label: "Verfügbarkeit & Pensum", kind: "settings", icon: "/icons3d/kalender.png", words: "stunden zeiten wann" },
  { key: "konnektoren", label: "Konnektoren", kind: "settings", icon: "/icons3d/zauber.png", words: "ki claude chatgpt mcp verbinden" },
  { key: "geraete", label: "Geräte & Sitzungen", kind: "settings", icon: "/icons3d/geraet.png", words: "abmelden handy login" },
  { key: "datenschutz", label: "Datenschutz", kind: "settings", icon: "/icons3d/kontrolle.png", words: "daten export löschen dsgvo" },
  { key: "standort", label: "Standort-Freigabe", kind: "settings", icon: "/icons3d/rundgang.png", words: "gps ort live" },
  { key: "benachrichtigungen", label: "Benachrichtigungen", kind: "settings", icon: "/icons3d/glocke.png", words: "push mitteilungen" },
  { key: "erscheinungsbild", label: "Erscheinungsbild", kind: "settings", icon: "/icons3d/einstellungen.png", words: "dunkel hell modus theme darkmode" },
  { key: "sprache", label: "Sprache", kind: "settings", icon: "/icons3d/chat.png", words: "deutsch englisch language" },
  { key: "tarif", label: "Tarif", kind: "settings", icon: "/icons3d/preise.png", words: "preise abo plus ultra bezahlen" },
];

const TAB_LABELS: Record<Tab, string> = {
  home: "Dashboard",
  // „Hinweise" statt „Inbox" (Bündel 10): System-Meldungen hier,
  // Team-Nachrichten im Chat — der Name sagt den Unterschied.
  inbox: "Inbox",
  schedule: "Kalender",
  // Sidebar-Eintrag heisst ab jetzt „Neu starten" (Stefan, 23:47 Uhr):
  // Der oberste Platz mit der Sanduhr ist der START — die Bezeichnung
  // folgt der Handlung. (Die Ansicht selbst bleibt der Zeiten-Bereich.)
  timesheet: "Stundenzettel",
  chat: "Chat",
  admin: "Team",
};

const SECTION_TITLES: Record<Section, string> = {
  tasks: "Aufgaben",
  absences: "Abwesenheit",
  materials: "Materialbestellung",
  forms: "Formulare",
  contracts: "Verträge",
  invoices: "Rechnungen",
  walk: "Rundgang",
  inspections: "Kontrolle",
  devices: "Geräte",
  documents: "Dokumente",
  settings: "Einstellungen",
  fortschritt: "Fortschritt",
  assign: "Auto-Einteilung",
  objects: "Objekte",
  more: "Mehr",
};

function TabIcon({ icon, size = 20 }: { icon: ReactNode; size?: number }) {
  // Bild-Icons (3D-PNGs wie die Sanduhr am „Neu starten") duerfen NICHT
  // in ein <svg> gewickelt werden: Ein <img> innerhalb eines <svg>
  // rendert der Browser mit 0x0 — genau so blieb die Sanduhr in beiden
  // Sidebar-Varianten unsichtbar (Befund + Fix 12.12.2026). Bild-Icons
  // tragen ihre Groesse selbst (h-7 w-7) und laufen unveraendert durch.
  if (isValidElement(icon) && (icon.type === "img" || icon.type === "span" || typeof icon.type === "function")) {
    return <span className="grid shrink-0 place-items-center">{icon}</span>;
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {icon}
    </svg>
  );
}

/** Menü-Knopf oben rechts (drei Punkte, ruhiger Ring-Knopf wie die Glocke). */
/**
 * Einheitlicher Menü-Knopf (Stefan, 11.12.2026): KEINE 3-Punkte-Menüs
 * mehr — überall in der App derselbe weiche Kreis-Button mit Chevron
 * (ruhig, hochmodern). Er öffnet je nach Kontext das Pop-up (Desktop)
 * oder das Sheet/die Seitenleiste (Mobil) — die Sprache bleibt gleich.
 */
export function ChevronMenuButton({
  onClick,
  open = false,
  label = "Menü",
  buttonRef,
}: {
  onClick: () => void;
  open?: boolean;
  label?: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={open}
      className="grid h-10 w-10 place-items-center rounded-full bg-fill text-soft ring-1 ring-line transition hover:text-ink"
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`}
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
  );
}

function MenuButton({ onClick }: { onClick: () => void }) {
  // Kopf-Regel (Stefan, 16:26 Uhr): LINKS im Header das Menü-Icon als
  // ZWEI STRICHE (Muse-/Claude-App-Muster) — der frühere Pfeil fliegt
  // raus. Rechts sitzen die Benachrichtigungen (Glocke).
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Menü öffnen"
      className="grid h-10 w-10 place-items-center rounded-full bg-white/60 text-ink shadow-sm backdrop-blur-md transition hover:bg-white/85 active:scale-95"
    >
      <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
        <path d="M4 9h16M4 15h16" />
      </svg>
    </button>
  );
}

const LOGOUT_ICON = (
  <>
    <path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
    <path d="M16 17l5-5-5-5M21 12H9" />
  </>
);

export type NavItem = {
  key: string;
  label: string;
  icon: ReactNode;
  badge?: number;
  active: boolean;
  go: () => void;
};

const sbRowCls = (active: boolean) =>
  // Aktiv-Zustand exakt wie bei Muse (Stefan, 12.12.2026, 11:33 Uhr):
  // volle PILLE (Stadium-Form, komplett runde Enden), grosszügiges
  // Innen-Padding (px-4), als Pille in der Leiste eingesetzt — die
  // Zeilen selbst sind ebenfalls pillenförmig angelegt, damit nichts
  // springt; inaktiv bleibt der Grund transparent.
  `flex h-[50px] w-full items-center gap-3.5 rounded-full px-4 text-left text-[16px] font-semibold tracking-tight transition-colors duration-75 ${
    active ? "sel-on" : "text-ink hover:bg-white"
  }`;

/**
 * Seitenleiste (Feinschliff 11.12.2026, exakt nach Stefans Referenz —
 * Claude-App): fährt von LINKS ein, die App-Seite schiebt als
 * gerundeter Container mit (siehe .sb-page in globals.css). Inhalt:
 * Identität oben, Navigation + Bereiche mit großzügigen Zeilen und
 * Icons links, unten abgesetzt Preise / Einstellungen / Admin
 * (kein Abmelde-Knopf — der steckt in den Einstellungen + Konto-Sheet).
 * Helles System (Creme-Grund, Weiß-Zeilen, Primär-Blau aktiv).
 * Schließen: Tipp auf die sichtbare Seite, Wisch nach links, Escape.
 * Nur mobil — am Desktop steht die feste Seitenleiste der Shell.
 */
function SidebarNav({
  open,
  onClose,
  companyName,
  userName,
  userEmail,
  userAvatarUrl,
  isAdmin,
  roleKind = "worker",
  items,
  sections,
  settingsLabel: settingsLabelIn,
  onSettings,
  onAdmin,
  onCreate,
  onRewards,
  onOpenSwitcher,
  onSearch,
}: {
  open: boolean;
  onClose: () => void;
  companyName?: string | null;
  userName: string;
  userEmail: string;
  userAvatarUrl?: string;
  isAdmin: boolean;
  /** Eigene Rolle für das Zeichen oben rechts (Stefan, 13.12.2026, 07:41 Uhr). */
  roleKind?: RoleKind;
  items: NavItem[];
  sections?: NavItem[];
  settingsLabel?: string;
  onSettings?: () => void;
  onAdmin?: () => void;
  /** Plus-Pille in der unteren Zeile (alle Rollen, seit 12.12.2026, 14:14 Uhr). */
  onCreate?: () => void;
  /** Belohnungs-Karte ganz unten in der Leiste antippen. */
  onRewards?: () => void;
  /** Chevron am Firmennamen (Wechsler öffnen). */
  onOpenSwitcher?: () => void;
  /** Such-Pille in der unteren Zeile (globale Suche öffnen). */
  onSearch?: () => void;
}) {
  const { t } = useT();
  const settingsLabel = settingsLabelIn ?? t("nav.settings");
  const touchX = useRef<number | null>(null);
  // Bereiche starten eingeklappt; aufgeklappt bleibt es, bis man es
  // selbst wieder schließt. Langes Drücken sortiert die Punkte.
  const navReorder = useReorder("schifta-nav-order");
  const [areasOpen, setAreasOpen] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      const v = localStorage.getItem("schifta-nav-areas");
      if (v === "1" || v === "0") setAreasOpen(v === "1");
    } catch { /* egal */ }
  }, []);
  const toggleAreas = (next: boolean) => {
    setAreasOpen(next);
    try { localStorage.setItem("schifta-nav-areas", next ? "1" : "0"); } catch { /* egal */ }
  };
  const [preiseOpen, setPreiseOpen] = useState(false);
  // Belohnungs-Stand für die Karte ganz unten (Stefan, 12.12.2026,
  // 11:40 Uhr): Coins + Level direkt sichtbar, nicht versteckt.
  const [game, setGame] = useState<{ balance: number; level: number; levelName: string; progress: number } | null>(null);
  // Offline gelegte Stempel (v. a. „Schicht beenden") überall
  // nachsenden — nicht erst, wenn jemand die Uhr-Ansicht öffnet.
  useEffect(() => {
    startQueueSync();
  }, []);
  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/game/me", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const d = await res.json().catch(() => null);
      if (!d || d.enabled === false) return;
      setGame({
        balance: d.balance || 0,
        level: d.level?.level || 1,
        levelName: d.level?.name || "",
        progress: d.level?.progress ?? 0,
      });
    })();
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <>
    {/* Mechanik exakt wie in der Muse-App (Stefan, 12.12.2026,
        11:31 Uhr): Die Leiste liegt als EBENE DARUNTER und bewegt
        sich NICHT — die App-Seite schiebt sich als Karte mit runden
        Ecken über sie (siehe .sb-page in globals.css: konstantes
        translateX, vertikal zentriert, KEIN Scale/Schatten mehr —
        Feinschliff 13:14 Uhr). Kein Panel, das von oben drüberfährt. */}
    <aside
      aria-hidden={!open}
      className={`sb-side fixed inset-y-0 left-0 z-[5] flex w-[var(--sb-w)] flex-col bg-fill lg:hidden ${
        open ? "" : "sb-closed pointer-events-none"
      }`}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchX.current !== null && e.changedTouches[0].clientX - touchX.current < -56) onClose();
        touchX.current = null;
      }}
    >
      {/* Identität (Stefan, 23:43 Uhr + 12.12.2026, 11:19 Uhr):
          KEIN Profilbild, KEINE Personen-/Rollen-Zeile und KEIN X
          mehr oben rechts — oben steht NUR der Firmenname (Struktur-
          Regel: das Unternehmen), sauber gesetzt und etwas grösser.
          Geschlossen wird per Wisch nach links oder Tipp auf die
          sichtbare Seite. Safe-Area oben bleibt: Der Kopf darf nie
          in die Statusleiste laufen. */}
      {/* Kopf (Stefan, 12.12.2026, 11:59 Uhr — Muse-Muster):
          Firmenname etwas GRÖSSER (21 px, extrabold), minimal HÖHER
          (Safe-Area + 1 rem statt 1,25 rem) und mit CHEVRON daneben
          wie beim Konto-/Firmen-Wechsler der Claude-App — Tipp
          öffnet den Wechsler (Admin) bzw. die Gruppen-Ansicht. */}
      <div
        className="flex items-center gap-2 px-5 pb-2"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
      >
        {onOpenSwitcher ? (
          <button
            type="button"
            onClick={onOpenSwitcher}
            className="flex min-w-0 max-w-full items-center gap-1.5 text-left transition active:opacity-70"
            aria-label={t("nav.switchCompany")}
          >
            <span className="block min-w-0 truncate whitespace-nowrap text-[21px] font-extrabold leading-[1.15] tracking-tight">
              {companyName || BRAND.name}
            </span>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-soft">
              <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />
            </svg>
          </button>
        ) : (
          <p className="min-w-0 flex-1 text-[21px] font-extrabold leading-[1.15] tracking-tight [overflow-wrap:anywhere]">
            {companyName || BRAND.name}
          </p>
        )}
        {/* Rollen-Zeichen oben rechts (Stefan, 13.12.2026, 07:41 Uhr —
            NEUE Ansage, ersetzt die frühere „nur Firmenname"-Regel
            für diese Ecke): kleines farbiges Zeichen, Admin dunkler
            als Mitarbeiter. Der Firmenname bleibt der Titel links. */}
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          <WishButton />
          <RoleMark role={roleKind} email={userEmail} name={userName} />
        </span>
      </div>

      {/* Navigation: Die Buttons füllen die Leisten-Breite bis auf
          den GLEICH-ABSTAND (Stefan, 12.12.2026, 13:14 Uhr):
          12 px zur linken Kante und — weil die Inhalts-Karte mit
          12 px Versatz-Verkürzung fährt — auch 12 px vom Button
          bis zur Karte rechts. Deshalb links px-3, rechts KEIN
          Innen-Abstand (pr-0): Der Button endet an der
          Leisten-Kante, die 12 px bis zur Karte trägt der
          Karten-Versatz. */}
      <nav className="flex-1 overflow-y-auto px-5 pb-3 pt-3" aria-label={t("nav.main")}>
        {/* Gruppen-Text „Navigation" ist raus (Stefan, 12.12.2026,
            11:36 Uhr) — die Einträge stehen ohne Beschriftung. */}
        {navReorder.order("m-main", items, (i) => i.key).map((item) => (
          <button
            key={item.key}
            type="button"
            {...navReorder.bind("m-main", item.key, navReorder.order("m-main", items, (i) => i.key).map((i) => i.key))}
            onClick={() => { if (!navReorder.wasDrag()) item.go(); }}
            aria-current={item.active ? "page" : undefined}
            className={`sb-item ${navReorder.isDragging("m-main", item.key) ? "is-lift" : navReorder.active ? "is-wobble" : ""} ${sbRowCls(item.active)}`}
          >
            <TabIcon icon={item.icon} size={21} />
            <span className="flex-1">{item.label}</span>
            {item.badge ? <Badge count={item.badge} /> : null}
          </button>
        ))}
        {sections && sections.length > 0 && (() => {
          const secOpen = areasOpen ?? sections.some((i) => i.active);
          const ordered = navReorder.order("m-areas", sections, (i) => i.key);
          return (
          <>
            <button
              type="button"
              onClick={() => toggleAreas(!secOpen)}
              aria-expanded={secOpen}
              className="flex w-full items-center justify-between px-3 pb-1.5 pt-5 text-[14px] font-semibold text-faint transition-colors hover:text-ink"
            >
              {t("nav.areas")}
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`transition-transform duration-300 ${secOpen ? "rotate-180" : ""}`}>
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            {secOpen && ordered.map((item) => (
              <button
                key={item.key}
                type="button"
                {...navReorder.bind("m-areas", item.key, ordered.map((i) => i.key))}
                onClick={() => { if (!navReorder.wasDrag()) item.go(); }}
                aria-current={item.active ? "page" : undefined}
                className={`sb-item sb-in ${navReorder.isDragging("m-areas", item.key) ? "is-lift" : navReorder.active ? "is-wobble" : ""} ${sbRowCls(item.active)}`}
              >
                <TabIcon icon={item.icon} size={21} />
                <span className="flex-1">{item.label}</span>
              </button>
            ))}
            {/* Belohnungen als letzte Zeile in „Bereiche" (Stefan,
                13.12.2026: Karte weg, geil animiert ganz unten). */}
            {onRewards && (
              <button type="button" onClick={onRewards} className={`sb-rw ${sbRowCls(false)}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons3d/pokal.png" alt="" aria-hidden className="sb-rw-ic" />
                <span className="min-w-0 flex-1">
                  <span className="block">{t("nav.rewards")}</span>
                  {game && (
                    <span className="sb-rw-bar"><i style={{ width: `${Math.max(6, Math.round(game.progress * 100))}%` }} /></span>
                  )}
                </span>
                {game && <span className="sb-rw-coins">{game.balance}</span>}
              </button>
            )}
          </>
          );
        })()}
      </nav>

      {/* Untere Zeile exakt im Muse-Muster (Stefan, 12.12.2026,
          11:31 + 11:32 Uhr): ruhige Zeile aus RUNDEN Buttons und
          einer MITTLEREN PILLE, sauber UNTEN sitzend (wenig Abstand
          zur Unterkante) und LINKS IN DER FLUCHT der Menü-Einträge
          (px-3 wie die Navigation — vorher px-5 und zu hoch).
          Links Preise, Mitte die Erstellen-Pille (Admins), rechts
          Einstellungen + Admin. Kein Abmelde-Knopf (22:01 Uhr). */}
      <div
        className="flex items-center gap-2 px-5 pt-3"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) * 0.5 + 0.65rem)" }}
      >
        {/* Preise-Icon (Stefan, 20:37 Uhr — Muster festag.app): Öffnet
            das Preise-Pop-up, keine eigene Seite. */}
        <button
          type="button"
          onClick={() => setPreiseOpen(true)}
          aria-label={t("nav.plans")}
          title={t("nav.plans")}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/65 text-ink shadow-sm backdrop-blur-md transition hover:bg-white/90 active:scale-95"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/preise.png" alt="" aria-hidden className="h-6 w-6 object-contain" />
        </button>
        {onSettings && (
          <button
            type="button"
            onClick={onSettings}
            aria-label={settingsLabel}
            title={settingsLabel}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/65 text-ink shadow-sm backdrop-blur-md transition hover:bg-white/90 active:scale-95"
          >
            <TabIcon icon={icon3d("settings", 24)} size={21} />
          </button>
        )}
        {/* SUCH-Pille (Stefan, 12.12.2026, 12:00 Uhr — Muse-Muster):
            In der unteren Zeile sitzt neben den runden Buttons die
            Suche als ruhige Pille; antippen öffnet die globale Suche
            (Bereiche, Projekte, Team, Aufgaben). */}
        {onSearch && (
          <button
            type="button"
            onClick={onSearch}
            aria-label={t("nav.openSearch")}
            className="flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-full bg-white/65 px-3 text-soft shadow-sm backdrop-blur-md transition hover:bg-white/90 active:scale-[0.98]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden className="shrink-0">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.8-3.8" />
            </svg>
            <span className="truncate text-[15px] font-semibold">{t("nav.search")}</span>
          </button>
        )}
        {/* PLUS „Neu erstellen" (Stefan, 12.12.2026, 11:37 Uhr;
            seit 14:14 Uhr für ALLE Rollen): Der rechte der drei
            runden Buttons — ersetzt den früheren Team-/Admin-Button
            an dieser Stelle (Admin bleibt als eigener
            Navigations-Eintrag oben erreichbar). Antippen öffnet
            das Plus-Menü (Schicht starten, Notiz, Nachricht und —
            für Admins — die Erstellen-Auswahl). */}
        {onCreate && (
          <button
            type="button"
            onClick={onCreate}
            aria-label={t("plus.create")}
            title={t("plus.create")}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-paper shadow-sm transition hover:opacity-90 active:scale-95"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        )}
        {/* Kein Abmelde-Knopf mehr hier unten (Stefan, 22:01 Uhr):
            Abmelden steckt in den Einstellungen und im Konto-Sheet. */}
      </div>
    </aside>
    <PreiseSheet open={preiseOpen} onClose={() => setPreiseOpen(false)} />
    </>
  );
}

/**
 * Konto-Sheet (Desktop): Identität + Einstellungen / Admin & System /
 * Abmelden als ruhiges Festag-Sheet — ersetzt das alte Dropdown-Menü
 * an der festen Seitenleiste.
 */
function AccountSheet({
  open,
  onClose,
  isAdmin,
  userName,
  userEmail,
  companyName,
  settingsLabel: settingsLabelIn,
  onSettings,
  onAdmin,
  onLogout,
}: {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  userName: string;
  userEmail: string;
  companyName?: string | null;
  settingsLabel?: string;
  collapsed?: boolean;
  /** Aktueller Tarif der Firma — wird im Pop-up groß gezeigt. */
  tarif?: TarifId;
  tarifSeit?: string;
  onSettings: () => void;
  onAdmin?: () => void;
  onLogout: () => void;
}) {
  const { t } = useT();
  const settingsLabel = settingsLabelIn ?? t("nav.settings");
  const rowCls =
    "flex w-full items-center gap-3.5 rounded-2xl px-3 py-3 text-left text-[16px] font-semibold tracking-tight transition hover:bg-fill";
  return (
    <Sheet open={open} onClose={onClose} label={t("nav.account")}>
      <div className="flex items-center gap-3.5 px-2 pb-2 pt-1">
        <Avatar name={userName} email={userEmail} size={44} />
        <div className="min-w-0">
          {/* Struktur-Regel (Stefan, 23:42 Uhr): Unternehmen als
              Titel, Person leise darunter — nie umgekehrt. */}
          <p className="truncate text-[17px] font-bold tracking-tight">{companyName || BRAND.name}</p>
          <p className="truncate text-[14px] text-faint">
            {userName} · {isAdmin ? t("role.admin") : t("role.worker")} · {userEmail}
          </p>
        </div>
      </div>
      <button type="button" className={rowCls} onClick={() => { onClose(); onSettings(); }}>
        <TabIcon icon={icon3d("settings", 24)} size={21} />
        {settingsLabel}
      </button>
      {isAdmin && onAdmin && (
        <button type="button" className={rowCls} onClick={() => { onClose(); onAdmin(); }}>
          <TabIcon icon={icon3d("admin", 24)} size={21} />
          {t("nav.adminSystem")}
        </button>
      )}
      <div className="my-1.5" />
      <DemoRows email={userEmail} isAdmin={isAdmin} rowCls={rowCls} />
      <button type="button" className={`${rowCls} text-danger`} onClick={() => { onClose(); onLogout(); }}>
        <TabIcon icon={LOGOUT_ICON} size={21} />
        {t("nav.logout")}
      </button>
    </Sheet>
  );
}

/**
 * Sidebar-Kopf (Desktop, wie mobil — Stefan 11.12.2026): In EINER
 * Reihe die Schifta-Wortmarke, daneben das runde Profilbild, daneben
 * der Name mit dem Rollen-Badge (dieselbe Badge-Logik wie mobil).
 * Darunter leise der Firmenname.
 */
/** Runder kleiner Kopf-Knopf der Seitenleiste (Zurück, Einklappen) —
 *  ein Stil für beide: 30 px, getönte Fläche, nur Icon. */
function SideHeadBtn({
  label,
  onClick,
  disabled = false,
  children,
}: {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="side-head-btn grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full text-soft transition hover:text-ink active:scale-90 disabled:cursor-default disabled:opacity-35 disabled:hover:text-soft disabled:active:scale-100"
    >
      {children}
    </button>
  );
}

function SidebarHead({
  userName,
  userEmail,
  userAvatarUrl,
  badgeLabel,
  companyName,
  collapsed = false,
  roleKind = "worker",
  roleAnimated = false,
  onToggle,
  onBack,
  canBack = false,
  buttonsOutside = false,
  tarif = "free",
}: {
  userName: string;
  userEmail: string;
  userAvatarUrl?: string;
  badgeLabel: string;
  companyName?: string | null;
  collapsed?: boolean;
  /** Tarif des Betriebs — steht im Kopf neben dem Rollen-Abzeichen. */
  tarif?: TarifId;
  /** Eigene Rolle für das Zeichen oben rechts (Stefan, 13.12.2026, 07:41 Uhr). */
  roleKind?: RoleKind;
  /** Bewegter Rollen-Schein hinter dem Profilbild — ab Plus. */
  roleAnimated?: boolean;
  onToggle?: () => void;
  /** Ein Schritt zurück im App-Verlauf; ohne Angabe kein Knopf. */
  onBack?: () => void;
  canBack?: boolean;
  /** Zurück/Einklappen stehen außerhalb (neben der Suche). */
  buttonsOutside?: boolean;
}) {
  const { t } = useT();
  // Wie mobil (Stefan, 13.12.2026): rundes Profilbild, die Iris direkt
  // daneben eingereiht, rechts der Betrieb fett und darunter leise die
  // Person mit Badge. Keine eigene Wortmarke mehr im Kopf. Zurück und
  // Einklappen sitzen rechts in derselben Reihe.
  const marks = (
    <span className="flex shrink-0 items-center" aria-hidden>
      <RoleHaloAvatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={36} role={roleKind} animated={roleAnimated} />
      <span className="relative -ml-4 block h-9 w-9 shrink-0">
        <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2">
          <AiSignDock size={34}>
            <span className={`avatar-glow ${roleAnimated ? "is-live" : ""}`} />
          </AiSignDock>
        </span>
      </span>
    </span>
  );
  const backBtn = onBack ? (
    <SideHeadBtn label={t("nav.back")} onClick={onBack} disabled={!canBack}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </SideHeadBtn>
  ) : null;
  const toggleBtn = onToggle ? (
    <SideHeadBtn label={collapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")} onClick={onToggle}>
      {/* Seitenleisten-Zeichen: Rahmen mit linker Spalte. */}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3.5" y="4.5" width="17" height="15" rx="4" />
        <path d="M9.5 4.5v15" />
      </svg>
    </SideHeadBtn>
  ) : null;


  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2.5" title={companyName || BRAND.name}>
        <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={36} />
        <div className="flex flex-col items-center gap-1.5">
          {toggleBtn}
          {backBtn}
        </div>
      </div>
    );
  }
  return (
    <div className="pl-2">
      {/* Kopf der Desktop-Leiste (Stefan, 13.12.2026, 18:41 Uhr): Das
          Profilbild stand zweimal da (oben und unten). Oben steht jetzt
          die Schifta-Wortmarke, darunter Rollen-Abzeichen und Tarif; die
          Person mit Bild und Betrieb steht nur noch unten. */}
      <div className="flex items-center gap-2.5">
        {buttonsOutside ? null : marks}
        <div className="min-w-0 flex-1">
          {buttonsOutside ? (
            <>
              {/* Stefan, 13.12.2026, 19:30 Uhr: kein Iris-Zeichen mehr —
                  die Wortmarke steht links, Rolle, Tarif und Lampe in
                  einer Zeile rechts auf derselben Linie, gleiche Abstände. */}
              <span className="sb-headrow flex min-w-0 items-center gap-2">
                <span className="sb-word min-w-0 flex-1 truncate">{BRAND.name}</span>
                <span className="sb-role shrink-0">{badgeLabel}</span>
                <span className="sb-tarif shrink-0">{TARIFE[tarif].name}</span>
                <WishButton />
              </span>
            </>
          ) : (
            <>
          <p className="truncate whitespace-nowrap text-[15.5px] font-extrabold leading-tight tracking-tight">{companyName || BRAND.name}</p>
          {/* Desktop (13.12.2026): Rollen-Pille und Wunsch-Taste unter dem
              Firmennamen — so bleibt der Name lesbar. Wer angemeldet ist,
              steht unten in der Leiste. */}
          {/* 13.12.2026: Rollen-Abzeichen steht jetzt unten im Profil-
              Container; oben bleibt nur die Wunsch-Taste. */}
          <span className="mt-1.5 flex items-center gap-1.5">
            <WishButton />
          </span>
            </>
          )}
        </div>
        {/* Rollen-Zeichen oben rechts (Stefan, 13.12.2026, 07:41 Uhr):
            farbige Pille, Admin dunkler als Mitarbeiter. */}
        {!buttonsOutside && (
          <span className="flex shrink-0 items-center gap-1">
            {backBtn}
            {toggleBtn}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Konto-Pop-up der Desktop-Seitenleiste (Bedienmuster ChatGPT/Claude,
 * Stefan 11.12.2026): Das „…"-Menü öffnet eine SCHWEBENDE Karte direkt
 * über dem Auslöser — kein Sheet, kein Seitenwechsel. Schließen per
 * Klick daneben oder Escape; Fokus startet im Menü und kehrt danach
 * zum Knopf zurück. Mobil bleibt das Konto-Sheet (AccountSheet).
 */
function SidebarAccount({
  userName,
  userEmail,
  userAvatarUrl,
  badgeLabel,
  isAdmin,
  settingsLabel: settingsLabelIn,
  collapsed = false,
  tarif = "free",
  tarifSeit,
  companyName,
  onSettings,
  onAdmin,
  onLogout,
}: {
  userName: string;
  userEmail: string;
  userAvatarUrl?: string;
  badgeLabel: string;
  isAdmin: boolean;
  settingsLabel?: string;
  collapsed?: boolean;
  /** Aktueller Tarif der Firma — wird im Pop-up groß gezeigt. */
  tarif?: TarifId;
  tarifSeit?: string;
  /** Betrieb — steht im Fuß unter dem Namen der Person. */
  companyName?: string | null;
  onSettings: () => void;
  onAdmin?: () => void;
  onLogout: () => void;
}) {
  const { t, locale } = useT();
  const settingsLabel = settingsLabelIn ?? t("nav.settings");
  const [open, setOpen] = useState(false);
  const [preiseOpen, setPreiseOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    firstRef.current?.focus();
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  const rowCls =
    "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[15px] font-semibold tracking-tight transition hover:bg-fill";
  const close = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  if (collapsed) {
    return (
      <div ref={rootRef} className="relative mt-auto">
        {/* Fuß der Seitenleiste wie bei Claude (Stefan, 13.12.2026):
            ruhiger fester Container, nur Zeichen — Glocke und das
            eigene Profilbild öffnen das Menü. Keine Tönung, kein Text. */}
        <div className="flex flex-col items-center gap-1 rounded-[18px] bg-fill p-1.5">
          <NotificationsBell placement="up" />
          <button
            ref={btnRef}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={t("nav.menu")}
            aria-expanded={open}
            className="grid h-10 w-10 place-items-center rounded-full transition hover:bg-ink/5"
          >
            <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={30} />
          </button>
        </div>
        {open && (
          <div
            role="menu"
            aria-label={t("nav.account")}
            className="pop-in absolute bottom-[calc(100%+10px)] left-0 z-50 w-[290px] rounded-[20px] bg-white/90 p-2 shadow-pop backdrop-blur-xl"
          >
            <div className="flex items-center gap-3 px-3 pb-2 pt-2.5">
              <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={40} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate text-[15.5px] font-bold leading-tight tracking-tight">
                  <span className="truncate">{userName}</span>
                  <RoleBadge label={badgeLabel} />
                </p>
                <p className="mt-0.5 truncate text-[14px] text-faint">{userEmail}</p>
              </div>
            </div>
              <button
                            type="button"
                            onClick={close(() => setPreiseOpen(true))}
                            className="mx-1 mb-1 block w-[calc(100%-8px)] rounded-2xl bg-primary-faint p-3.5 text-left ring-1 ring-primary/15 transition hover:bg-primary-soft"
                            aria-label={t("nav.seePrices")}
                          >
                            <span className="flex items-baseline justify-between gap-2">
                              <span className="text-[14px] font-bold text-primary">{t("nav.yourPlan")}</span>
                              <span className="text-[14px] font-semibold text-soft">{preisLabelFuer(tarif, { tarif })}</span>
                            </span>
                            <span className="mt-1 block text-[19px] font-bold leading-tight tracking-tight text-ink">
                              Schifta {TARIFE[tarif].name}
                            </span>
                            <span className="mt-0.5 block text-[14px] font-medium leading-snug text-soft">
                              {tarif === "team"
                                ? (tarifSeit ? t("nav.planActiveSince", { date: new Date(tarifSeit).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) }) : t("nav.planActive"))
                                : t("nav.planUpsell")}
                            </span>
                            {tarif === "free" && (
                              <span className="mt-2 inline-block rounded-full bg-primary px-3 py-1 text-[14px] font-bold text-white">
                                {t("nav.seePrices")}
                              </span>
                            )}
                          </button>
            <div className="my-1" />
            <button ref={firstRef} type="button" role="menuitem" className={rowCls} onClick={close(onSettings)}>
              <TabIcon icon={icon3d("settings", 24)} size={20} />
              {settingsLabel}
            </button>
            {isAdmin && onAdmin && (
              <button type="button" role="menuitem" className={rowCls} onClick={close(onAdmin)}>
                <TabIcon icon={icon3d("admin", 24)} size={20} />
                {t("nav.adminSystem")}
              </button>
            )}
            <div className="my-1" />
            <DemoRows email={userEmail} isAdmin={isAdmin} rowCls={rowCls} />
            <DemoRows email={userEmail} isAdmin={isAdmin} rowCls={rowCls} />
          <button type="button" role="menuitem" className={`${rowCls} text-danger`} onClick={close(onLogout)}>
              <TabIcon icon={LOGOUT_ICON} size={20} />
              {t("nav.logout")}
            </button>
          </div>
        )}
        <PreiseSheet open={preiseOpen} onClose={() => setPreiseOpen(false)} />
      </div>
    );
  }

  return (
    <div ref={rootRef} className="relative mt-auto">
      {/* Fuß der Seitenleiste wie bei Claude (Stefan, 13.12.2026): ein
          fester, ruhiger Container — Profil (öffnet das Menü) links,
          rechts nur Zeichen. Kein blauer Rahmen, kein Text-Knopf „Menü". */}
      <div className="flex items-center gap-1 rounded-[18px] bg-fill p-1.5">
        <button
          ref={btnRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={t("nav.menu")}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[14px] px-1.5 py-1.5 text-left transition hover:bg-ink/5"
        >
          <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={30} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold leading-tight tracking-tight">{userName}</span>
            <span className="mt-0.5 block truncate text-[14px] font-medium leading-tight text-soft">
              {companyName || `Schifta ${TARIFE[tarif].name}`}
            </span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-soft">
            <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />
          </svg>
        </button>
        <NotificationsBell placement="up" />
      </div>
      {open && (
        <div
          role="menu"
          aria-label={t("nav.account")}
          className="pop-in absolute bottom-[calc(100%+10px)] left-0 z-50 w-[290px] rounded-[20px] bg-white/90 p-2 shadow-pop backdrop-blur-xl"
        >
          <div className="flex items-center gap-3 px-3 pb-2 pt-2.5">
            <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={40} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 truncate text-[15.5px] font-bold leading-tight tracking-tight">
                <span className="truncate">{userName}</span>
                <RoleBadge label={badgeLabel} />
              </p>
              <p className="mt-0.5 truncate text-[14px] text-faint">{userEmail}</p>
            </div>
          </div>
            <button
                          type="button"
                          onClick={close(() => setPreiseOpen(true))}
                          className="mx-1 mb-1 block w-[calc(100%-8px)] rounded-2xl bg-primary-faint p-3.5 text-left ring-1 ring-primary/15 transition hover:bg-primary-soft"
                          aria-label={t("nav.seePrices")}
                        >
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="text-[14px] font-bold text-primary">{t("nav.yourPlan")}</span>
                            <span className="text-[14px] font-semibold text-soft">{preisLabelFuer(tarif, { tarif })}</span>
                          </span>
                          <span className="mt-1 block text-[19px] font-bold leading-tight tracking-tight text-ink">
                            Schifta {TARIFE[tarif].name}
                          </span>
                          <span className="mt-0.5 block text-[14px] font-medium leading-snug text-soft">
                            {tarif !== "free"
                              ? (tarifSeit ? t("nav.planActiveSince", { date: new Date(tarifSeit).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) }) : t("nav.planActive"))
                              : t("nav.planUpsell")}
                          </span>
                          {tarif === "free" && (
                            <span className="mt-2 inline-block rounded-full bg-primary px-3 py-1 text-[14px] font-bold text-white">
                              {t("nav.seePrices")}
                            </span>
                          )}
                        </button>
          <div className="my-1" />
          <button ref={firstRef} type="button" role="menuitem" className={rowCls} onClick={close(onSettings)}>
            <TabIcon icon={icon3d("settings", 24)} size={20} />
            {settingsLabel}
          </button>
          {isAdmin && onAdmin && (
            <button type="button" role="menuitem" className={rowCls} onClick={close(onAdmin)}>
              <TabIcon icon={icon3d("admin", 24)} size={20} />
              {t("nav.adminSystem")}
            </button>
          )}
          <div className="my-1" />
          <DemoRows email={userEmail} isAdmin={isAdmin} rowCls={rowCls} />
          <button type="button" role="menuitem" className={`${rowCls} text-danger`} onClick={close(onLogout)}>
            <TabIcon icon={LOGOUT_ICON} size={20} />
            {t("nav.logout")}
          </button>
        </div>
      )}
      <PreiseSheet open={preiseOpen} onClose={() => setPreiseOpen(false)} />
    </div>
  );
}

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-primary px-1.5 text-[14px] font-bold leading-none tracking-[-0.04em] text-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * Live-Standort-Steuerung + Pille: Läuft NUR bei Opt-in und aktiver
 * Schicht. Der Client fragt den Status alle 30 s ab; läuft das Teilen,
 * meldet er die Position gedrosselt (≥ 20 s oder > 25 m) an den Server.
 * Außerhalb der Schicht überträgt nichts. Die Pille (unten links, über
 * dem unteren Block) erscheint nur außerhalb der Start-Ansicht.
 */
function LivePill({ visible, onGo }: { visible: boolean; onGo: () => void }) {
  const [live, setLive] = useState<{ label?: string } | null>(null);

  useEffect(() => {
    let alive = true;
    let watchId: number | null = null;
    let lastSent = 0;
    let lastPos: { lat: number; lng: number } | null = null;

    const stopWatch = () => {
      if (watchId !== null && "geolocation" in navigator) navigator.geolocation.clearWatch(watchId);
      watchId = null;
    };
    const startWatch = () => {
      if (watchId !== null || !("geolocation" in navigator)) return;
      watchId = navigator.geolocation.watchPosition(
        (p) => {
          const nowMs = Date.now();
          const moved = lastPos
            ? Math.hypot(p.coords.latitude - lastPos.lat, p.coords.longitude - lastPos.lng) * 111000
            : Infinity;
          if (nowMs - lastSent < 20000 && moved < 25) return;
          lastSent = nowMs;
          lastPos = { lat: p.coords.latitude, lng: p.coords.longitude };
          void fetch("/api/shifts/livepos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lat: p.coords.latitude, lng: p.coords.longitude }),
          }).catch(() => undefined);
        },
        () => undefined,
        { enableHighAccuracy: true, maximumAge: 15000 },
      );
    };
    const poll = async () => {
      try {
        const r = await fetch("/api/shifts/livepos");
        const d = r.ok ? await r.json() : null;
        if (!alive) return;
        if (d?.optIn && d?.approved && d?.active) {
          setLive({ label: d.active.label });
          startWatch();
        } else {
          setLive(null);
          stopWatch();
        }
      } catch {
        /* offline — nächster Poll versucht es wieder */
      }
    };
    void poll();
    const iv = setInterval(() => void poll(), 30000);
    return () => {
      alive = false;
      clearInterval(iv);
      stopWatch();
    };
  }, []);

  if (!live || !visible) return null;
  return (
    <button
      onClick={onGo}
      className="sb-pill fixed bottom-[92px] left-4 z-40 inline-flex items-center gap-2 rounded-full bg-white/75 py-2 pl-3 pr-3.5 text-[14px] font-semibold shadow-composer ring-1 ring-white/70 backdrop-blur-xl transition hover:bg-white/90"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-live" />
      Live{live.label ? ` · ${live.label}` : ""}
    </button>
  );
}


/**
 * Desktop-Seitenleiste als Rahmen (Stefan, 11.12.2026, 14:19 Uhr):
 * EINKLAPPEN per Icon oben an der Kante (eingeklappt: schmale
 * Icon-Leiste, 76 px) und MANUELL ZIEHBAR an der rechten Kante
 * (232–440 px, Hauptinhalt folgt flüssig über das Flex-Layout).
 * Breite + Zustand werden pro Gerät gespeichert; Doppelklick auf
 * die Kante setzt auf die Standardbreite 288 zurück. Nur Desktop —
 * mobil bleibt die Slide-over-Leiste (SidebarNav) unverändert.
 */
function DesktopSidebar({
  collapsed,
  width,
  dragging,
  onToggle,
  onDragStart,
  onResetWidth,
  children,
}: {
  collapsed: boolean;
  width: number;
  dragging: boolean;
  onToggle: () => void;
  onDragStart: (e: React.PointerEvent) => void;
  onResetWidth: () => void;
  children: React.ReactNode;
}) {
  const { t } = useT();
  return (
    <aside
      className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line py-5 lg:flex ${
        collapsed ? "px-2.5" : "px-5"
      }`}
      style={{
        width: collapsed ? 76 : width,
        transition: dragging ? "none" : "width 240ms cubic-bezier(0.32,0.72,0,1)",
      }}
    >
      {children}
      {!collapsed && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={t("nav.resizeAria")}
          title={t("nav.resizeTitle")}
          onPointerDown={onDragStart}
          onDoubleClick={onResetWidth}
          className="absolute inset-y-0 -right-1 z-20 w-2 cursor-col-resize touch-none transition-colors hover:bg-primary/25"
        />
      )}
    </aside>
  );
}

/** Objekt-Wahl in der Adresse spiegeln (?objekt=<id> bzw. ?ansicht=objekte). */
function syncObjectUrl(id: string | null, inObjects: boolean) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const before = url.search;
  url.searchParams.delete("objekt");
  url.searchParams.delete("ansicht");
  if (id) url.searchParams.set("objekt", id);
  else if (inObjects) url.searchParams.set("ansicht", "objekte");
  if (url.search === before) return;
  window.history.pushState({}, "", url.pathname + url.search + url.hash);
}

/** Demo: Ansicht wechseln im Konto-Menü statt Pille oben (13.12.2026). */
function DemoRows({ email, isAdmin, rowCls }: { email?: string; isAdmin: boolean; rowCls: string }) {
  const { t } = useT();
  if (!email || !email.startsWith("demo-")) return null;
  return (
    <button
      type="button"
      role="menuitem"
      className={rowCls}
      onClick={() => window.dispatchEvent(new CustomEvent("schifta:demo-switch", { detail: isAdmin ? "worker" : "admin" }))}
    >
      <TabIcon icon={icon3d("admin", 24)} size={20} />
      {isAdmin ? t("nav.workerView") : t("nav.adminView")}
    </button>
  );
}

export default function AppShell({
  userName,
  userEmail,
  userRole,
  userAvatarUrl,
  memberRole = "worker",
  demo = false,
}: {
  userName: string;
  userEmail: string;
  userRole: UserRole;
  userAvatarUrl?: string;
  memberRole?: MemberRole;
  demo?: boolean;
}) {
  const router = useRouter();
  const { t } = useT();
  const tabLabel = (id: Tab) => t(`tab.${id}`) === `tab.${id}` ? TAB_LABELS[id] : t(`tab.${id}`);
  const sectionTitle = (id: Section) => t(`section.${id}`) === `section.${id}` ? SECTION_TITLES[id] : t(`section.${id}`);
  const groupTitle = (title: string) => (title ? t(`group.${title}`) : title);
  // Live-Profil (Bug-Fix, Stefan, 12.12.2026, 11:50 Uhr): Die Shell
  // bekam Avatar/Name bisher NUR aus dem Server-Render — nach dem
  // Bearbeiten in den Einstellungen blieb überall das ALTE Bild, bis
  // zum Neustart, obwohl serverseitig längst gespeichert war (dem
  // „schifta:profile-changed"-Event lauschte niemand). Jetzt hält die
  // Shell den Stand selbst und frischt ihn bei dem Event (und bei
  // Rückkehr in die App) aus /api/profile auf — Änderung ist sofort
  // in Kopfzeile, Sidebar und Konto sichtbar, ohne Neustart.
  const [liveAvatarUrl, setLiveAvatarUrl] = useState(userAvatarUrl);
  const [liveUserName, setLiveUserName] = useState(userName);
  useEffect(() => {
    const refresh = () => {
      void (async () => {
        const res = await fetch("/api/profile", { cache: "no-store" }).catch(() => null);
        if (!res?.ok) return;
        const d = await res.json().catch(() => null);
        if (!d?.me) return;
        setLiveAvatarUrl(d.me.avatarUrl);
        if (d.me.name) setLiveUserName(d.me.name);
      })();
    };
    window.addEventListener("schifta:profile-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("schifta:profile-changed", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const [tab, setTab] = useState<Tab>("home");
  const [section, setSection] = useState<Section | null>(null);
  // Objekte (13.12.2026): gewähltes Objekt (Akte rechts), Deep-Link ?objekt=<id>.
  const [objectId, setObjectId] = useState<string | null>(null);
  const [sbObjects, setSbObjects] = useState<{ id: string; name: string; city?: string }[]>([]);
  const [sbObjQuery, setSbObjQuery] = useState("");
  const [recentObjects, setRecentObjects] = useState<string[]>([]);
  // Client-Shell (Bündel 10): Kontrolle oder freigegebene Dokumente.
  const [clientView, setClientView] = useState<"inspections" | "documents">("inspections");
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [companyInfo, setCompanyInfo] = useState<{ name: string; logoUrl?: string; industry?: string; tarif?: string; tarifSeit?: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Globale Suche (Stefan, 12.12.2026, 12:00 Uhr) — öffnet über
  // die Such-Pille in der Sidebar.
  const [searchOpen, setSearchOpen] = useState(false);
  // ⌘K / Strg+K öffnet die Suche (Desktop).
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  // Ebene zurück im Einstellungs-Sheet (runder Pfeil oben links).
  const [settingsBack, setSettingsBack] = useState<(() => void) | null>(null);
  const onSettingsBack = useCallback((fn: (() => void) | null) => setSettingsBack(() => fn), []);
  /** Einstellungen direkt auf einem Panel öffnen (z. B. Konnektoren
   *  aus dem Willkommens-Sheet): Panel-Wunsch per sessionStorage an
   *  die SettingsView übergeben, die ihn beim Mount liest. */
  const openSettingsPanel = (panel: string) => {
    try {
      sessionStorage.setItem("schifta:settings-panel", panel);
    } catch {
      /* ignorieren */
    }
    setSettingsOpen(true);
  };
  useEffect(() => {
    const on = () => setSettingsOpen(true);
    window.addEventListener("schifta:open-settings", on);
    return () => window.removeEventListener("schifta:open-settings", on);
  }, []);
  // Website-Vorschau-Modus (?preview=1, nur eingebettete Demo):
  // Seiten-Scrollen gesperrt — nur der Anfang der App ist zu sehen,
  // kein Durchscrollen durch die ganze App (Stefan, 16:09 Uhr).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("preview") !== "1") return;
    const el = document.documentElement;
    const prev = el.style.overflow;
    el.style.overflow = "hidden";
    return () => {
      el.style.overflow = prev;
    };
  }, []);
  // Seitenleiste (mobil) + Konto-Sheet (Desktop) — Feinschliff 11.12.2026.
  const [navOpen, setNavOpen] = useState(false);
  // Test-Link: ?menu=leiste blendet unten die schwebende Leiste ein,
  // ?menu=sidebar schaltet zurück. Die Wahl bleibt in dieser Sitzung.
  const [floatBar, setFloatBar] = useState(false);
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("menu");
      if (q === "leiste") sessionStorage.setItem("schifta.bar", "1");
      if (q === "sidebar") sessionStorage.removeItem("schifta.bar");
      setFloatBar(sessionStorage.getItem("schifta.bar") === "1");
    } catch {}
  }, []);
  const navOpenRef = useRef(false);
  navOpenRef.current = navOpen;

  // Desktop-Seitenleiste: Breite + Einklapp-Zustand (gespeichert).
  const [sbWidth, setSbWidth] = useState(288);
  const [sbCollapsed, setSbCollapsed] = useState(false);
  const [sbDragging, setSbDragging] = useState(false);
  // Sidebar-Gruppen (Betrieb/Verwaltung) sind Oberpunkte: auf-/zuklappbar,
  // Tiefe bleibt versteckt, bis man sie braucht (Produkt-Prinzip 15:43 Uhr).
  // Stand 13.12.2026: alle Bereiche starten eingeklappt; wer einen
  // aufklappt, behält ihn offen, bis er ihn selbst wieder schließt.
  const [sbGroupsOpen, setSbGroupsOpen] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      const raw = localStorage.getItem("schifta-sb-groups2");
      if (raw) setSbGroupsOpen(JSON.parse(raw));
    } catch { /* Standard bleibt */ }
  }, []);
  const toggleSbGroup = useCallback((title: string, wasOpen: boolean) => {
    setSbGroupsOpen((prev) => {
      const next = { ...prev, [title]: !wasOpen };
      try { localStorage.setItem("schifta-sb-groups2", JSON.stringify(next)); } catch { /* egal */ }
      return next;
    });
  }, []);
  const sbReorder = useReorder("schifta-sb-order");
  const sbWidthRef = useRef(288);
  useEffect(() => {
    try {
      const w = Number(localStorage.getItem("schifta-sb-width"));
      if (w >= 232 && w <= 440) {
        setSbWidth(w);
        sbWidthRef.current = w;
      }
      if (localStorage.getItem("schifta-sb-collapsed") === "1") setSbCollapsed(true);
    } catch {
      /* Standard bleibt */
    }
  }, []);
  const toggleSidebar = useCallback(() => {
    setSbCollapsed((c) => {
      try {
        localStorage.setItem("schifta-sb-collapsed", c ? "0" : "1");
      } catch { /* egal */ }
      return !c;
    });
  }, []);
  const resetSidebarWidth = useCallback(() => {
    setSbWidth(288);
    sbWidthRef.current = 288;
    try {
      localStorage.setItem("schifta-sb-width", "288");
    } catch { /* egal */ }
  }, []);
  const startSidebarDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      setSbDragging(true);
      const startX = e.clientX;
      const startW = sbWidthRef.current;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      const move = (ev: PointerEvent) => {
        const w = Math.min(440, Math.max(232, startW + ev.clientX - startX));
        sbWidthRef.current = w;
        setSbWidth(w);
      };
      const up = () => {
        setSbDragging(false);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        try {
          localStorage.setItem("schifta-sb-width", String(sbWidthRef.current));
        } catch { /* egal */ }
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [],
  );
  const [accountOpen, setAccountOpen] = useState(false);
  const [unread, setUnread] = useState({ inbox: 0, chat: 0 });
  const companyName = companyInfo?.name || null;

  const loadCompany = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setAdminEmail(data.company?.ownerEmail);
      setCompanyInfo(data.company ? { name: data.company.name, logoUrl: data.company.logoUrl, industry: data.company.industry, tarif: data.company.tarif, tarifSeit: data.company.tarifSeit } : null);
      if (data.isOwner && Array.isArray(data.company?.sites)) {
        setSbObjects(
          (data.company.sites as { id: string; name: string; city?: string; address?: string }[]).map((x) => ({
            id: x.id,
            name: x.name,
            city: x.city || /\d{5}\s+(.+)$/.exec(x.address || "")?.[1],
          })),
        );
      }
    }
  }, []);

  const loadShifts = useCallback(async () => {
    const t0 = Date.now();
    const res = await fetch("/api/shifts", { cache: "no-store" }).catch(() => null);
    const t1 = Date.now();
    if (res?.ok) {
      // Server-Zeit-Abgleich für alle Timer (lib/servertime): Der
      // Date-Header der Antwort verankert die Client-Timer auf der
      // Server-Uhr — eine falsch gestellte Geräte-Uhr verfälscht die
      // angezeigten Dauern nicht mehr.
      const dateHeader = res.headers.get("date");
      if (dateHeader) noteServerTime(new Date(dateHeader).getTime(), t0, t1);
      const data = await res.json();
      setShifts(data.shifts || []);
    }
  }, []);

  const loadUnread = useCallback(async () => {
    const [n, c] = await Promise.all([
      fetch("/api/notifications?limit=1", { cache: "no-store" }).catch(() => null),
      fetch("/api/chat", { cache: "no-store" }).catch(() => null),
    ]);
    const next = { inbox: 0, chat: 0 };
    if (n?.ok) next.inbox = (await n.json()).unread || 0;
    if (c?.ok) next.chat = (await c.json()).totalUnread || 0;
    setUnread(next);
  }, []);

  useEffect(() => {
    void loadShifts();
    void loadUnread();
    void loadCompany();
    const t = setInterval(() => void loadUnread(), 45000);
    const onCompany = () => void loadCompany();
    window.addEventListener("schifta:company-changed", onCompany);
    // Schicht aus dem Plus-Menü gestartet (Stefan, 12.12.2026,
    // 14:14 Uhr): Shell lädt die Schichten neu, damit Dashboard +
    // Uhr den laufenden Stand sofort zeigen.
    const onShifts = () => void loadShifts();
    window.addEventListener("schifta:shifts-changed", onShifts);
    // Inbox geändert (gelesen, archiviert, gelöscht): Zähler sofort neu.
    const onInbox = () => void loadUnread();
    window.addEventListener("schifta:inbox-changed", onInbox);
    // Konsistenz bei Rückkehr (Timer-Logik, 12.12.2026, 19:26 Uhr):
    // Endet eine Schicht auf einem anderen Gerät oder durch den
    // Admin, während diese App im Hintergrund liegt, konvergieren
    // Karte, Timer und Begrüßung beim Zurückkehren sofort auf den
    // Server-Stand — vorher lief der Timer mit dem alten Stand
    // weiter, bis irgendetwas einen Reload auslöste.
    const onWake = () => {
      if (document.visibilityState !== "hidden") {
        void loadShifts();
        void loadCompany();
        window.dispatchEvent(new Event("schifta:live-tick"));
      }
    };
    // LIVE-TAKT (Stefan, 12.12.2026, 21:35 Uhr — „keine Live-
    // Aktualisierung"): Solange die App sichtbar ist, holt die Shell
    // alle 20 s Schichten + Firma neu und gibt den Takt an die
    // Ansichten weiter (Home, Betriebs-Übersicht). Vorher änderte sich
    // der Bildschirm erst beim Zurückkehren in die App oder nach einem
    // Neuladen — ein neues Mitglied oder eine gestartete Schicht eines
    // Kollegen blieb unsichtbar. Im Hintergrund ruht der Takt.
    const live = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void loadShifts();
      void loadCompany();
      window.dispatchEvent(new Event("schifta:live-tick"));
    }, 20000);
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    return () => {
      clearInterval(t);
      clearInterval(live);
      window.removeEventListener("schifta:company-changed", onCompany);
      window.removeEventListener("schifta:shifts-changed", onShifts);
      window.removeEventListener("schifta:inbox-changed", onInbox);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [loadShifts, loadUnread, loadCompany]);

  // Badges sofort aktualisieren, sobald Inbox/Chat geöffnet wurden.
  useEffect(() => {
    if (tab === "inbox" || tab === "chat") {
      const t = setTimeout(() => void loadUnread(), 1500);
      return () => clearTimeout(t);
    }
  }, [tab, loadUnread]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  /** Demo: zwischen Admin- und Mitarbeiter-Sicht wechseln. */
  async function switchDemo(as: "admin" | "worker") {
    await fetch("/api/auth/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ as }),
    }).catch(() => undefined);
    // Harter Reload statt router.refresh(): Der Router-Cache hielt sonst
    // die alte Sitzung fest und die Demo-Ansicht wechselte nicht sichtbar
    // (Feinschliff 11.12.2026, per Screenshot-Test nachgewiesen).
    window.location.reload();
  }  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<string>).detail;
      if (d === "admin" || d === "worker") void switchDemo(d);
    };
    window.addEventListener("schifta:demo-switch", on);
    return () => window.removeEventListener("schifta:demo-switch", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  /* App-eigener Verlauf (Stefan, 13.12.2026, Desktop): Jeder Wechsel
     von Tab oder Unterseite und jedes offene Detail (Aufgabe, Projekt
     in der Home) legt einen Schritt ab. Der runde Zurück-Knopf oben in
     der Seitenleiste geht einen Schritt zurück. Details melden sich per
     „schifta:nav-detail" an und werden per „schifta:nav-back" geschlos-
     sen (die Ansicht setzt detail.handled, wenn sie etwas geschlossen
     hat; sonst läuft der Schritt weiter zum vorigen Ort). */
  type NavStep = { kind: "place"; tab: Tab; section: Section | null } | { kind: "detail" };
  const navStack = useRef<NavStep[]>([]);
  const placeRef = useRef<{ tab: Tab; section: Section | null }>({ tab: "home", section: null });
  placeRef.current = { tab, section };
  const [navDepth, setNavDepth] = useState(0);
  const syncDepth = () => setNavDepth(navStack.current.length);
  function pushPlace(next: { tab: Tab; section: Section | null }) {
    const cur = placeRef.current;
    // Details schließen beim Ortswechsel — ihre Schritte fallen weg.
    navStack.current = navStack.current.filter((s) => s.kind === "place");
    if (cur.tab !== next.tab || cur.section !== next.section) {
      navStack.current.push({ kind: "place", tab: cur.tab, section: cur.section });
      if (navStack.current.length > 40) navStack.current.shift();
    }
    syncDepth();
  }
  useEffect(() => {
    const onDetail = () => {
      navStack.current.push({ kind: "detail" });
      syncDepth();
    };
    window.addEventListener("schifta:nav-detail", onDetail);
    return () => window.removeEventListener("schifta:nav-detail", onDetail);
  }, []);
  function goBack() {
    while (navStack.current.length) {
      const step = navStack.current.pop()!;
      if (step.kind === "detail") {
        const ev = new CustomEvent<{ handled: boolean }>("schifta:nav-back", { detail: { handled: false } });
        window.dispatchEvent(ev);
        if (ev.detail.handled) break;
        continue;
      }
      setSection(step.section);
      setTab(step.tab);
      window.dispatchEvent(new Event("schifta:nav-reset"));
      window.scrollTo({ top: 0 });
      break;
    }
    syncDepth();
  }

  /** Ruckeln weg (Stefan, 13.12.2026): Erst die neue Seite einsetzen
   *  (React rendert, während die Karte noch offen steht), DANN die
   *  Seitenleiste schließen — so läuft die Schließ-Fahrt nicht mehr
   *  gegen das Einsetzen der Seite an und bleibt flüssig. */
  function closeNavAfterNav() {
    requestAnimationFrame(() => requestAnimationFrame(() => setNavOpen(false)));
  }

  function goTab(next: Tab) {
    pushPlace({ tab: next, section: null });
    setSection(null);
    setObjectId(null);
    syncObjectUrl(null, false);
    setTab(next);
    // Ein Tipp in der Seitenleiste führt immer auf die Ebene des
    // Menüpunkts zurück — offene Details (Aufgabe, Projekt) schließen.
    window.dispatchEvent(new Event("schifta:nav-reset"));
  }

  // Wisch vom linken Rand öffnet die Seitenleiste, nach links schließt
  // sie (Stefan, 13.12.2026: „von der Sidebar steuern, mit Gesten
  // ausfahren"). Nur am Handy; waagerecht scrollende Bereiche bleiben frei.
  useEffect(() => {
    let x0 = 0;
    let y0 = 0;
    let armed: "open" | "close" | null = null;
    const start = (e: TouchEvent) => {
      if (window.innerWidth >= 1024 || e.touches.length !== 1) return;
      const t = e.touches[0];
      x0 = t.clientX;
      y0 = t.clientY;
      const el = e.target as HTMLElement | null;
      if (el?.closest("[data-hscroll], input, textarea, .leaflet-container, iframe")) {
        armed = null;
        return;
      }
      armed = navOpenRef.current ? "close" : x0 < 28 ? "open" : null;
    };
    const move = (e: TouchEvent) => {
      if (!armed) return;
      const t = e.touches[0];
      const dx = t.clientX - x0;
      const dy = Math.abs(t.clientY - y0);
      if (dy > 40) {
        armed = null;
        return;
      }
      if (armed === "open" && dx > 56) {
        armed = null;
        setNavOpen(true);
      } else if (armed === "close" && dx < -56) {
        armed = null;
        setNavOpen(false);
      }
    };
    const end = () => {
      armed = null;
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end, { passive: true });
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
    };
  }, []);

  // Aufgaben-Detail → „Schicht hier starten“ (Stefan, 13.12.2026): Objekt
  // merken, in die Schicht-Ansicht wechseln; Clock liest es beim Öffnen.
  useEffect(() => {
    const go = (e: Event) => {
      const name = (e as CustomEvent<{ name?: string }>).detail?.name;
      try {
        if (name) sessionStorage.setItem("schifta:start-at", name);
      } catch {
        /* egal — dann wählt man das Objekt in der Ansicht. */
      }
      pushPlace({ tab: "home", section: null });
      setSection(null);
      setTab("home");
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("schifta:start-at", go);
    return () => window.removeEventListener("schifta:start-at", go);
  }, []);

  // Ein Ziel per Ereignis öffnen (Suche, Verknüpfungen aus Ansichten):
  // detail = { tab } oder { section }.
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ tab?: string; section?: string }>).detail || {};
      if (d.section && d.section in SECTION_TITLES) openSection(d.section as Section);
      else if (d.tab && d.tab in TAB_LABELS) goTab(d.tab as Tab);
    };
    window.addEventListener("schifta:go", on);
    return () => window.removeEventListener("schifta:go", on);
  });

  function openSection(next: Section) {
    pushPlace({ tab: placeRef.current.tab, section: next });
    setSection(next);
    if (next !== "objects") {
      setObjectId(null);
      syncObjectUrl(null, false);
    } else {
      setObjectId(null);
      syncObjectUrl(null, true);
    }
  }

  /** Objekt öffnen: Akte im Inhalt, Seitenleiste bleibt, URL führt das Objekt mit. */
  function openObject(id: string | null) {
    setSection("objects");
    setObjectId(id);
    syncObjectUrl(id, true);
    if (id) {
      setRecentObjects((prev) => {
        const next = [id, ...prev.filter((x) => x !== id)].slice(0, 12);
        try { localStorage.setItem("schifta-recent-objects", JSON.stringify(next)); } catch { /* egal */ }
        return next;
      });
    }
    window.scrollTo({ top: 0 });
  }

  // URL ↔ Objekt (Zurück im Browser, Deep-Link auf ein Objekt).
  useEffect(() => {
    try {
      const raw = localStorage.getItem("schifta-recent-objects");
      if (raw) setRecentObjects(JSON.parse(raw));
    } catch { /* egal */ }
    const read = () => {
      const params = new URLSearchParams(window.location.search);
      if (params.has("objekt") || params.get("ansicht") === "objekte") {
        setSection("objects");
        setObjectId(params.get("objekt") || null);
      } else {
        setSection((cur) => (cur === "objects" ? null : cur));
        setObjectId(null);
      }
    };
    if (userRole === "lead") read();
    const onPop = () => read();
    const onSel = (e: Event) => {
      const id = (e as CustomEvent<string | null>).detail ?? null;
      openObject(id);
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("schifta:object-select", onSel);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("schifta:object-select", onSel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAdmin = userRole === "lead";
  // Rollen-Anzeige (Stefan, 13.12.2026, 07:41 Uhr): Rolle + Tarif
  // aus den echten Daten — Rolle aus der Sitzung (lead = Inhaber/
  // Admin, memberRole aus der Firma), die animierte Halo-Wirkung
  // gibt es erst ab Plus (team) / Ultra.
  const roleKind = roleKindOf({ isAdmin, memberRole });
  const roleAnimated = tarifIdOf(companyInfo) !== "free";
  const visibleTabs: Tab[] = isAdmin
    ? ["home", "inbox", "schedule", "timesheet", "chat", "admin"]
    : ["home", "inbox", "schedule", "timesheet", "chat"];

  const sectionItems: { id: Section; label: string; icon: ReactNode; color: string; tile: string }[] = [
    // Aufgaben als eigener, gut sichtbarer Sidebar-Eintrag ganz oben
    // in den Bereichen (Stefan, 23:46 Uhr — er hat ihn nicht gefunden).
    { id: "tasks", label: sectionTitle("tasks"), icon: icon3d("tasks"), color: "text-primary", tile: "bg-primary-faint" },
    ...(isAdmin
      ? [{ id: "objects" as Section, label: t("nav.allObjects"), icon: icon3d("objects"), color: "text-primary", tile: "bg-primary-faint" }]
      : []),
    { id: "contracts", label: sectionTitle("contracts"), icon: icon3d("contracts"), color: "text-secondary", tile: "bg-secondary-soft" },
    { id: "invoices", label: sectionTitle("invoices"), icon: icon3d("invoices"), color: "text-primary", tile: "bg-primary-faint" },
    { id: "walk", label: sectionTitle("walk"), icon: icon3d("walk"), color: "text-secondary", tile: "bg-secondary-soft" },
    ...(isAdmin
      ? [{ id: "inspections" as Section, label: sectionTitle("inspections"), icon: icon3d("inspection"), color: "text-primary", tile: "bg-primary-faint" }]
      : []),
    { id: "fortschritt", label: sectionTitle("fortschritt"), icon: icon3d("fortschritt"), color: "text-secondary", tile: "bg-secondary-soft" },
    ...(isAdmin
      ? [{ id: "assign" as Section, label: sectionTitle("assign"), icon: icon3d("assign"), color: "text-primary", tile: "bg-primary-faint" }]
      : []),
    { id: "devices", label: sectionTitle("devices"), icon: icon3d("devices"), color: "text-primary", tile: "bg-primary-faint" },
    { id: "documents", label: sectionTitle("documents"), icon: icon3d("documents"), color: "text-secondary", tile: "bg-secondary-soft" },
    // Einstellungen stehen NICHT mehr hier — sie sitzen im Konto-Menü
    // unten in der Leiste (SidebarAccount). Kein Punkt doppelt.
  ];

  /** Desktop-Navigation (Stefan, 15:24 Uhr): NICHT mehr eine lange
   *  Liste — drei ruhige Gruppen: Haupt (jeden Tag), Betrieb,
   *  Verwaltung. Jeder Punkt steht nur EINMAL in der Leiste. */
  type SideItem = { key: string; label: string; sub?: string; icon: ReactNode; badge?: number; active: boolean; go: () => void };
  // Stundenzettel steht in der Sidebar GANZ OBEN (Stefan, 22:15 Uhr)
  // und trägt die Sanduhr als 3D-Icon statt der SVG-Uhr.
  // Zusammenlegung (Stefan, 13.12.2026): „Neu starten" ist die Start-
  // seite (Schicht-Container + Überblick) und steht ganz oben; der
  // Stundenzettel (Woche + Historie) folgt nach dem Kalender.
  const sideOrder: Tab[] = visibleTabs;
  const sideMain: SideItem[] = sideOrder.map((id) => ({
    key: id,
    label: tabLabel(id),
    icon: icon3d(id, 28),
    badge: id === "inbox" ? unread.inbox : id === "chat" ? unread.chat : undefined,
    active: !section && tab === id,
    go: () => goTab(id),
  }));
  const sideGroup = (ids: Section[]): SideItem[] =>
    sectionItems
      .filter((item) => ids.includes(item.id))
      .map((item) => ({
        key: item.id,
        label: item.label,
        icon: item.icon,
        badge: undefined,
        active: section === item.id,
        go: () => openSection(item.id),
      }));
  // Objekte als Arbeits-Einstieg (Master-Detail): „Alle Objekte" zuerst,
  // dann die zuletzt genutzten bzw. alphabetisch, höchstens 7.
  const objQ = sbObjQuery.trim().toLowerCase();
  const objSorted = [...sbObjects].sort((a, b) => {
    const ra = recentObjects.indexOf(a.id);
    const rb = recentObjects.indexOf(b.id);
    if (ra !== rb) return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb);
    return a.name.localeCompare(b.name, "de");
  });
  const objMatches = objSorted.filter((o) => !objQ || `${o.name} ${o.city || ""}`.toLowerCase().includes(objQ));
  const objShown = objMatches.slice(0, 7);
  const sideObjects: SideItem[] = isAdmin
    ? [
        {
          key: "objects",
          label: t("nav.allObjects"),
          icon: icon3d("objects"),
          active: section === "objects" && !objectId,
          go: () => openObject(null),
        },
        ...objShown.map((o) => ({
          key: `obj-${o.id}`,
          label: o.name,
          sub: o.city,
          icon: <ObjectIcon name={o.name} size={26} />,
          active: section === "objects" && objectId === o.id,
          go: () => openObject(o.id),
        })),
        ...(objMatches.length > objShown.length
          ? [{ key: "obj-more", label: t("nav.seeAllN", { n: objMatches.length }), icon: null, active: false, go: () => openObject(null) }]
          : []),
      ]
    : [];
  const sideGroups: { id: string; title: string; items: SideItem[]; sortable: boolean }[] = [
    { id: "main", title: "", items: sideMain, sortable: true },
    { id: "objects", title: "Objekte", items: sideObjects, sortable: false },
    { id: "betrieb", title: "Betrieb", items: sideGroup(["tasks", "walk", "inspections", "assign"]), sortable: true },
    { id: "verwaltung", title: "Verwaltung", items: sideGroup(["contracts", "invoices", "devices", "documents"]), sortable: true },
    // Belohnungen ganz unten (Stefan, 12.12.2026, 11:40 Uhr) —
    // eigene letzte Gruppe statt mitten im Betrieb-Block.
    { id: "rewards", title: "", items: sideGroup(["fortschritt"]), sortable: false },
  ]
    .filter((g) => g.items.length > 0)
    .map((g) => (g.sortable ? { ...g, items: sbReorder.order(g.id, g.items, (i) => i.key) } : g));

  // Erstellen-Menü (Stefan, 12.12.2026, 11:15 Uhr): Die Wahl aus dem
  // Plus-Menü navigiert hierher und öffnet den jeweiligen Ablauf —
  // Projekt direkt als Sheet, Aufgabe in der Aufgaben-Verwaltung mit
  // offenem Formular, Schicht planen + Einladung in der Admin-Sicht
  // (dort leben Planung und Einladungen).
  useEffect(() => {
    const onCreate = (e: Event) => {
      const kind = (e as CustomEvent<CreateKind>).detail;
      if (kind === "project") {
        window.dispatchEvent(new Event(CREATE_PROJECT_EVENT));
      } else if (kind === "task") {
        window.dispatchEvent(new CustomEvent(QUICK_TASK_EVENT, { detail: {} }));
      } else if (kind === "invite") {
        window.dispatchEvent(new Event(INVITE_EVENT));
      } else if (kind === "shift") {
        goTab("admin");
      }
    };
    window.addEventListener(CREATE_EVENT, onCreate);
    return () => window.removeEventListener(CREATE_EVENT, onCreate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Objekt-Akte aus der Dashboard-Übersicht öffnen (13.12.2026).
  useEffect(() => {
    const on = (e: Event) => {
      const id = String((e as CustomEvent<string>).detail || "");
      openObject(id || null);
    };
    window.addEventListener("schifta:open-object", on);
    return () => window.removeEventListener("schifta:open-object", on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Plus-Menü: „Zur laufenden Schicht" wechselt in die Uhr-Ansicht.
  useEffect(() => {
    const onGo = () => goTab("home");
    window.addEventListener(GO_TIMESHEET_EVENT, onGo);
    return () => window.removeEventListener(GO_TIMESHEET_EVENT, onGo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Client-Shell (Auftraggeber): nur seine Objekte + Kontrollen — keine
  // Start, keine Team-Daten, kein Composer. Strikte Rollen-Trennung.
  if (memberRole === "client") {
    const clientItems: NavItem[] = [
      { key: "inspections", label: sectionTitle("inspections"), icon: icon3d("inspection"), active: clientView === "inspections", go: () => { setClientView("inspections"); closeNavAfterNav(); } },
      { key: "documents", label: sectionTitle("documents"), icon: icon3d("documents"), active: clientView === "documents", go: () => { setClientView("documents"); closeNavAfterNav(); } },
    ];
    return (
      <div className={`lg:flex ${navOpen ? "sb-open" : ""}`}>
        <FarbenPersonSync avatarUrl={liveAvatarUrl} seed={userEmail || liveUserName} />
        <WelcomeSplash />
        <SpellOverlay />
        <ShiftEndOverlay />
        <Onboarding isAdmin={false} userEmail={userEmail} />
        <DesktopSidebar
          collapsed={sbCollapsed}
          width={sbWidth}
          dragging={sbDragging}
          onToggle={toggleSidebar}
          onDragStart={startSidebarDrag}
          onResetWidth={resetSidebarWidth}
        >
          <SidebarHead
            roleAnimated={roleAnimated}
            userName={liveUserName}
            userEmail={userEmail}
            userAvatarUrl={liveAvatarUrl}
            badgeLabel={roleBadgeLabel({ isOwner: false, memberRole: "client" })}
            roleKind={roleKind}
            companyName={companyName}
            collapsed={sbCollapsed}
            onToggle={toggleSidebar}
          />
          <nav className="mt-5 flex flex-col gap-1" aria-label={t("nav.main")}>
            {(
              [
                { id: "inspections" as const, label: sectionTitle("inspections"), icon: icon3d("inspection") },
                { id: "documents" as const, label: sectionTitle("documents"), icon: icon3d("documents") },
              ]
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setClientView(item.id)}
                aria-current={clientView === item.id ? "page" : undefined}
                title={item.label}
                className={`flex items-center gap-3 rounded-full py-2.5 text-left text-[15px] font-semibold transition-colors duration-75 ${
                  sbCollapsed ? "justify-center px-2" : "px-4"
                } ${clientView === item.id ? "sel-on" : "text-soft hover:bg-fill hover:text-ink"}`}
              >
                <TabIcon icon={item.icon} size={19} />
                {!sbCollapsed && item.label}
              </button>
            ))}
          </nav>
          <SidebarAccount
            companyName={companyName}
            userName={liveUserName}
            userEmail={userEmail}
            userAvatarUrl={liveAvatarUrl}
            tarif={(companyInfo?.tarif as TarifId) || "free"}
            tarifSeit={companyInfo?.tarifSeit}
            badgeLabel={roleBadgeLabel({ isOwner: false, memberRole: "client" })}
            isAdmin={false}
            settingsLabel={sectionTitle("documents")}
            collapsed={sbCollapsed}
            onSettings={() => setClientView("documents")}
            onLogout={logout}
          />
        </DesktopSidebar>
        <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col lg:mx-0 lg:min-w-0 lg:max-w-none lg:flex-1 lg:px-0">
          <div
            className="sb-page flex min-h-dvh flex-1 flex-col px-6 lg:min-h-0 lg:px-0"
            onClickCapture={navOpen ? (e) => { e.stopPropagation(); setNavOpen(false); } : undefined}
          >
            {/* Fixierter Glas-Header wie in der Haupt-Shell
                (Stefan, 22:11 Uhr). */}
            <div className="glass-header sticky top-0 z-50 -mx-6 px-6 pb-4 lg:mx-0 lg:px-0">
              <div className="page-w-bar"><AppTopBar
                userName={liveUserName}
                userEmail={userEmail}
                userAvatarUrl={liveAvatarUrl}
                roleKind={roleKind}
                roleAnimated={roleAnimated}
                onOpenSidebar={() => setNavOpen(true)}
                onOpenInbox={() => setClientView("inspections")}
              /></div>
            </div>
            {/* Mobil: Umschalter Kontrolle / Dokumente (Bündel 10). */}
            <div className="mt-5 flex rounded-full bg-fill p-1 lg:hidden" role="tablist" aria-label={t("nav.areas")}>
              {(
                [
                  { id: "inspections" as const, label: sectionTitle("inspections") },
                  { id: "documents" as const, label: sectionTitle("documents") },
                ]
              ).map((item) => (
                <button
                  key={item.id}
                  role="tab"
                  aria-selected={clientView === item.id}
                  onClick={() => setClientView(item.id)}
                  className={`flex-1 rounded-full py-2.5 text-[14px] font-semibold transition ${
                    clientView === item.id ? "sel-on" : "text-soft"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="flex-1 pb-24 pt-7 page-w lg:pb-32 lg:pt-10">
              {clientView === "documents" ? <DocumentsView /> : <InspectionsView />}
            </div>
          </div>
          <SidebarNav
            open={navOpen}
            onClose={() => setNavOpen(false)}
            companyName={companyName}
            userName={liveUserName}
            userEmail={userEmail}
            userAvatarUrl={liveAvatarUrl}
            isAdmin={false}
            roleKind={roleKind}
            items={clientItems}
          />
          <AccountSheet
            open={accountOpen}
            onClose={() => setAccountOpen(false)}
            isAdmin={false}
            userName={liveUserName}
            userEmail={userEmail}
            companyName={companyName}
            settingsLabel={sectionTitle("documents")}
            collapsed={sbCollapsed}
            onSettings={() => setClientView("documents")}
            onLogout={logout}
          />
        </main>
      </div>
    );
  }

  return (
    <div className={`lg:flex ${navOpen ? "sb-open" : ""} ${floatBar ? "has-fbar" : ""}`}>
      <FarbenPersonSync avatarUrl={liveAvatarUrl} seed={userEmail || liveUserName} />
      <WelcomeSplash />
      <SpellOverlay />
      <ShiftEndOverlay />
      <CreateMenuSheet />
      <InviteSheetHost />
      <GlobalProjectCreateSheet />
      <QuickTaskHost />
      <PersonMenuHost
        onChat={(email) => {
          try {
            sessionStorage.setItem("schifta:open-chat-with", email);
          } catch {
            /* egal */
          }
          goTab("chat");
          window.setTimeout(() => window.dispatchEvent(new Event("schifta:open-chat-with")), 60);
        }}
        onPlan={() => goTab("schedule")}
      />
      <AiSignHost paid={roleAnimated} />
      <AppSearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        myEmail={userEmail}
        targets={[
          ...sideOrder.map((id) => ({ key: id as string, label: tabLabel(id), kind: "tab" as const, icon: ICON3D[id], words: TAB_WORDS[id] })),
          ...sectionItems.map((item) => ({ key: item.id as string, label: item.label, kind: "section" as const, icon: ICON3D[item.id === "inspections" ? "inspection" : item.id] })),
          { key: "forms", label: sectionTitle("forms"), kind: "section" as const, icon: "/icons3d/dokumente.png", words: "formular checkliste vorlage" },
          { key: "materials", label: t("nav.material"), kind: "section" as const, icon: "/icons3d/geraet.png", words: "materialbestellung bestellen putzmittel" },
          { key: "absences", label: t("nav.absences"), kind: "section" as const, icon: "/icons3d/kalender.png", words: "urlaub krank abwesenheit frei" },
          ...SETTINGS_TARGETS.map((s) => ({ ...s, label: t(`settings.${s.key}`) === `settings.${s.key}` ? s.label : t(`settings.${s.key}`) })),
        ]}
        onGoTab={(key) => goTab(key as Tab)}
        onGoSection={(key) => openSection(key as Section)}
        onGoSettings={(panel) => openSettingsPanel(panel)}
      />
      <ConnectorWelcomeSheet onConnect={() => openSettingsPanel("konnektoren")} userEmail={userEmail} />
      <Onboarding isAdmin={isAdmin} userEmail={userEmail} />
      {/* ── Seitenleiste (Desktop ≥ 1024 px) ─────────────────────────── */}
      <DesktopSidebar
        collapsed={sbCollapsed}
        width={sbWidth}
        dragging={sbDragging}
        onToggle={toggleSidebar}
        onDragStart={startSidebarDrag}
        onResetWidth={resetSidebarWidth}
      >
        <SidebarHead
            roleAnimated={roleAnimated}
          userName={liveUserName}
          userEmail={userEmail}
          userAvatarUrl={liveAvatarUrl}
          badgeLabel={roleBadgeLabel({ isOwner: isAdmin, memberRole, industry: companyInfo?.industry })}
          roleKind={roleKind}
          companyName={companyName}
          collapsed={sbCollapsed}
          onToggle={toggleSidebar}
          onBack={goBack}
          canBack={navDepth > 0}
          buttonsOutside
          tarif={(companyInfo?.tarif as TarifId) || "free"}
        />

        {/* Suche (Desktop): ruhige Zeile unter dem Kopf, ⌘K. Daneben
            Zurück und Einklappen, damit der Kopf Platz für den Namen hat. */}
        <div className={`mt-4 flex items-center gap-1 ${sbCollapsed ? "justify-center" : ""}`}>
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label={t("nav.openSearch")}
          title={`${t("nav.search")} (⌘K)`}
          className={`side-search flex h-10 items-center gap-2.5 rounded-full text-soft transition hover:text-ink ${
            sbCollapsed ? "w-10 justify-center" : "min-w-0 flex-1 px-4"
          }`}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden className="shrink-0">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.8-3.8" />
          </svg>
          {!sbCollapsed && <span className="flex-1 text-left text-[15px] font-semibold">{t("nav.search")}</span>}
          {!sbCollapsed && <span className="text-[14px] font-semibold opacity-70">⌘K</span>}
        </button>
        {!sbCollapsed && (
          <>
            <SideHeadBtn label={t("nav.back")} onClick={goBack} disabled={navDepth <= 0}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </SideHeadBtn>
            <SideHeadBtn label={t("nav.collapseSidebar")} onClick={toggleSidebar}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="3.5" y="4.5" width="17" height="15" rx="4" />
                <path d="M9.5 4.5v15" />
              </svg>
            </SideHeadBtn>
          </>
        )}
        </div>

        <nav className="mt-5 flex min-h-0 flex-1 flex-col overflow-y-auto pb-2" aria-label={t("nav.main")}>
          {sideGroups.map((group, gi) => {
            const hasActive = group.items.some((i) => i.active);
            const groupOpen = gi === 0 || !group.title || sbCollapsed || (sbGroupsOpen[group.title] ?? hasActive);
            const groupKeys = group.items.map((i) => i.key);
            return (
            <div key={group.id} className={gi > 0 ? "mt-4" : ""}>
              {gi > 0 &&
                (sbCollapsed || !group.title ? (
                  <div className="mx-3 mb-3" aria-hidden />
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleSbGroup(group.title, groupOpen)}
                    aria-expanded={groupOpen}
                    className="flex w-full items-center justify-between px-4 pb-1.5 pt-1 text-[14px] font-bold text-soft transition-colors duration-75 hover:text-ink"
                  >
                    {groupTitle(group.title)}
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`transition-transform duration-200 ${groupOpen ? "rotate-180" : ""}`}>
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                ))}
              {groupOpen && (
              <div className="flex flex-col gap-1">
                {group.title === "Objekte" && !sbCollapsed && sbObjects.length > 8 && (
                  <label className="sb-obj-search mx-1 mb-1 flex h-10 items-center gap-2 rounded-full px-3.5">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden className="shrink-0 opacity-60">
                      <circle cx="11" cy="11" r="6.5" />
                      <path d="m20 20-4.2-4.2" />
                    </svg>
                    <input
                      value={sbObjQuery}
                      onChange={(e) => setSbObjQuery(e.target.value)}
                      placeholder={t("nav.searchObject")}
                      className="min-w-0 flex-1 bg-transparent text-[14.5px] font-semibold outline-none placeholder:text-faint"
                    />
                  </label>
                )}
                {group.items.map((item) => (
                  <button
                    key={item.key}
                    {...(group.sortable && !sbCollapsed ? sbReorder.bind(group.id, item.key, groupKeys) : {})}
                    onClick={() => { if (!sbReorder.wasDrag()) item.go(); }}
                    aria-current={item.active ? "page" : undefined}
                    title={item.label}
                    className={`sb-item ${sbReorder.isDragging(group.id, item.key) ? "is-lift" : ""} ${sbReorder.active && !sbReorder.isDragging(group.id, item.key) ? "is-wobble" : ""} flex items-center gap-3 rounded-full py-2.5 text-left text-[15px] font-semibold transition-colors duration-75 ${
                      sbCollapsed ? "justify-center px-2" : "px-4"
                    } ${item.active ? "sel-on" : "text-soft hover:bg-fill hover:text-ink"}`}
                  >
                    {item.icon ? <TabIcon icon={item.icon} size={19} /> : <span className="w-[26px] shrink-0" aria-hidden />}
                    {!sbCollapsed && (
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{item.label}</span>
                        {item.sub && <span className={`block truncate text-[14px] font-semibold ${item.active ? "opacity-80" : "opacity-70"}`}>{item.sub}</span>}
                      </span>
                    )}
                    {!sbCollapsed && item.badge ? <Badge count={item.badge} /> : null}
                  </button>
                ))}
              </div>
              )}
            </div>
            );
          })}
        </nav>

        <SidebarAccount
          companyName={companyName}
          userName={liveUserName}
          userEmail={userEmail}
          userAvatarUrl={liveAvatarUrl}
          tarif={(companyInfo?.tarif as TarifId) || "free"}
          tarifSeit={companyInfo?.tarifSeit}
          badgeLabel={roleBadgeLabel({ isOwner: isAdmin, memberRole, industry: companyInfo?.industry })}
          isAdmin={isAdmin}
          collapsed={sbCollapsed}
          onSettings={() => setSettingsOpen(true)}
          onAdmin={isAdmin ? () => goTab("admin") : undefined}
          onLogout={logout}
        />
      </DesktopSidebar>

      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col lg:mx-0 lg:min-w-0 lg:max-w-none lg:flex-1 lg:px-0">
        <div
          className="sb-page flex min-h-dvh flex-1 flex-col px-6 lg:min-h-0 lg:px-0"
          onClickCapture={navOpen ? (e) => { e.stopPropagation(); setNavOpen(false); } : undefined}
        >
        {/* Demo-Pille oben entfernt (Stefan, 13.12.2026): Ansicht wechseln
            und Demo verlassen stehen im Konto-Menü (DemoRows). */}
        {/* ── KEIN Header mehr (Stefan, 19:35 Uhr): Die App-Spitze
            ist jetzt die TopBar — Avatar (öffnet die Seitenleiste,
            mit Nachrichten-Zähler) + neue Benachrichtigungen als
            Glas-Container direkt darunter, einzeln wegklickbar. ── */}
        {/* Fixierter Glas-Header (Stefan, 22:11 Uhr, Festag-Muster):
            Die Kopfzeile bleibt beim Scrollen oben stehen — Liquid
            Glass, der Inhalt läuft darunter durch. Die Demo-Infoleiste
            (fixierte Pille oben rechts) gehört mit in diese Zone. */}
        <div
          className={`glass-header sticky top-0 z-50 -mx-6 px-6 pb-2 lg:mx-0 lg:px-0 ${
            ""
          }`}
        >
          <div className="page-w-bar"><AppTopBar
            userName={liveUserName}
            userEmail={userEmail}
            userAvatarUrl={liveAvatarUrl}
            roleKind={roleKind}
            roleAnimated={roleAnimated}
            onOpenSidebar={() => setNavOpen(true)}
            onOpenInbox={() => goTab("inbox")}
            onOpenGroup={() => goTab(isAdmin ? "admin" : "schedule")}
            showNotices={!section && tab === "home"}
            showCount={Boolean(section) || tab !== "inbox"}
          /></div>
        </div>

        <div
          key={section ? `section-${section}` : `tab-${tab}`}
          className={`view-in flex-1 pb-[136px] page-w lg:pb-36 ${section === "objects" ? "obj-wide" : ""} ${section ? "pt-3 lg:pt-6" : "pt-6 lg:pt-10"}`}
        >
          {section === "objects" && isAdmin ? (
            <div key={objectId || "alle"} className="obj-swap">
              <ObjectsView selectedId={objectId} onSelect={openObject} />
            </div>
          ) : section ? (
            <section>
              {/* Kein Zurück (Stefan, 13.12.2026): gesteuert wird über die
                  Seitenleiste — am Handy per Profilbild oder Wisch vom Rand. */}
              <div className="flex min-h-10 items-center justify-between gap-3">
                <h2 className="page-title min-w-0">{sectionTitle(section)}</h2>
                <div id="page-action-slot" className="flex shrink-0 items-center gap-2" />
              </div>
              <div className="page-body mt-5">
                {section === "tasks" && <TasksManageView myEmail={userEmail} myName={userName} />}
                {section === "absences" && <AbsencesView />}
                {section === "materials" && <MaterialsView />}
                {section === "forms" && <FormsView />}
                {section === "contracts" && <ContractsView />}
                {section === "invoices" && <InvoicesView />}
                {section === "walk" && <WalkView />}
                {section === "inspections" && isAdmin && <InspectionsView hideTitle />}
                {section === "fortschritt" && <GameView isAdmin={isAdmin} />}
                {section === "assign" && <AssignView />}
                {section === "devices" && <DevicesView />}
                {section === "documents" && <DocumentsView />}
                {section === "settings" && (
                  <SettingsView userName={liveUserName} userEmail={userEmail} onLogout={logout} layout="page" />
                )}
                {section === "more" && (
                  <div>
                    <ul className="flex flex-col">
                      {sectionItems.map((item, i) => (
                        <li key={item.id} className={i > 0 ? "" : ""}>
                          <button
                            onClick={() => openSection(item.id)}
                            className="flex w-full items-center gap-4 py-4 text-left transition hover:opacity-70"
                          >
                            <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${item.tile} ${item.color}`}>
                              <TabIcon icon={item.icon} />
                            </span>
                            <span className="text-[17px] font-semibold tracking-tight">{item.label}</span>
                            <span className="ml-auto text-line" aria-hidden>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M9 5l7 7-7 7" />
                              </svg>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-8 text-sm text-faint">
                      {userName} · {userEmail} · {isAdmin ? t("role.admin") : t("role.worker")}
                      {companyName ? ` · ${companyName}` : ""}
                    </p>
                  </div>
                )}
              </div>
            </section>
          ) : (
            <>
              {tab === "home" && (
                <HomeView
                  userName={liveUserName}
                  userEmail={userEmail}
                  userAvatarUrl={liveAvatarUrl}
                  userRole={userRole}
                  shifts={shifts}
                  onGoTimesheet={() => goTab("timesheet")}
                  onGoTeam={() => goTab(isAdmin ? "admin" : "schedule")}
                  onNavigate={openSection}
                  startSlot={<Clock shifts={shifts} onChanged={loadShifts} part="start" />}
                />
              )}
              {tab === "inbox" && <InboxView />}
              {tab === "schedule" && (isAdmin ? <TeamCalendar mode="team" /> : <TeamCalendar mode="personal" />)}
              {tab === "timesheet" && (
                <div className="flex flex-col gap-10">
                  <WeekView shifts={shifts} />
                  <Clock shifts={shifts} onChanged={loadShifts} part="records" />
                  <section>
                    <h3 className="text-section">{t("nav.asPdf")}</h3>
                    <AccountDownloads only={["times", "history"]} className="mt-4" />
                  </section>
                </div>
              )}
              {tab === "chat" && <ChatView myName={userName} />}
              {tab === "admin" && isAdmin && <AdminView />}
            </>
          )}
        </div>
        </div>

        <LivePill
          visible={tab !== "home" && section === null}
          onGo={() => goTab("home")}
        />

        {/* KI-Eingabefeld unten ERSTMAL RAUS (Stefan, 11.12.2026,
            19:24 Uhr): Aus der Oberfläche entfernt — Komponente,
            APIs und Logik bleiben geparkt im Code (AiComposer.tsx,
            /api/ai/ask, MCP), nur nichts wird mehr angezeigt. Zum
            Reaktivieren diese Zeile wieder einkommentieren:
            <AiComposer isAdmin={isAdmin} /> */}
        {/* Neues KI-Eingabefeld (13.12.2026, Festag-mobil-Muster): nur auf
            der Startseite, schlank, öffnet die tarifgesteuerte KI im Sheet. */}
        {/* RAUS aus dem Dashboard (Stefan, 14.12.2026, 00:40 Uhr): die KI
            steht nur noch dort, wo sie gebraucht wird — im Plus-Menü
            („KI fragen") und im Kalender („Wer arbeitet wann wo?"). */}

        {/* Profil-Einstellungen als schwebendes Bottom-Sheet (Festag-Muster). */}
        <Sheet open={settingsOpen} onClose={() => setSettingsOpen(false)} label={t("nav.settings")} tone="paper" onBack={settingsBack ?? undefined}>
          <SettingsView userName={liveUserName} userEmail={userEmail} onLogout={logout} onSheetBack={onSettingsBack} />
        </Sheet>

        {/* Seitenleiste (mobil): alle Navigations-Punkte + Bereiche,
            unten Preise / Einstellungen / Admin & System. */}
        <SidebarNav
          open={navOpen}
          onClose={() => setNavOpen(false)}
          companyName={companyName}
          userName={liveUserName}
          userEmail={userEmail}
          userAvatarUrl={liveAvatarUrl}
          isAdmin={isAdmin}
          roleKind={roleKind}
          items={sideOrder.map((id) => ({
            key: id,
            label: tabLabel(id),
            icon: icon3d(id, 28),
            badge: id === "inbox" ? unread.inbox : id === "chat" ? unread.chat : undefined,
            active: !section && tab === id,
            go: () => {
              goTab(id);
              closeNavAfterNav();
            },
          }))}
          sections={sectionItems
            .filter((item) => item.id !== "settings" && item.id !== "fortschritt")
            .map((item) => ({
              key: item.id,
              label: item.label,
              icon: item.icon,
              active: section === item.id,
              go: () => {
                openSection(item.id);
                closeNavAfterNav();
              },
            }))}
          onSettings={() => {
            closeNavAfterNav();
            setTimeout(() => setSettingsOpen(true), 280);
          }}
          onAdmin={isAdmin ? () => { goTab("admin"); closeNavAfterNav(); } : undefined}
          onCreate={() => {
            closeNavAfterNav();
            setTimeout(() => window.dispatchEvent(new Event("schifta:create-menu")), 300);
          }}
          onRewards={() => {
            openSection("fortschritt");
            closeNavAfterNav();
          }}
          onOpenSwitcher={isAdmin ? () => {
            closeNavAfterNav();
            setTimeout(() => window.dispatchEvent(new Event("schifta:open-switcher")), 300);
          } : undefined}
          onSearch={() => {
            closeNavAfterNav();
            setTimeout(() => setSearchOpen(true), 300);
          }}
        />

        {/* Konto-Sheet (Desktop-Menü an der festen Seitenleiste). */}
        <AccountSheet
          open={accountOpen}
          onClose={() => setAccountOpen(false)}
          isAdmin={isAdmin}
          userName={liveUserName}
          userEmail={userEmail}
          companyName={companyName}
          onSettings={() => setSettingsOpen(true)}
          onAdmin={isAdmin ? () => goTab("admin") : undefined}
          onLogout={logout}
        />
      </main>
      {floatBar && (
        <FloatingTabBar
          items={sideMain
            .filter((i) => i.key !== "inbox")
            .map((i) => ({ ...i, icon: ICONS[i.key] }))}
        />
      )}
    </div>
  );
}
