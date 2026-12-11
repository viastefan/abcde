"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BRAND } from "@/lib/brand";
import type { MemberRole, Shift, UserRole } from "@/lib/types";
import Logo from "./Logo";
import Avatar from "./Avatar";
import WelcomeSplash from "./WelcomeSplash";
import NotificationsBell from "./NotificationsBell";
import InspectionsView from "./InspectionsView";
import AiComposer from "./AiComposer";
import HomeView, { type HomeSection } from "./HomeView";
import Clock from "./Clock";
import WeekView from "./WeekView";
import ScheduleView from "./ScheduleView";
import TeamCalendarView from "./TeamCalendarView";
import ContractsView from "./ContractsView";
import InvoicesView from "./InvoicesView";
import WalkView from "./WalkView";
import AdminView from "./AdminView";
import InboxView from "./InboxView";
import ChatView from "./ChatView";
import TasksManageView from "./TasksManageView";
import AbsencesView from "./AbsencesView";
import MaterialsView from "./MaterialsView";
import FormsView from "./FormsView";
import DevicesView from "./DevicesView";
import DocumentsView from "./DocumentsView";
import SettingsView from "./SettingsView";
import Sheet from "./Sheet";

export type Tab = "home" | "inbox" | "schedule" | "timesheet" | "chat" | "admin";
type Section = HomeSection | "contracts" | "invoices" | "walk" | "inspections" | "devices" | "documents";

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
  settings: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.24.6.86 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" />
    </>
  ),
};

const TAB_LABELS: Record<Tab, string> = {
  home: "Home",
  // „Hinweise" statt „Inbox" (Bündel 10): System-Meldungen hier,
  // Team-Nachrichten im Chat — der Name sagt den Unterschied.
  inbox: "Hinweise",
  schedule: "Kalender",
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
  more: "Mehr",
};

