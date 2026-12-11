"use client";

/**
 * Neue App-Spitze (Stefan, 11.12.2026, 19:35 Uhr): Der Header ist
 * KOMPLETT raus. Stattdessen:
 *  1. Der AVATAR oben links ersetzt das Menü-Icon — Tippen öffnet
 *     die Seitenleiste. Am Avatar hängt der Zähler der neuen
 *     Nachrichten („4 neue Nachrichten").
 *  2. NEUE Benachrichtigungen erscheinen direkt darunter als
 *     hochwertiger Glas-Container — jede einzeln wegklickbar (×),
 *     Tippen auf die Karte führt in die Inbox.
 * Desktop behält seine feste Seitenleiste; die Karten erscheinen
 * auch dort oben im Inhalt, der Avatar-Knopf nur mobil.
 */
import { useCallback, useEffect, useState } from "react";
import type { AppNotification } from "@/lib/types";
import { getActiveSite, getAutoSwitch, setActiveSite, setAutoSwitch, SITE_EVENT } from "@/lib/site-context";
import { DETAIL_BACK_EVENT, getDetailBack, hasDetailBack } from "@/lib/detail-nav";
import Avatar from "./Avatar";
import KiFigur from "./KiFigur";
import Sheet from "./Sheet";

const KIND_DOT: Record<string, string> = {
  "chat.message": "#2545d3",
  "material.request": "#7763b4",
  "material.status": "#7763b4",
  "cover.assigned": "#2545d3",
  assignment: "#2545d3",
  "absence.request": "#7763b4",
  "absence.decision": "#7763b4",
  "swap.request": "#2545d3",
  "swap.decision": "#2545d3",
  "time.decision": "#7763b4",
  "correction.request": "#7763b4",
  "correction.decision": "#7763b4",
  inspection: "#0f766e",
  report: "#2545d3",
  invite: "#5b8c4e",
  "geo.flag": "#b84a72",
  "shift.reminder": "#2545d3",
  "game.reward": "#7763b4",
};

