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
import { CREATE_PROJECT_EVENT, SITES_CHANGED_EVENT } from "./ProjectCreateSheet";
import { CREATE_MENU_EVENT } from "./CreateMenuSheet";

const KIND_DOT: Record<string, string> = {
  "chat.message": "#8a8f98",
  "material.request": "#7763b4",
  "material.status": "#7763b4",
  "cover.assigned": "#8a8f98",
  assignment: "#8a8f98",
  "absence.request": "#7763b4",
  "absence.decision": "#7763b4",
  "swap.request": "#8a8f98",
  "swap.decision": "#8a8f98",
  "time.decision": "#7763b4",
  "correction.request": "#7763b4",
  "correction.decision": "#7763b4",
  inspection: "#0f766e",
  report: "#8a8f98",
  invite: "#5b8c4e",
  "geo.flag": "#b84a72",
  "shift.reminder": "#8a8f98",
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
  // Der Chevron am Firmennamen in der Sidebar (Stefan, 12.12.2026,
  // 11:59 Uhr) öffnet denselben Wechsler über ein Fenster-Event.
  useEffect(() => {
    const open = () => setSwitcherOpen(true);
    window.addEventListener("schifta:open-switcher", open);
    return () => window.removeEventListener("schifta:open-switcher", open);
  }, []);
  // Umschalter-Regel (Stefan, 23:50 Uhr): Der Projekt-Wechsel ist
  // ÜBERALL dieselbe Komponente mit demselben Verhalten — das Sheet.
  // Das frühere Sonder-Pop-up der installierten App ist entfallen.
  // Mitglieder-Stapel IN der Kopfzeile (Stefan, 23:53 Uhr): Neben
  // seinem Profilbild sitzt die IRIS, daneben reihen sich die
  // WEITEREN Mitglieder des AKTIVEN Projekts als halb überlappender
  // Avatar-Stapel ein. Beim Projekt-Wechsel folgt die Reihe dem
  // Projekt (Daten: /api/projects/today, Zeilen je Projekt).
  const [groupRows, setGroupRows] = useState<{ name: string; members: GroupPerson[] }[]>([]);
  const [groupConnectors, setGroupConnectors] = useState<{ id: string; label: string }[]>([]);
  // Admin-Status für die Erstellen-Zugänge (Plus im Header +
  // Anlegen-Knopf im Wechsler, Stefan, 12.12.2026, 11:15 Uhr).
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/projects/today", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json().catch(() => null);
      if (!data) return;
      setIsAdmin(Boolean(data.isAdmin));
      const rows: { name?: string; members?: GroupPerson[]; connectors?: { id: string; label: string }[] }[] =
        Array.isArray(data.projects) && data.projects.length > 0
          ? data.projects
          : Array.isArray(data.team) && data.team.length > 0
            ? [{ name: "", members: data.team as GroupPerson[], connectors: (data.connectors || []) as { id: string; label: string }[] }]
            : [];
      setGroupRows(rows.map((r) => ({ name: r.name || "", members: r.members || [] })));
      const byId = new Map<string, { id: string; label: string }>();
      for (const row of rows) {
        for (const c of row.connectors || []) if (!byId.has(c.id)) byId.set(c.id, c);
      }
      for (const c of (data.connectors || []) as { id: string; label: string }[]) {
        if (!byId.has(c.id)) byId.set(c.id, c);
      }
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
    // Firmen-/Projektliste laden — und bei „sites-changed" (neues
    // Projekt wurde irgendwo angelegt) sofort auffrischen, damit
    // Wechsler + Kopfzeile den neuen Ort ohne Reload zeigen.
    const loadCompany = () => {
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
    };
    loadCompany();
    window.addEventListener(SITES_CHANGED_EVENT, loadCompany);
    return () => window.removeEventListener(SITES_CHANGED_EVENT, loadCompany);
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

  // Stapel-Mitglieder des AKTIVEN Projekts (Stefan, 23:53 Uhr):
  // „Alle Projekte" = alle Projekte zusammen; sonst nur die Zeile
  // des gewählten Projekts. Er selbst steht NICHT im Stapel — sein
  // Bild ist der Menü-Knopf daneben.
  const stackMembers = (() => {
    const row = activeSite ? groupRows.find((r) => r.name === activeSite) : undefined;
    let pool: GroupPerson[];
    if (row) {
      pool = row.members;
    } else {
      const byEmail = new Map<string, GroupPerson>();
      for (const r of groupRows) {
        for (const m of r.members) {
          if (!byEmail.has(m.email.toLowerCase())) byEmail.set(m.email.toLowerCase(), m);
        }
      }
      pool = [...byEmail.values()];
    }
    return pool.filter((m) => m.email.toLowerCase() !== userEmail.toLowerCase());
  })();
  const STACK_MAX = 5;

  // Das EINE Projekt eines Mitarbeiters (Stefan, 12.12.2026,
  // 11:43 Uhr): aus seiner Projekt-Zeile bzw. dem einzigen Objekt
  // der Firma abgeleitet — der Wechsler ist Admin-Sache.
  const memberProject =
    groupRows.length === 1 ? groupRows[0].name : company?.sites.length === 1 ? company.sites[0] : "";

  return (
    // Abstand zur Infoleiste (Stefan, 23:41 Uhr): Die Kopfzeile sass
    // zu nah an der Statusleiste — 20 px mehr Luft oben. Präzisierung
    // (Stefan, 12.12., 11:20 Uhr): Der Header wird insgesamt minimal
    // KLEINER/kompakter (etwas weniger Höhe), dafür DICKER/kräftiger
    // (extrabold Schrift, stärkere Striche) — Basis 24 px bzw.
    // Safe-Area + 16 px statt 28/+20.
    <div className="pt-[max(1.5rem,calc(env(safe-area-inset-top)+1rem))]">
      {/* Kopfzeile (Stefan, 20:26 + 20:34 + 20:35 Uhr): Rundes
          Profilfoto eingereiht, daneben der Name — Unternehmen bzw.
          Profilname. Tipp auf den Namen öffnet den Wechsler. Alles
          sitzt weit oben, der Inhalt beginnt direkt darunter. */}
      <div className="flex items-center">
        {detailBack ? (
          <button
            type="button"
            onClick={() => getDetailBack()?.()}
            aria-label="Zurück"
            className="glass-btn grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink transition active:scale-95 lg:hidden"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label={unread > 0 ? `Menü öffnen — ${unread} neue Nachrichten` : "Menü öffnen"}
            className="relative z-30 shrink-0 rounded-full transition active:scale-95 lg:hidden"
          >
            {/* Profilbild minimal kleiner (Stefan, 23:41 Uhr):
                40 statt 44 px — nur dezent. */}
            <Avatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={40} />
            {/* Dezenter Menü-Hinweis (Stefan, 22:54 Uhr): ein kleines
                Linien-Zeichen unten rechts am Profilbild — unauffällig,
                aber verständlich: Hier tippen öffnet die Sidebar. */}
            <span
              aria-hidden
              className="glass-btn absolute -bottom-0.5 -right-0.5 grid h-[18px] w-[18px] place-items-center rounded-full text-ink ring-2 ring-paper"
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
        {/* Iris + Mitglieder als EINE überlappende KETTE in der
            Kopfzeile (Stefan, 23:53 Uhr + Präzisierung 12.12.,
            11:08 Uhr): Die Iris ist GENAU SO GROSS wie das Profilbild
            (40 px) und alle Glieder reihen sich INEINANDER — jedes
            schiebt sich zur Hälfte unter das vorherige, wie die
            Mitglieder-Avatare: Profil → Iris → Mitglieder →
            Konnektoren, eine zusammenhängende Reihe ohne Lücken. */}
        {!detailBack && (
          <button
            type="button"
            onClick={onOpenGroup}
            aria-label="Projekt-Gruppe ansehen"
            className="relative z-10 -ml-5 flex shrink-0 items-center lg:hidden"
          >
            {/* Iris FREI auf dem Grund (Stefan, 12.12.2026, 11:51 Uhr):
                KEINE weisse Scheibe dahinter — und sichtbar EXAKT so
                gross wie das Profilbild: Die Kugel füllt nur ~83 %
                ihrer Canvas-Box, deshalb rendert die Figur in 48 px
                im 40-px-Ketten-Slot (Überstand transparent).
                MITTIG-REGEL (Stefan, 12.12.2026, 14:23 Uhr): Profilbild
                und Iris stehen EXAKT auf einer Mittelachse — die Iris
                ist dafür ABSOLUT auf der Slot-Mitte verankert
                (translate -50 %/-50 %): Das alte Grid-Zentrieren liess
                die übergrosse Figur an der Slot-Oberkante kleben
                (gemessen 3,75 px zu tief). */}
            <span
              className="relative block h-10 w-10 shrink-0"
              style={{ zIndex: 30 }}
              aria-hidden
            >
              <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2">
                <KiFigur variante="blau" zustand="ruhig" className="h-[48px] w-[48px] shrink-0" />
              </span>
            </span>
            {stackMembers.length > 0 && (
              <span className="flex items-center" aria-hidden>
                {stackMembers.slice(0, STACK_MAX).map((m, i) => (
                  <span
                    key={m.email}
                    title={m.name}
                    className="relative -ml-5 block rounded-full ring-2 ring-paper"
                    style={{ zIndex: 20 - i }}
                  >
                    <Avatar name={m.name} email={m.email} avatarUrl={m.avatarUrl} size={40} />
                    {(m.isOwner || m.memberRole === "lead") && (
                      <span className="absolute inset-0 rounded-full ring-2 ring-primary" aria-hidden />
                    )}
                    {m.live && (
                      <span className="absolute -bottom-0.5 -right-0.5 z-10 h-2.5 w-2.5 rounded-full bg-live ring-2 ring-paper" aria-hidden />
                    )}
                  </span>
                ))}
                {stackMembers.length > STACK_MAX && (
                  <span
                    className="relative z-0 -ml-5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-fill text-[12px] font-bold text-soft ring-2 ring-paper"
                    aria-label={`${stackMembers.length - STACK_MAX} weitere Personen`}
                  >
                    +{stackMembers.length - STACK_MAX}
                  </span>
                )}
                {groupConnectors.map((c, ci) => (
                  <span
                    key={c.id}
                    title={c.label}
                    aria-label={c.label}
                    className="relative -ml-5 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white card-soft ring-2 ring-paper"
                    style={{ zIndex: -1 - ci }}
                  >
                    {c.id === "claude" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src="/connectors/claude-glyph.png" alt="" width={19} height={19} />
                    ) : (
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-soft" aria-hidden>
                        <circle cx="8" cy="15" r="4.5" />
                        <path d="M11.2 11.8 20 3m-3.4 1.6 3 3M14.5 6.5l3 3" />
                      </svg>
                    )}
                  </span>
                ))}
              </span>
            )}
          </button>
        )}
        {/* Titelblock: Unternehmen + Projekt. Der UMSCHALTER ist
            nur für ADMINS (Stefan, 12.12.2026, 11:43 Uhr) —
            Mitarbeiter haben genau EIN Projekt: Bei ihnen steht nur
            ihr Projekt, ohne Wechsel-Interaktion und ohne Chevron.
            Projektname kräftiger + grösser (selbe Ansage): fett
            statt semibold, 14 statt 13 px. */}
        {isAdmin ? (
          <button
            type="button"
            onClick={() => setSwitcherOpen(true)}
            aria-label="Unternehmen oder Projekt wechseln"
            className="ml-3 flex min-w-0 flex-1 items-center gap-2 text-left transition active:opacity-70 lg:ml-0 lg:pointer-events-none"
          >
            <span className="min-w-0">
              <span className="block truncate text-[17px] font-extrabold leading-[1.12] tracking-[-0.03em]">
                {company?.name || BRAND.name}
              </span>
              <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.01em] text-soft">
                {activeSite || "Alle Projekte"}
                {unread > 0 ? ` · ${unread} neue ${unread === 1 ? "Nachricht" : "Nachrichten"}` : ""}
              </span>
            </span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-soft lg:hidden">
              <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />
            </svg>
          </button>
        ) : (
          <div className="ml-3 flex min-w-0 flex-1 items-center gap-2 text-left lg:ml-0" aria-label="Dein Projekt">
            <span className="min-w-0">
              <span className="block truncate text-[17px] font-extrabold leading-[1.12] tracking-[-0.03em]">
                {company?.name || BRAND.name}
              </span>
              <span className="block truncate text-[15px] font-bold leading-tight tracking-[-0.01em] text-soft">
                {activeSite || memberProject}
                {unread > 0 ? ` · ${unread} neue ${unread === 1 ? "Nachricht" : "Nachrichten"}` : ""}
              </span>
            </span>
          </div>
        )}
        {/* Aktions-Plus (Stefan, 12.12.2026, 11:15 Uhr; seit
            14:14 Uhr für ALLE Rollen): Rechts oben im Header —
            öffnet das Plus-Menü (Schicht direkt starten, Notiz,
            Nachricht ans Team; für Admins zusätzlich Projekt,
            Aufgabe, Schicht planen, Einladung).
            Glas-Regel (Stefan, 12.12.2026, 13:08 Uhr): Das Plus ist
            Liquid Glass wie alle Header-Buttons — KEIN schwarzer
            Vollkreis, kein deckender Hintergrund, in beiden Modi. */}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(CREATE_MENU_EVENT))}
          aria-label="Aktionen öffnen"
          title="Aktionen"
          className="glass-btn ml-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink transition active:scale-95"
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>

      {/* Unternehmens-/Projekt-Wechsler */}
      <Sheet open={switcherOpen} onClose={() => setSwitcherOpen(false)} label="Unternehmen oder Projekt wechseln">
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
            {(company?.sites || []).length === 0 && !isAdmin && (
              <p className="rounded-2xl bg-fill px-4 py-3 text-[13.5px] font-medium text-soft">
                Noch keine Projekte angelegt — sie erscheinen hier, sobald dein Admin Objekte anlegt.
              </p>
            )}
            {/* Direkt aus dem Wechsler anlegen (Stefan, 12.12.2026,
                11:15 Uhr): Admins sehen hier IMMER den Anlegen-Weg —
                er öffnet das grosse Projekt+Objekt-Sheet. */}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSwitcherOpen(false);
                  window.setTimeout(() => window.dispatchEvent(new Event(CREATE_PROJECT_EVENT)), 90);
                }}
                className="flex items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-left text-[15px] font-bold text-paper transition hover:opacity-90 active:scale-[0.99]"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" aria-hidden>
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Neues Projekt anlegen
              </button>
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

      {fresh.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          {fresh.map((n) => (
            <div
              key={n.id}
              className="animate-rise flex items-start gap-3 rounded-[20px] bg-white/75 p-3.5 pr-2.5 shadow-pop backdrop-blur-xl"
            >
              <span
                className="mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: KIND_DOT[n.kind] || "#8a8f98" }}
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