function TabIcon({ icon, size = 20 }: { icon: ReactNode; size?: number }) {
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

/**
 * Kopf-Kreisgruppe (11.12.2026): hinten das Schifta-Zeichen, davor —
 * von links weich einfahrend — der gleich große Kreis mit Firmen-Logo
 * (Vorrang), sonst Profilbild, sonst Initialen. Überlappung ~30 %,
 * feine helle Kante. Nur im angemeldeten Zustand gerendert.
 */
function HeaderCircles({
  companyLogoUrl,
  userName,
  userEmail,
  userAvatarUrl,
}: {
  companyLogoUrl?: string;
  userName: string;
  userEmail: string;
  userAvatarUrl?: string;
}) {
  return (
    <span className="relative flex shrink-0 items-center" aria-hidden>
      {/* Vorderer Kreis: fährt von links ein und verdeckt den Logo-Kreis
          zu ~30 % (10 px von 34 px), feine helle Kante (ring-2 ring-white). */}
      <span className="animate-hdr-circle relative z-10 flex h-[34px] w-[34px] items-center justify-center overflow-hidden rounded-full bg-white ring-2 ring-white">
        {companyLogoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={companyLogoUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={34} />
        )}
      </span>
      <span className="-ml-[10px] flex h-[34px] w-[34px] items-center justify-center rounded-full bg-white ring-1 ring-line">
        <Logo size={19} />
      </span>
    </span>
  );
}

/**
 * Drei-Punkte-Menü (11.12.2026): bündelt alles außer der Glocke —
 * Einstellungen, Admin-/System-Bereich (inkl. Rollen-Anzeige) und
 * Abmelden (unten, klar getrennt). Der Header bleibt ruhig.
 */
function HeaderMenu({
  isAdmin,
  userName,
  userEmail,
  companyName,
  settingsLabel = "Einstellungen",
  onSettings,
  onAdmin,
  onLogout,
}: {
  isAdmin: boolean;
  userName: string;
  userEmail: string;
  companyName?: string | null;
  settingsLabel?: string;
  onSettings: () => void;
  onAdmin?: () => void;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);
  const itemCls =
    "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[15px] font-medium transition hover:bg-fill";
  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Menü"
        aria-expanded={open}
        className="grid h-10 w-10 place-items-center rounded-full ring-1 ring-line transition hover:bg-fill"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(78vw,264px)] rounded-sheet bg-white p-2 shadow-pop ring-1 ring-line">
          <p className="px-3 pb-1 pt-2 text-[15px] font-semibold tracking-tight">{userName}</p>
          <p className="px-3 pb-2 text-[12px] text-faint">
            {isAdmin ? "Admin" : "Mitarbeiter"} · {userEmail}
            {companyName ? ` · ${companyName}` : ""}
          </p>
          <button type="button" className={itemCls} onClick={() => { setOpen(false); onSettings(); }}>
            {settingsLabel}
          </button>
          {isAdmin && onAdmin && (
            <button type="button" className={itemCls} onClick={() => { setOpen(false); onAdmin(); }}>
              Admin &amp; System
            </button>
          )}
          <div className="my-1.5 border-t border-divider" />
          <button
            type="button"
            className={`${itemCls} text-danger`}
            onClick={() => { setOpen(false); onLogout(); }}
          >
            Abmelden
          </button>
        </div>
      )}
    </div>
  );
}

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold tabular-nums text-white ring-2 ring-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * Live-Standort-Steuerung + Pille: Läuft NUR bei Opt-in und aktiver
 * Schicht. Der Client fragt den Status alle 30 s ab; läuft das Teilen,
 * meldet er die Position gedrosselt (≥ 20 s oder > 25 m) an den Server.
 * Außerhalb der Schicht überträgt nichts. Die Pille (unten links, über
 * dem unteren Block) erscheint nur außerhalb der Stempel-Ansicht.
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
        if (d?.optIn && d?.active) {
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
      className="fixed bottom-[148px] left-4 z-40 inline-flex items-center gap-2 rounded-full bg-white/75 py-2 pl-3 pr-3.5 text-[13px] font-semibold shadow-composer ring-1 ring-white/70 backdrop-blur-xl transition hover:bg-white/90 lg:bottom-24"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-live" />
      Live{live.label ? ` · ${live.label}` : ""}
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
  const [tab, setTab] = useState<Tab>("home");
  const [section, setSection] = useState<Section | null>(null);
  // Client-Shell (Bündel 10): Kontrolle oder freigegebene Dokumente.
  const [clientView, setClientView] = useState<"inspections" | "documents">("inspections");
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [companyInfo, setCompanyInfo] = useState<{ name: string; logoUrl?: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [unread, setUnread] = useState({ inbox: 0, chat: 0 });
  const companyName = companyInfo?.name || null;

  const loadCompany = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setCompanyInfo(data.company ? { name: data.company.name, logoUrl: data.company.logoUrl } : null);
    }
  }, []);

  const loadShifts = useCallback(async () => {
    const res = await fetch("/api/shifts", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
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
    return () => {
      clearInterval(t);
      window.removeEventListener("schifta:company-changed", onCompany);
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
    router.refresh();
  }

  function goTab(next: Tab) {
    setSection(null);
    setTab(next);
  }

  function openSection(next: Section) {
    setSection(next);
  }

  /** Schicht direkt von der Home-Ansicht starten (geplante Session übernehmen). */
  async function startShiftFromHome(label?: string) {
    await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    }).catch(() => undefined);
    await loadShifts();
    goTab("timesheet");
  }

  const isAdmin = userRole === "lead";
  const visibleTabs: Tab[] = isAdmin
    ? ["home", "inbox", "schedule", "timesheet", "chat", "admin"]
    : ["home", "inbox", "schedule", "timesheet", "chat"];

  const sectionItems: { id: Section; label: string; icon: ReactNode; color: string; tile: string }[] = [
    { id: "contracts", label: "Verträge", icon: ICONS.contracts, color: "text-secondary", tile: "bg-secondary-soft" },
    { id: "invoices", label: "Rechnungen", icon: ICONS.invoices, color: "text-primary", tile: "bg-primary-faint" },
    { id: "walk", label: "Rundgang", icon: ICONS.walk, color: "text-secondary", tile: "bg-secondary-soft" },
    ...(isAdmin
      ? [{ id: "inspections" as Section, label: "Kontrolle", icon: ICONS.inspection, color: "text-primary", tile: "bg-primary-faint" }]
      : []),
    { id: "devices", label: "Geräte", icon: ICONS.devices, color: "text-primary", tile: "bg-primary-faint" },
    { id: "documents", label: "Dokumente", icon: ICONS.documents, color: "text-secondary", tile: "bg-secondary-soft" },
    { id: "settings", label: "Einstellungen", icon: ICONS.settings, color: "text-primary", tile: "bg-primary-faint" },
  ];

  /** Desktop-Navigation: Haupt-Tabs + die weiteren Bereiche direkt. */
  const sideItems: { key: string; label: string; icon: ReactNode; badge?: number; active: boolean; go: () => void }[] = [
    ...visibleTabs.map((id) => ({
      key: id,
      label: TAB_LABELS[id],
      icon: ICONS[id],
      badge: id === "inbox" ? unread.inbox : id === "chat" ? unread.chat : undefined,
      active: !section && tab === id,
      go: () => goTab(id),
    })),
    ...sectionItems.map((item) => ({
      key: item.id,
      label: item.label,
      icon: item.icon,
      badge: undefined,
      active: section === item.id,
      go: () => openSection(item.id),
    })),
  ];

  // Client-Shell (Auftraggeber): nur seine Objekte + Kontrollen — keine
  // Stempel, keine Team-Daten, kein Composer. Strikte Rollen-Trennung.
  if (memberRole === "client") {
    return (
      <div className="lg:flex">
        <WelcomeSplash />
        <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-r border-line px-5 py-7 lg:flex">
          <span className="flex items-center gap-2.5 px-2">
            <Logo size={32} />
            <span className="text-[19px] font-bold tracking-tight">{BRAND.name}</span>
          </span>
          <nav className="mt-9 flex flex-col gap-1" aria-label="Hauptnavigation">
            {(
              [
                { id: "inspections" as const, label: "Kontrolle", icon: ICONS.inspection },
                { id: "documents" as const, label: "Dokumente", icon: ICONS.documents },
              ]
            ).map((item) => (
              <button
                key={item.id}
                onClick={() => setClientView(item.id)}
                aria-current={clientView === item.id ? "page" : undefined}
                className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-left text-[15px] font-semibold transition ${
                  clientView === item.id ? "bg-primary text-white" : "text-soft hover:bg-fill hover:text-ink"
                }`}
              >
                <TabIcon icon={item.icon} size={19} />
                {item.label}
              </button>
            ))}
          </nav>
          <div className="mt-auto flex items-center gap-2 px-2">
            <NotificationsBell />
            <HeaderMenu
              isAdmin={false}
              userName={userName}
              userEmail={userEmail}
              companyName={companyName}
              settingsLabel="Dokumente"
              onSettings={() => setClientView("documents")}
              onLogout={logout}
            />
          </div>
        </aside>
        <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-6 lg:mx-0 lg:min-w-0 lg:max-w-none lg:flex-1 lg:px-0">
          <header className="pt-6 lg:hidden">
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2.5">
                <HeaderCircles
                  companyLogoUrl={companyInfo?.logoUrl}
                  userName={userName}
                  userEmail={userEmail}
                  userAvatarUrl={userAvatarUrl}
                />
                <span className="animate-hdr-title min-w-0 truncate text-[19px] font-bold tracking-tight">
                  {companyName || BRAND.name}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <NotificationsBell />
                <HeaderMenu
                  isAdmin={false}
                  userName={userName}
                  userEmail={userEmail}
                  companyName={companyName}
                  settingsLabel="Dokumente"
                  onSettings={() => setClientView("documents")}
                  onLogout={logout}
                />
              </span>
            </div>
          </header>
          {/* Mobil: Umschalter Kontrolle / Dokumente (Bündel 10). */}
          <div className="mt-5 flex rounded-full bg-fill p-1 lg:hidden" role="tablist" aria-label="Bereiche">
            {(
              [
                { id: "inspections" as const, label: "Kontrolle" },
                { id: "documents" as const, label: "Dokumente" },
              ]
            ).map((item) => (
              <button
                key={item.id}
                role="tab"
                aria-selected={clientView === item.id}
                onClick={() => setClientView(item.id)}
                className={`flex-1 rounded-full py-2.5 text-[13px] font-semibold transition ${
                  clientView === item.id ? "bg-primary text-white" : "text-soft"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex-1 pb-24 pt-7 lg:mx-auto lg:w-full lg:max-w-6xl lg:px-10 lg:pb-32 lg:pt-10">
            {clientView === "documents" ? <DocumentsView /> : <InspectionsView />}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="lg:flex">
      <WelcomeSplash />
      {/* ── Seitenleiste (Desktop ≥ 1024 px) ─────────────────────────── */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col border-r border-line px-5 py-7 lg:flex">
        <span className="flex items-center gap-2.5 px-2">
          <Logo size={32} />
          <span className="text-[19px] font-bold tracking-tight">{BRAND.name}</span>
        </span>

        <nav className="mt-9 flex flex-col gap-1" aria-label="Hauptnavigation">
          {sideItems.map((item) => (
            <button
              key={item.key}
              onClick={item.go}
              aria-current={item.active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-left text-[15px] font-semibold transition-all duration-300 ${
                item.active ? "bg-primary text-white shadow" : "text-soft hover:bg-fill hover:text-ink"
              }`}
            >
              <TabIcon icon={item.icon} size={19} />
              <span className="flex-1">{item.label}</span>
              {item.badge ? <Badge count={item.badge} /> : null}
            </button>
          ))}
        </nav>

        <div className="mt-auto flex items-center gap-2 px-2">
          <NotificationsBell />
          <HeaderMenu
            isAdmin={isAdmin}
            userName={userName}
            userEmail={userEmail}
            companyName={companyName}
            onSettings={() => setSettingsOpen(true)}
            onAdmin={isAdmin ? () => goTab("admin") : undefined}
            onLogout={logout}
          />
        </div>
      </aside>

      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-6 lg:mx-0 lg:min-w-0 lg:max-w-none lg:flex-1 lg:px-0">
        {demo && (
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white">
            <span>Demo · Beispiel-Daten</span>
            {isAdmin ? (
              <button onClick={() => void switchDemo("worker")} className="underline underline-offset-2">
                Als Mitarbeiter ansehen
              </button>
            ) : (
              <button onClick={() => void switchDemo("admin")} className="underline underline-offset-2">
                Als Admin ansehen
              </button>
            )}
            <button onClick={() => void logout()} className="ml-auto underline underline-offset-2">
              Demo verlassen
            </button>
          </div>
        )}
        {/* ── Kopfbereich (Mobil): nur Kreisgruppe + Firmenname links,
            Glocke + Drei-Punkte-Menü rechts. Die Tab-Leiste sitzt seit
            11.12.2026 UNTEN über dem KI-Feld (Liquid Glass). ─────────── */}
        <header className="pt-6 lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <HeaderCircles
                companyLogoUrl={companyInfo?.logoUrl}
                userName={userName}
                userEmail={userEmail}
                userAvatarUrl={userAvatarUrl}
              />
              <span className="animate-hdr-title min-w-0 truncate text-[19px] font-bold tracking-tight">
                {companyName || BRAND.name}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <NotificationsBell />
              <HeaderMenu
                isAdmin={isAdmin}
                userName={userName}
                userEmail={userEmail}
                companyName={companyName}
                onSettings={() => setSettingsOpen(true)}
                onAdmin={isAdmin ? () => goTab("admin") : undefined}
                onLogout={logout}
              />
            </span>
          </div>
        </header>

        <div
          key={section ? `section-${section}` : `tab-${tab}`}
          className="view-in flex-1 pb-[188px] pt-7 lg:mx-auto lg:w-full lg:max-w-6xl lg:px-10 lg:pb-40 lg:pt-10"
        >
          {section ? (
            <section>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => goTab("home")}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ring-line transition hover:bg-fill"
                  aria-label="Zurück zur Home-Ansicht"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M15 5l-7 7 7 7" />
                  </svg>
                </button>
                <h2 className="text-headline font-bold tracking-tight">{SECTION_TITLES[section]}</h2>
              </div>
              <div className="mt-6">
                {section === "tasks" && <TasksManageView myEmail={userEmail} myName={userName} />}
                {section === "absences" && <AbsencesView />}
                {section === "materials" && <MaterialsView />}
                {section === "forms" && <FormsView />}
                {section === "contracts" && <ContractsView />}
                {section === "invoices" && <InvoicesView />}
                {section === "walk" && <WalkView />}
                {section === "inspections" && isAdmin && <InspectionsView hideTitle />}
                {section === "devices" && <DevicesView />}
                {section === "documents" && <DocumentsView />}
                {section === "settings" && (
                  <SettingsView userName={userName} userEmail={userEmail} onLogout={logout} />
                )}
                {section === "more" && (
                  <div>
                    <ul className="flex flex-col">
                      {sectionItems.map((item, i) => (
                        <li key={item.id} className={i > 0 ? "border-t border-fill" : ""}>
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
                      {userName} · {userEmail} · {isAdmin ? "Admin" : "Mitarbeiter"}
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
                  userName={userName}
                  userEmail={userEmail}
                  userAvatarUrl={userAvatarUrl}
                  userRole={userRole}
                  shifts={shifts}
                  onStartShift={startShiftFromHome}
                  onGoTimesheet={() => goTab("timesheet")}
                  onGoTeam={isAdmin ? () => goTab("admin") : undefined}
                  onNavigate={openSection}
                />
              )}
              {tab === "inbox" && <InboxView />}
              {tab === "schedule" && (isAdmin ? <TeamCalendarView /> : <ScheduleView shifts={shifts} />)}
              {tab === "timesheet" && (
                <div className="flex flex-col gap-10">
                  <Clock shifts={shifts} onChanged={loadShifts} />
                  <WeekView shifts={shifts} />
                </div>
              )}
              {tab === "chat" && <ChatView myName={userName} />}
              {tab === "admin" && isAdmin && <AdminView />}
            </>
          )}
        </div>

        {/* ── Tab-Leiste unten (Mobil): Liquid Glass, direkt über dem
            KI-Feld, gleich hoch (56 px), ~12 px Abstand. ──────────── */}
        <nav
          data-tabbar
          aria-label="Hauptnavigation"
          className="fixed inset-x-4 bottom-[80px] z-30 mx-auto flex h-14 w-auto max-w-xl items-center gap-1 rounded-full bg-white/70 p-1.5 shadow-composer ring-1 ring-white/70 backdrop-blur-xl lg:hidden"
        >
          {visibleTabs.map((id) => {
            const isActive = !section && tab === id;
            const badge = id === "inbox" ? unread.inbox : id === "chat" ? unread.chat : 0;
            return (
              <button
                key={id}
                data-tab={id}
                role="tab"
                aria-selected={isActive}
                aria-label={TAB_LABELS[id]}
                onClick={() => goTab(id)}
                className={`flex h-full flex-1 items-center justify-center rounded-full transition ${
                  isActive ? "bg-primary text-white shadow" : "text-soft hover:text-ink"
                }`}
              >
                <span className="relative">
                  <TabIcon icon={ICONS[id]} size={20} />
                  {badge > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-danger px-0.5 text-[9px] font-bold tabular-nums text-white">
                      {badge > 99 ? "99" : badge}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        <LivePill
          visible={tab !== "timesheet" && section === null}
          onGo={() => goTab("timesheet")}
        />

        <AiComposer isAdmin={isAdmin} />

        {/* Profil-Einstellungen als schwebendes Bottom-Sheet (Festag-Muster). */}
        <Sheet open={settingsOpen} onClose={() => setSettingsOpen(false)} label="Einstellungen">
          <SettingsView userName={userName} userEmail={userEmail} onLogout={logout} />
        </Sheet>
      </main>
    </div>
  );
}
