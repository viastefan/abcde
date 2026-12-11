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
import { BRAND } from "@/lib/brand";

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

type GroupPerson = {
  name: string;
  email: string;
  avatarUrl?: string;
  memberRole?: string;
  isOwner: boolean;
  live?: boolean;
};

export default function AppTopBar({
  userName,
  userEmail,
  userAvatarUrl,
  onOpenSidebar,
  onOpenInbox,
  onOpenGroup,
}: {
  userName: string;
  userEmail: string;
  userAvatarUrl?: string;
  onOpenSidebar: () => void;
  onOpenInbox: () => void;
  /** Tipp auf die Mitglieder-Reihe oben (Gruppen-Ansicht öffnen). */
  onOpenGroup?: () => void;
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
  // Mitglieder-Reihe (Stefan, 22:54 Uhr): Alle Mitwirkenden des
  // Projekts stehen als KLEINE Profilbilder oben in der Kopfzeile —
  // die IRIS sitzt in derselben Reihe, gleiche Grösse (30 px), alles
  // exakt vertikal mittig. Maximal 7 Personen sichtbar, der Rest als
  // „+N"-Kreis. Daten: /api/projects/today (wie bisher die Home).
  const [groupMembers, setGroupMembers] = useState<GroupPerson[]>([]);
  const [groupConnectors, setGroupConnectors] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/projects/today", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json().catch(() => null);
      if (!data) return;
      const rows: { members?: GroupPerson[]; connectors?: { id: string; label: string }[] }[] =
        Array.isArray(data.projects) && data.projects.length > 0
          ? data.projects
          : Array.isArray(data.team) && data.team.length > 0
            ? [{ members: data.team as GroupPerson[], connectors: (data.connectors || []) as { id: string; label: string }[] }]
            : [];
      const byEmail = new Map<string, GroupPerson>();
      const byId = new Map<string, { id: string; label: string }>();
      for (const row of rows) {
        for (const m of row.members || []) {
          if (!byEmail.has(m.email.toLowerCase())) byEmail.set(m.email.toLowerCase(), m);
        }
        for (const c of row.connectors || []) if (!byId.has(c.id)) byId.set(c.id, c);
      }
      for (const c of (data.connectors || []) as { id: string; label: string }[]) {
        if (!byId.has(c.id)) byId.set(c.id, c);
      }
      setGroupMembers([...byEmail.values()]);
      setGroupConnectors([...byId.values()]);
    })();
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
    // Abstand zur Infoleiste (Stefan, 23:41 Uhr): Die Kopfzeile sass
    // zu nah an der Statusleiste — 20 px mehr Luft oben (28 px Basis
    // bzw. Safe-Area + 20 px), damit die Reihe frei darunter steht.
    <div className="pt-[max(1.75rem,calc(env(safe-area-inset-top)+1.25rem))]">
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
            {/* Profilbild minimal kleiner (Stefan, 23:41 Uhr):
                40 statt 44 px — nur dezent. */}
            <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={40} />
            {/* Dezenter Menü-Hinweis (Stefan, 22:54 Uhr): ein kleines
                Linien-Zeichen unten rechts am Profilbild — unauffällig,
                aber verständlich: Hier tippen öffnet die Sidebar. */}
            <span
              aria-hidden
              className="absolute -bottom-0.5 -right-0.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-ink text-paper ring-2 ring-paper"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
                <path d="M4 7h16M4 12h16M4 17h10" />
              </svg>
            </span>
            {unread > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-primary px-1 text-[11.5px] font-bold text-white ring-2 ring-paper">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={() => setSwitcherOpen(true)}
          aria-label="Unternehmen oder Projekt wechseln"
          className="flex min-w-0 flex-1 items-center gap-2 text-left transition active:opacity-70 lg:pointer-events-none"
        >
          <span className="min-w-0">
            {/* Header-Schrift KLEINER + Laufweite enger (Stefan,
                22:54/22:56 Uhr — die Firmenname-Zeile war zu gross). */}
            {/* Struktur-Regel (Stefan, 23:42 Uhr): Oben steht das
                UNTERNEHMEN als Titel, darunter das aktive Projekt —
                die PERSON ist nie die Überschrift (nur Avatar/Menü).
                Ohne Firmennamen steht die Marke, nie der Personenname. */}
            <span className="block truncate text-[15px] font-bold leading-[1.15] tracking-[-0.03em]">
              {company?.name || BRAND.name}
            </span>
            <span className="block truncate text-[12.5px] font-medium leading-tight tracking-[-0.01em] text-soft">
              {activeSite || "Alle Projekte"}
              {unread > 0 ? ` · ${unread} neue ${unread === 1 ? "Nachricht" : "Nachrichten"}` : ""}
            </span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-faint lg:hidden">
            <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />
          </svg>
        </button>
      </div>

      {/* Mitglieder-Reihe (Stefan, 22:54 Uhr): Iris + alle
          Mitwirkenden + Konnektoren KLEIN (30 px) in EINER Reihe,
          gleiche Grösse, exakt vertikal mittig. Bis 7 Personen,
          danach ein „+N"-Kreis. Nur mobil (Desktop hat seine
          feste Leiste). */}
      {!detailBack && groupMembers.length > 0 && (
        <button
          type="button"
          onClick={onOpenGroup}
          aria-label="Projekt-Gruppe ansehen"
          className="mt-2.5 flex w-full items-center gap-1.5 overflow-x-auto pb-0.5 text-left [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden"
        >
          <span className="grid h-[30px] w-[30px] shrink-0 place-items-center" aria-hidden>
            <KiFigur variante="blau" zustand="ruhig" className="h-[30px] w-[30px]" />
          </span>
          {groupMembers.slice(0, 7).map((m) => (
            <span key={m.email} className="relative shrink-0" title={m.name}>
              <span
                className={`block rounded-full ${
                  m.isOwner || m.memberRole === "lead" ? "ring-2 ring-primary" : ""
                }`}
              >
                <Avatar name={m.name} email={m.email} avatarUrl={m.avatarUrl} size={30} />
              </span>
              {m.live && (
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-live ring-2 ring-paper" aria-hidden />
              )}
            </span>
          ))}
          {groupMembers.length > 7 && (
            <span
              className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-fill text-[11px] font-bold text-soft"
              aria-label={`${groupMembers.length - 7} weitere Personen`}
            >
              +{groupMembers.length - 7}
            </span>
          )}
          {groupConnectors.map((c) => (
            <span
              key={c.id}
              title={c.label}
              aria-label={c.label}
              className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-white card-soft"
            >
              {c.id === "claude" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src="/connectors/claude-glyph.png" alt="" width={15} height={15} />
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-soft" aria-hidden>
                  <circle cx="8" cy="15" r="4.5" />
                  <path d="M11.2 11.8 20 3m-3.4 1.6 3 3M14.5 6.5l3 3" />
                </svg>
              )}
            </span>
          ))}
        </button>
      )}

      {/* Unternehmens-/Projekt-Wechsler */}
      <Sheet open={switcherOpen && !standalone} onClose={() => setSwitcherOpen(false)} label="Unternehmen oder Projekt wechseln">
        <div className="px-1 pb-2">
          <p className="text-[19px] font-bold tracking-tight">{company?.name || BRAND.name}</p>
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
            <p className="text-[17px] font-bold tracking-tight">{company?.name || BRAND.name}</p>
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