export default function AppTopBar({
  userName,
  userEmail,
  userAvatarUrl,
  onOpenSidebar,
  onOpenInbox,
}: {
  userName: string;
  userEmail: string;
  userAvatarUrl?: string;
  onOpenSidebar: () => void;
  onOpenInbox: () => void;
}) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  // Kopfzeile (Stefan, 20:26/20:34 Uhr): Avatar + Name in EINER Reihe —
  // Unternehmensname, darunter das aktive Projekt. Tipp öffnet den
  // Unternehmens-/Projekt-Wechsler (inkl. Auto-Switch-Schalter).
  const [company, setCompany] = useState<{ name: string; sites: string[] } | null>(null);
  const [activeSite, setActiveSiteState] = useState("");
  const [autoSwitch, setAutoSwitchState] = useState(true);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  // Nativer Zustand (installierte App): Der Projekt-Wechsler öffnet
  // als schwebendes iOS-Pop-up statt als Bottom-Sheet (Stefan,
  // 22:06 Uhr) — im Web bleibt das Sheet wie bisher.
  const [standalone] = useState(
    () =>
      typeof window !== "undefined" &&
      (window.matchMedia?.("(display-mode: standalone)").matches ||
        (window.navigator as { standalone?: boolean }).standalone === true),
  );
  // IRIS sitzt jetzt HIER in der Kopfzeile (Stefan, 22:09 Uhr) —
  // gleich gross neben dem Profilbild. Sie schreibt einmal je
  // Sitzung „Los" (spell des Originals), danach Ruhe-Zustand.
  const [irisSpell, setIrisSpell] = useState<string | null>(null);
  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    try {
      if (sessionStorage.getItem("schifta:iris-greeted") === "1") return;
      sessionStorage.setItem("schifta:iris-greeted", "1");
    } catch { /* ohne Storage laeuft es bei jedem Start */ }
    t1 = window.setTimeout(() => setIrisSpell("Los"), 500);
    t2 = window.setTimeout(() => setIrisSpell(null), 2900);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, []);
  // Detail-Modus (Stefan, 20:42 Uhr): Ist eine Detail-Ansicht offen,
  // sitzt anstelle des Avatars der Zurück-Button in der Kopfzeile.
  const [detailBack, setDetailBackState] = useState(false);
  useEffect(() => {
    setDetailBackState(hasDetailBack());
    const onDetail = (e: Event) => setDetailBackState(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(DETAIL_BACK_EVENT, onDetail);
    return () => window.removeEventListener(DETAIL_BACK_EVENT, onDetail);
  }, []);

  useEffect(() => {
    setActiveSiteState(getActiveSite());
    setAutoSwitchState(getAutoSwitch());
    const onChange = (e: Event) => setActiveSiteState((e as CustomEvent<string>).detail || "");
    window.addEventListener(SITE_EVENT, onChange);
    return () => window.removeEventListener(SITE_EVENT, onChange);
  }, []);

  useEffect(() => {
    fetch("/api/company", { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null))
      .then((data) => {
        if (!data?.company) return;
        const sites = Array.isArray(data.company.sites)
          ? (data.company.sites as { name?: string }[]).map((s) => s.name).filter(Boolean) as string[]
          : [];
        setCompany({ name: String(data.company.name || ""), sites });
      })
      .catch(() => undefined);
  }, []);

  function chooseSite(name: string) {
    setActiveSite(name);
    setSwitcherOpen(false);
  }

  function toggleAutoSwitch() {
    const next = !autoSwitch;
    setAutoSwitch(next);
    setAutoSwitchState(next);
  }

  const load = useCallback(async () => {
    const res = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json().catch(() => null);
    if (!data) return;
    setItems(Array.isArray(data.notifications) ? data.notifications : []);
    setUnread(typeof data.unread === "number" ? data.unread : 0);
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 60_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  async function dismiss(id: string) {
    setItems((prev) => prev.filter((n) => n.id !== id));
    setUnread((u) => Math.max(0, u - 1));
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "dismiss", id }),
    }).catch(() => undefined);
    void load();
  }

  const fresh = items.filter((n) => !n.readAt).slice(0, 2);

  return (
    <div className="pt-[max(0.5rem,env(safe-area-inset-top))]">
      {/* Kopfzeile (Stefan, 20:26 + 20:34 + 20:35 Uhr): Rundes
          Profilfoto eingereiht, daneben der Name — Unternehmen bzw.
          Profilname. Tipp auf den Namen öffnet den Wechsler. Alles
          sitzt weit oben, der Inhalt beginnt direkt darunter. */}
      <div className="flex items-center gap-3">
        {detailBack ? (
          <button
            type="button"
            onClick={() => getDetailBack()?.()}
            aria-label="Zurück"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white shadow-sm ring-1 ring-line transition active:scale-95 lg:hidden"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label={unread > 0 ? `Menü öffnen — ${unread} neue Nachrichten` : "Menü öffnen"}
            className="relative shrink-0 rounded-full transition active:scale-95 lg:hidden"
          >
            <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={44} />
            {unread > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-primary px-1 text-[11.5px] font-bold text-white ring-2 ring-paper">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
        )}
        {!detailBack && (
          <span className="animate-hallo shrink-0 lg:hidden" aria-hidden>
            <KiFigur
              variante="blau"
              zustand="ruhig"
              spell={irisSpell}
              className="h-11 w-11 drop-shadow-[0_3px_8px_rgba(23,20,16,0.20)]"
            />
          </span>
        )}
        <button
          type="button"
          onClick={() => setSwitcherOpen(true)}
          aria-label="Unternehmen oder Projekt wechseln"
          className="flex min-w-0 flex-1 items-center gap-2 text-left transition active:opacity-70 lg:pointer-events-none"
        >
          <span className="min-w-0">
            <span className="block truncate text-[17px] font-bold leading-[1.15] tracking-tight">
              {company?.name || userName}
            </span>
            <span className="block truncate text-[13px] font-medium leading-tight text-soft">
              {activeSite || "Alle Projekte"}
              {unread > 0 ? ` · ${unread} neue ${unread === 1 ? "Nachricht" : "Nachrichten"}` : ""}
            </span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-faint lg:hidden">
            <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />
          </svg>
        </button>
      </div>

      {/* Unternehmens-/Projekt-Wechsler */}
      <Sheet open={switcherOpen && !standalone} onClose={() => setSwitcherOpen(false)} label="Unternehmen oder Projekt wechseln">
        <div className="px-1 pb-2">
          <p className="text-[19px] font-bold tracking-tight">{company?.name || userName}</p>
          <p className="mt-0.5 text-[13.5px] font-medium text-soft">
            Wähle das Projekt, mit dem du gerade arbeitest.
          </p>
          <div className="mt-4 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => chooseSite("")}
              className={`flex items-center justify-between rounded-2xl px-4 py-3 text-left text-[15px] font-semibold transition ${
                activeSite === "" ? "bg-primary-faint text-primary" : "bg-fill text-ink hover:bg-line"
              }`}
            >
              Alle Projekte
              {activeSite === "" && <span aria-hidden className="font-bold">✓</span>}
            </button>
            {(company?.sites || []).map((site) => (
              <button
                key={site}
                type="button"
                onClick={() => chooseSite(site)}
                className={`flex items-center justify-between rounded-2xl px-4 py-3 text-left text-[15px] font-semibold transition ${
                  activeSite === site ? "bg-primary-faint text-primary" : "bg-fill text-ink hover:bg-line"
                }`}
              >
                {site}
                {activeSite === site && <span aria-hidden className="font-bold">✓</span>}
              </button>
            ))}
            {(company?.sites || []).length === 0 && (
              <p className="rounded-2xl bg-fill px-4 py-3 text-[13.5px] font-medium text-soft">
                Noch keine Projekte angelegt — sie erscheinen hier, sobald dein Admin Objekte anlegt.
              </p>
            )}
          </div>

          {/* Auto-Switch (Stefan, 20:27 Uhr): einstellbar, manuell
              wechseln bleibt jederzeit möglich. */}
          <button
            type="button"
            onClick={toggleAutoSwitch}
            aria-pressed={autoSwitch}
            className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-fill px-4 py-3.5 text-left transition hover:bg-line"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold tracking-tight">Auto-Switch</span>
              <span className="mt-0.5 block text-[13px] font-medium leading-snug text-soft">
                Wechselt automatisch ins Projekt, sobald dort ein Einsatz für dich beginnt.
                Von Hand wechseln geht jederzeit.
              </span>
            </span>
            <span
              aria-hidden
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${autoSwitch ? "bg-primary" : "bg-line"}`}
            >
              <span
                className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${autoSwitch ? "left-[22px]" : "left-0.5"}`}
              />
            </span>
          </button>
        </div>
      </Sheet>

      {/* Nativer iOS-Wechsler (nur installierte App, Stefan 22:06):
          Schwebendes Glas-Pop-up unter der Kopfzeile statt Sheet —
          weich einblendend, Tipp daneben schliesst. */}
      {standalone && switcherOpen && (
        <div className="fixed inset-0 z-[80] lg:hidden" role="dialog" aria-label="Unternehmen oder Projekt wechseln">
          <div aria-hidden className="absolute inset-0" onClick={() => setSwitcherOpen(false)} />
          <div className="animate-rise absolute left-4 right-4 top-[calc(env(safe-area-inset-top,0px)+4.25rem)] rounded-[26px] bg-paper/90 p-4 shadow-pop backdrop-blur-2xl">
            <p className="text-[17px] font-bold tracking-tight">{company?.name || userName}</p>
            <div className="mt-3 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => chooseSite("")}
                className={`flex items-center justify-between rounded-2xl px-4 py-3 text-left text-[15px] font-semibold transition ${
                  activeSite === "" ? "bg-primary-faint text-primary" : "bg-fill text-ink"
                }`}
              >
                Alle Projekte
                {activeSite === "" && <span aria-hidden className="font-bold">✓</span>}
              </button>
              {(company?.sites || []).map((site) => (
                <button
                  key={site}
                  type="button"
                  onClick={() => chooseSite(site)}
                  className={`flex items-center justify-between rounded-2xl px-4 py-3 text-left text-[15px] font-semibold transition ${
                    activeSite === site ? "bg-primary-faint text-primary" : "bg-fill text-ink"
                  }`}
                >
                  {site}
                  {activeSite === site && <span aria-hidden className="font-bold">✓</span>}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleAutoSwitch}
              aria-pressed={autoSwitch}
              className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-fill px-4 py-3 text-left transition"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold tracking-tight">Auto-Switch</span>
                <span className="mt-0.5 block text-[13px] font-medium leading-snug text-soft">
                  Wechselt automatisch ins Projekt, sobald dort ein Einsatz beginnt.
                </span>
              </span>
              <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition ${autoSwitch ? "bg-primary" : "bg-line"}`}>
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${autoSwitch ? "left-[22px]" : "left-0.5"}`} />
              </span>
            </button>
          </div>
        </div>
      )}

      {fresh.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {fresh.map((n) => (
            <div
              key={n.id}
              className="animate-rise flex items-start gap-3 rounded-[20px] bg-white/75 p-3.5 pr-2.5 shadow-pop backdrop-blur-xl"
            >
              <span
                className="mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: KIND_DOT[n.kind] || "#2545d3" }}
                aria-hidden
              />
              <button type="button" onClick={onOpenInbox} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[14.5px] font-bold leading-snug tracking-tight">{n.title}</span>
                {n.body && <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-snug text-soft">{n.body}</span>}
              </button>
              <button
                type="button"
                onClick={() => void dismiss(n.id)}
                aria-label="Benachrichtigung wegklicken"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-faint transition hover:bg-fill hover:text-ink active:scale-95"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          ))}
          {unread > fresh.length && (
            <button
              type="button"
              onClick={onOpenInbox}
              className="self-start rounded-full bg-fill px-3.5 py-1.5 text-[12.5px] font-semibold text-soft transition hover:text-ink"
            >
              + {unread - fresh.length} weitere in der Inbox
            </button>
          )}
        </div>
      )}
    </div>
  );
}
