"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BRAND } from "@/lib/brand";
import type { MemberRole, Shift, UserRole } from "@/lib/types";
import Logo from "./Logo";
import WelcomeSplash from "./WelcomeSplash";
import NotificationsBell from "./NotificationsBell";
import InspectionsView from "./InspectionsView";
import AiComposer from "./AiComposer";
import HomeView from "./HomeView";
import Clock from "./Clock";
import WeekView from "./WeekView";
import ScheduleView from "./ScheduleView";
import ContractsView from "./ContractsView";
import InvoicesView from "./InvoicesView";
import WalkView from "./WalkView";
import AdminView from "./AdminView";

export type Tab = "home" | "clock" | "schedule" | "more" | "admin";
type MoreView = "menu" | "week" | "contracts" | "invoices" | "walk" | "inspections";

const ICONS: Record<string, ReactNode> = {
  home: <path d="M4 11.5L12 4l8 7.5M6 10v9.5h12V10" />,
  clock: (
    <>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 9.5V13l2.5 2M9.5 3.5h5" />
    </>
  ),
  schedule: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </>
  ),
  admin: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19.5c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5M16 5.8a3.2 3.2 0 1 1 0 5.9M17.5 15.3c1.7.6 2.7 1.9 3 4.2" />
    </>
  ),
  week: <path d="M4 20V12M10 20V6M16 20v-8M3 20h18" />,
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
};

