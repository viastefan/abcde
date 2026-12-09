"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BRAND } from "@/lib/brand";
import type { Shift } from "@/lib/types";
import Clock from "./Clock";
import WeekView from "./WeekView";
import ScheduleView from "./ScheduleView";
import ContractsView from "./ContractsView";
import InvoicesView from "./InvoicesView";
import WalkView from "./WalkView";

export type Tab = "clock" | "week" | "schedule" | "contracts" | "invoices" | "walk";

export const TAB_ICONS: Record<Tab, ReactNode> = {
  clock: (
    <>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 9.5V13l2.5 2M9.5 3.5h5" />
    </>
  ),
  week: <path d="M4 20V12M10 20V6M16 20v-8M3 20h18" />,
  schedule: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4" />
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

export const TAB_LABELS: Record<Tab, string> = {
  clock: "Stempeln",
  week: "Woche",
  schedule: "Kalender",
  contracts: "Verträge",
  invoices: "Rechnungen",
  walk: "Rundgang",
};

export default function AppShell({ userName }: { userName: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("clock");
  const [shifts, setShifts] = useState<Shift[]>([]);

  const loadShifts = useCallback(async () => {
    const res = await fetch("/api/shifts", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setShifts(data.shifts || []);
    }
  }, []);

  useEffect(() => {
    void loadShifts();
  }, [loadShifts]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/");
    router.refresh();
  }

  const firstName = userName.split(" ")[0] || userName;
  const visibleTabs: Tab[] = ["clock", "week", "schedule", "contracts", "invoices", "walk"];

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col px-6">
      <header className="flex items-center justify-between py-6">
        <span className="text-[17px] font-bold tracking-tight">{BRAND.name}</span>
        <button
          onClick={logout}
          className="text-sm font-medium text-neutral-500 transition hover:text-neutral-900"
        >
          Abmelden
        </button>
      </header>

      <p className="text-neutral-500">Hallo {firstName}</p>

      <div className="mt-6 flex-1 pb-28">
        {tab === "clock" && <Clock shifts={shifts} onChanged={loadShifts} />}
        {tab === "week" && <WeekView shifts={shifts} />}
        {tab === "schedule" && <ScheduleView shifts={shifts} />}
        {tab === "contracts" && <ContractsView />}
        {tab === "invoices" && <InvoicesView />}
        {tab === "walk" && <WalkView />}
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-neutral-100 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex w-full max-w-xl items-stretch justify-between px-2">
          {visibleTabs.map((id) => {
            const isActive = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition ${
                  isActive ? "text-neutral-900" : "text-neutral-400 hover:text-neutral-600"
                }`}
              >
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
                >
                  {TAB_ICONS[id]}
                </svg>
                {TAB_LABELS[id]}
              </button>
            );
          })}
        </div>
      </nav>
    </main>
  );
}
