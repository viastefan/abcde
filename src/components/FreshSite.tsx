"use client";

/**
 * Neues Objekt bei „Heute", noch ohne Schicht (Stefan, 16.12.2026). Was noch fehlt, steht
 * auf der Karte; jeder erledigte Schritt verschwindet, mit der ersten geplanten Schicht
 * ist es die normale Karte. iPhone: SiteSetupRows und TodayContainer.fresh.
 */
import { useCallback, useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

export type FreshData = { sites: { name: string; address?: string; lat: number; lng: number }[]; invites: { email: string; site?: string }[]; team: number };
const NONE: FreshData = { sites: [], invites: [], team: 0 };

export function useFreshSites(on: boolean): FreshData {
  const [d, setD] = useState<FreshData>(NONE);
  const load = useCallback(async () => {
    const r = await fetch("/api/sites/fresh", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
  }, []);
  useEffect(() => {
    if (!on) return;
    void load();
    const again = () => void load();
    const names = ["schifta:sites-changed", "schifta:schedule-changed", "schifta:invites-changed", "schifta:live-tick"];
    names.forEach((n) => window.addEventListener(n, again));
    return () => names.forEach((n) => window.removeEventListener(n, again));
  }, [on, load]);
  return on ? d : NONE;
}

const create = (kind: string) => window.dispatchEvent(new CustomEvent("schifta:create", { detail: kind }));

export function SetupRows({ site, data }: { site: string; data: FreshData }) {
  const { t } = useT();
  const here = data.invites.filter((i) => (i.site || "").toLowerCase() === site.toLowerCase());
  // Erst die Einladungen aus diesem Objekt, ohne Team alle offenen.
  const open = here.length ? here : data.team ? [] : data.invites;
  const row = (icon: React.ReactNode, title: string, sub: string, go: () => void) => (
    <button type="button" onClick={go}>
      <i aria-hidden><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{icon}</svg></i>
      <span><b>{title}</b>{sub}</span>
    </button>
  );
  return (
    <div className="dc-setup">
      {open.length > 0
        ? row(<path d="M7 3h10M7 21h10M8 3v4l4 5 4-5V3M8 21v-4l4-5 4 5v4" />, open.length === 1 ? open[0].email : t("fs.people", { n: open.length }), t("fs.pending"), () => window.dispatchEvent(new CustomEvent("schifta:go", { detail: { tab: "admin" } })))
        : !data.team && row(<><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c1-4 4-6 7.5-6s6.500 2 7.500 6" /></>, t("fs.invite"), t("fs.alone"), () => create("invite"))}
      {row(<><rect x="3.500" y="5" width="17" height="15.500" rx="4" /><path d="M3.500 10h17M8 3v4M16 3v4" /></>, t("fs.plan"), t("fs.none"), () => create("shift"))}
    </div>
  );
}