const TAB_LABELS: Record<Tab, string> = {
  home: "Heute",
  clock: "Stempeln",
  schedule: "Kalender",
  more: "Mehr",
  admin: "Team",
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

export default function AppShell({
  userName,
  userEmail,
  userRole,
  memberRole = "worker",
}: {
  userName: string;
  userEmail: string;
  userRole: UserRole;
  memberRole?: MemberRole;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("home");
  const [moreView, setMoreView] = useState<MoreView>("menu");
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [companyName, setCompanyName] = useState<string | null>(null);

  const loadShifts = useCallback(async () => {
    const res = await fetch("/api/shifts", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setShifts(data.shifts || []);
    }
  }, []);

  useEffect(() => {
    void loadShifts();
    void (async () => {
      const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setCompanyName((await res.json()).company?.name || null);
    })();
  }, [loadShifts]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/");
    router.refresh();
  }

  /** Schicht direkt vom Start-Screen starten (geplante Session übernehmen). */
  async function startShiftFromHome(label?: string) {
    await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
    }).catch(() => undefined);
    await loadShifts();
    setTab("clock");
  }

  const isAdmin = userRole === "lead";
  const visibleTabs: Tab[] = isAdmin
    ? ["home", "clock", "schedule", "more", "admin"]
    : ["home", "clock", "schedule", "more"];

  // Gleitende Aktiv-Pille der mobilen Segment-Leiste: wird an der echten
  // Button-Geometrie gemessen (Labels sind unterschiedlich breit), damit sie
  // immer exakt auf dem aktiven Tab sitzt — wie bei nativen Tab-Leisten.
  const navRef = useRef<HTMLElement | null>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const btn = nav.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
      if (btn) setPill({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => ro.disconnect();
  }, [tab, visibleTabs.length]);

  const moreItems: { id: Exclude<MoreView, "menu">; label: string; icon: ReactNode; color: string }[] = [
    { id: "week", label: "Woche", icon: ICONS.week, color: "#2563eb" },
    { id: "contracts", label: "Verträge", icon: ICONS.contracts, color: "#7763b4" },
    { id: "invoices", label: "Rechnungen", icon: ICONS.invoices, color: "#a97b2f" },
    { id: "walk", label: "Rundgang", icon: ICONS.walk, color: "#5b8c4e" },
    ...(isAdmin
      ? [{ id: "inspections" as const, label: "Kontrolle", icon: ICONS.inspection, color: "#0f766e" }]
      : []),
  ];

  const roleChip = (
    <span className="max-w-[168px] truncate whitespace-nowrap rounded-full bg-fill px-2.5 py-1 text-[11px] font-semibold text-soft">
      {isAdmin ? "Admin" : "Mitarbeiter"}
      {companyName ? ` · ${companyName}` : ""}
    </span>
  );

  /** Desktop-Navigation: Hauptbereiche + die „Mehr"-Ansichten direkt. */
  const sideItems: { key: string; label: string; icon: ReactNode; active: boolean; go: () => void }[] = [
    ...visibleTabs
      .filter((id) => id !== "more")
      .map((id) => ({
        key: id,
        label: TAB_LABELS[id],
        icon: ICONS[id],
        active: tab === id,
        go: () => setTab(id),
      })),
    ...moreItems.map((item) => ({
      key: item.id,
      label: item.label,
      icon: item.icon,
      active: tab === "more" && moreView === item.id,
      go: () => {
        setTab("more");
        setMoreView(item.id);
      },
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
            <span className="flex items-center gap-3 rounded-full bg-ink px-4 py-2.5 text-[15px] font-semibold text-white">
              <TabIcon icon={ICONS.inspection} size={19} />
              Kontrolle
            </span>
          </nav>
          <div className="mt-auto flex flex-col gap-3 px-2">
            <span className="flex items-center gap-2">
              <NotificationsBell />
              <span className="max-w-[168px] truncate whitespace-nowrap rounded-full bg-fill px-2.5 py-1 text-[11px] font-semibold text-soft">
                Auftraggeber{companyName ? ` · ${companyName}` : ""}
              </span>
            </span>
            <p className="truncate text-sm text-faint">
              {userName} · {userEmail}
            </p>
            <button onClick={logout} className="self-start text-sm font-medium text-faint transition hover:text-ink">
              Abmelden
            </button>
          </div>
        </aside>
        <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-6 lg:mx-0 lg:min-w-0 lg:max-w-none lg:flex-1 lg:px-0">
          <header className="pt-6 lg:hidden">
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2.5">
                <Logo size={30} />
                <span className="text-[19px] font-bold tracking-tight">{BRAND.name}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="max-w-[168px] truncate whitespace-nowrap rounded-full bg-fill px-2.5 py-1 text-[11px] font-semibold text-soft">
                  Auftraggeber
                </span>
                <NotificationsBell />
                <button onClick={logout} className="text-sm font-medium text-faint transition hover:text-ink">
                  Abmelden
                </button>
              </span>
            </div>
          </header>
          <div className="flex-1 pb-24 pt-7 lg:mx-auto lg:w-full lg:max-w-6xl lg:px-10 lg:pb-32 lg:pt-10">
            <InspectionsView />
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
                item.active ? "bg-ink text-white shadow" : "text-soft hover:bg-fill hover:text-ink"
              }`}
            >
              <TabIcon icon={item.icon} size={19} />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-3 px-2">
          <span className="flex items-center gap-2">
            <NotificationsBell />
            {roleChip}
          </span>
          <p className="truncate text-sm text-faint">
            {userName} · {userEmail}
          </p>
          <button
            onClick={logout}
            className="self-start text-sm font-medium text-faint transition hover:text-ink"
          >
            Abmelden
          </button>
        </div>
      </aside>

      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-6 lg:mx-0 lg:min-w-0 lg:max-w-none lg:flex-1 lg:px-0">
        {/* ── Kopfbereich (Mobil) ────────────────────────────────────── */}
        <header className="pt-6 lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2.5">
              <Logo size={30} />
              <span className="text-[19px] font-bold tracking-tight">{BRAND.name}</span>
            </span>
            <span className="flex items-center gap-2">
              {/* Rollen-Kennzeichnung — überall sichtbar: Admin oder Mitarbeiter (+ Firma) */}
              {roleChip}
              <NotificationsBell />
              <button
                onClick={logout}
                className="text-sm font-medium text-faint transition hover:text-ink"
              >
                Abmelden
              </button>
            </span>
          </div>

          {/* Hauptnavigation als Segment-Leiste im Kopfbereich (keine Bottom-Bar mehr).
              Gleitende Aktiv-Pille wie bei den führenden Zeiterfassungs-Apps:
              ein Indikator fährt ruhig unter den aktiven Tab, Icon + Label inklusive. */}
          <nav
            ref={navRef}
            className="relative mt-5 flex rounded-full bg-fill p-1"
            role="tablist"
            aria-label="Hauptnavigation"
          >
            {pill && (
              <span
                aria-hidden
                className="absolute inset-y-1 rounded-full bg-ink shadow transition-all duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)]"
                style={{ left: pill.left, width: pill.width }}
              />
            )}
            {visibleTabs.map((id) => {
              const isActive = tab === id;
              return (
                <button
                  key={id}
                  data-tab={id}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setTab(id);
                    if (id === "more") setMoreView("menu");
                  }}
                  className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-[13px] font-semibold transition-colors duration-300 ${
                    isActive ? "text-white" : "text-soft hover:text-ink"
                  }`}
                >
                  <span className={`transition-transform duration-300 ${isActive ? "scale-110" : ""}`}>
                    <TabIcon icon={ICONS[id]} size={17} />
                  </span>
                  {TAB_LABELS[id]}
                </button>
              );
            })}
          </nav>
        </header>

        <div className="flex-1 pb-32 pt-7 lg:mx-auto lg:w-full lg:max-w-6xl lg:px-10 lg:pb-40 lg:pt-10">
          {tab === "home" && (
            <HomeView
              userName={userName}
              userRole={userRole}
              shifts={shifts}
              onStartShift={startShiftFromHome}
              onGoClock={() => setTab("clock")}
              onGoTeam={isAdmin ? () => setTab("admin") : undefined}
            />
          )}
          {tab === "clock" && <Clock shifts={shifts} onChanged={loadShifts} />}
          {tab === "schedule" && <ScheduleView shifts={shifts} />}
          {tab === "admin" && isAdmin && <AdminView />}
          {tab === "more" && (
            <>
              {moreView === "menu" && (
                <section>
                  <h2 className="text-headline font-bold tracking-tight">Mehr</h2>
                  <ul className="mt-6 flex flex-col">
                    {moreItems.map((item, i) => (
                      <li key={item.id} className={i > 0 ? "border-t border-fill" : ""}>
                        <button
                          onClick={() => setMoreView(item.id)}
                          className="flex w-full items-center gap-4 py-4 text-left transition hover:opacity-70"
                        >
                          <span
                            className="flex h-11 w-11 items-center justify-center rounded-full"
                            style={{ backgroundColor: `${item.color}1f`, color: item.color }}
                          >
                            <TabIcon icon={item.icon} />
                          </span>
                          <span className="text-[17px] font-semibold tracking-tight">{item.label}</span>
                          <span className="ml-auto text-line">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                              <path d="M9 5l7 7-7 7" />
                            </svg>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-8 text-sm text-faint">
                    {userName} · {userEmail}
                  </p>
                </section>
              )}
              {moreView !== "menu" && (
                <>
                  <button
                    onClick={() => setMoreView("menu")}
                    className="mb-5 text-sm font-medium text-faint transition hover:text-ink lg:hidden"
                  >
                    ← Mehr
                  </button>
                  {moreView === "week" && <WeekView shifts={shifts} />}
                  {moreView === "contracts" && <ContractsView />}
                  {moreView === "invoices" && <InvoicesView />}
                  {moreView === "walk" && <WalkView />}
                  {moreView === "inspections" && <InspectionsView />}
                </>
              )}
            </>
          )}
        </div>

        <AiComposer isAdmin={isAdmin} />
      </main>
    </div>
  );
}
