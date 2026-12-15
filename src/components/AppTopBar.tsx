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
import { useLayoutEffect, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { AppNotification } from "@/lib/types";
import { getActiveSite, getAutoSwitch, setActiveSite, setAutoSwitch, SITE_EVENT } from "@/lib/site-context";
import { DETAIL_BACK_EVENT, getDetailBack, hasDetailBack } from "@/lib/detail-nav";
import Avatar from "./Avatar";
import { RoleHaloAvatar } from "./RoleHalo";
import type { RoleKind } from "@/lib/rolehalo";
import ObjectIcon from "./ObjectIcon";
import { AiSignDock } from "./AiSign";
import Iris from "./Iris";
import { CREATE_PROJECT_EVENT, SITES_CHANGED_EVENT } from "./ProjectCreateSheet";
import { CREATE_MENU_EVENT } from "./CreateMenuSheet";
import type { ObjectRow } from "./objects/shared";
import { getPageAction, PAGE_ACTION_EVENT, type PageActionDef } from "@/lib/pageAction";
import { useT } from "@/lib/i18n/client";

const KIND_DOT: Record<string, string> = {
  "chat.message": "#8a8f98",
  "material.request": "#6b6560",
  "material.status": "#6b6560",
  "cover.assigned": "#8a8f98",
  assignment: "#8a8f98",
  "absence.request": "#6b6560",
  "absence.decision": "#6b6560",
  "swap.request": "#8a8f98",
  "swap.decision": "#8a8f98",
  "time.decision": "#6b6560",
  "correction.request": "#6b6560",
  "correction.decision": "#6b6560",
  inspection: "#4e4337",
  report: "#8a8f98",
  invite: "#1a1916",
  "geo.flag": "#b84a72",
  "shift.reminder": "#8a8f98",
  "game.reward": "#6b6560",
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
  showNotices = true,
  showCount = true,
  roleKind = "worker",
  roleAnimated = false,
  onSettings,
  onLogout,
}: {
  /** Langer Druck aufs Profilbild: Einstellungen / Abmelden. */
  onSettings?: () => void;
  onLogout?: () => void;
  userName: string;
  userEmail: string;
  userAvatarUrl?: string;
  onOpenSidebar: () => void;
  onOpenInbox: () => void;
  /** Tipp auf die Mitglieder-Reihe oben (Gruppen-Ansicht öffnen). */
  onOpenGroup?: () => void;
  /** Eigene Rolle (Admin/Mitarbeiter/Kunde) aus den echten
      Sitzungs-Daten der Shell. Der Gradient-Halo hinter dem
      Profilbild wurde auf Stefans Ansage (13.12.2026, 08:08 Uhr)
      wieder entfernt — die Rolle zeigt nur noch die Sidebar-Pille;
      die Props bleiben für die Shell-Verdrahtung bestehen. */
  roleKind?: RoleKind;
  /** Früher: animierte Halo-Wirkung ab Plus/Ultra — mit dem Halo
      (08:08 Uhr) entfernt, Prop bleibt kompatibel bestehen. */
  roleAnimated?: boolean;
  /** Neue Nachrichten als Hinweis-Karten unter dem Kopf — nur auf dem
      Dashboard (Stefan, 13.12.2026: in der Inbox nicht doppelt). */
  showNotices?: boolean;
  /** „· 1 neue Nachricht" in der Kopfzeile — nicht in der Inbox selbst. */
  showCount?: boolean;
}) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  // Langer Druck (550 ms) aufs Profilbild → kleines Konto-Menü.
  const [acctMenu, setAcctMenu] = useState(false);
  const pressT = useRef<number | null>(null);
  const pressed = useRef(false);
  const clearPress = () => {
    if (pressT.current) window.clearTimeout(pressT.current);
    pressT.current = null;
  };
  // Kopfzeile (Stefan, 20:26/20:34 Uhr): Avatar + Name in EINER Reihe —
  // Unternehmensname, darunter das aktive Projekt. Tipp öffnet den
  // Unternehmens-/Projekt-Wechsler (inkl. Auto-Switch-Schalter).
  const [company, setCompany] = useState<{ name: string; sites: string[] } | null>(null);
  const [activeSite, setActiveSiteState] = useState("");
  const [autoSwitch, setAutoSwitchState] = useState(true);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [pageAct, setPageAct] = useState<PageActionDef | null>(null);
  useEffect(() => {
    const on = () => setPageAct(getPageAction());
    on();
    window.addEventListener(PAGE_ACTION_EVENT, on);
    return () => window.removeEventListener(PAGE_ACTION_EVENT, on);
  }, []);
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
  // Projekt-Zeilen aus /api/projects/today — die Kopfzeile braucht
  // sie nur noch für Admin-Status und das EINE Projekt eines
  // Mitarbeiters (Titelblock). AVATAR-LOGIK NEU (Stefan,
  // 12.12.2026, 17:59 Uhr): KEINE Mitglieder-Kette mehr im Header —
  // oben stehen nur das eigene Profilbild und die Iris.
  const [groupRows, setGroupRows] = useState<{ name: string; members: GroupPerson[] }[]>([]);
  // Admin-Status für die Erstellen-Zugänge (Plus im Header +
  // Anlegen-Knopf im Wechsler, Stefan, 12.12.2026, 11:15 Uhr).
  const [isAdmin, setIsAdmin] = useState(false);
  const { t } = useT();
  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/projects/today", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json().catch(() => null);
      if (!data) return;
      setIsAdmin(Boolean(data.isAdmin));
      const rows: { name?: string; members?: GroupPerson[] }[] =
        Array.isArray(data.projects) && data.projects.length > 0
          ? data.projects
          : Array.isArray(data.team) && data.team.length > 0
            ? [{ name: "", members: data.team as GroupPerson[] }]
            : [];
      setGroupRows(rows.map((r) => ({ name: r.name || "", members: r.members || [] })));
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

  // Oben wegklicken (Stefan, 13.12.2026): Die Nachricht verschwindet nur
  // aus diesem Hinweis — sie gilt als gelesen und bleibt in der Inbox.
  async function dismiss(id: string) {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: n.readAt || now } : n)));
    setUnread((u) => Math.max(0, u - 1));
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "seen", id }),
    }).catch(() => undefined);
    window.dispatchEvent(new Event("schifta:inbox-changed"));
    void load();
  }

  const fresh = items.filter((n) => !n.readAt).slice(0, 2);

  // Das EINE Projekt eines Mitarbeiters (Stefan, 12.12.2026,
  // 11:43 Uhr): aus seiner Projekt-Zeile bzw. dem einzigen Objekt
  // der Firma abgeleitet — der Wechsler ist Admin-Sache.
  const memberProject =
    groupRows.length === 1 ? groupRows[0].name : company?.sites.length === 1 ? company.sites[0] : "";

  // Nachrichten am Desktop UNTER der Begrüßung (Stefan, 13.12.2026):
  // Die Startseite stellt einen Platz (#home-notices) bereit; ab 1024 px
  // landen die Hinweis-Karten dort, nie über „Guten Morgen“.
  const [wide, setWide] = useState(false);
  const [noticeSlot, setNoticeSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  useEffect(() => {
    if (!showNotices) {
      setNoticeSlot(null);
      return;
    }
    const find = () => {
      const el = document.getElementById("home-notices");
      setNoticeSlot((cur) => (cur === el ? cur : el));
    };
    find();
    const t = window.setInterval(find, 400);
    return () => window.clearInterval(t);
  }, [showNotices]);
  const noticesEl = (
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
                {n.body && <span className="mt-0.5 line-clamp-2 block text-[14px] leading-snug text-soft">{n.body}</span>}
              </button>
              <button
                type="button"
                onClick={() => void dismiss(n.id)}
                aria-label="Hinweis ausblenden, bleibt in der Inbox"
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
              className="self-start rounded-full bg-fill px-3.5 py-1.5 text-[14px] font-semibold text-soft transition hover:text-ink"
            >
              + {unread - fresh.length} weitere in der Inbox
            </button>
          )}
        </div>
  );

  // Desktop (Stefan, 13.12.2026, 18:40 Uhr): Das Plus sitzt exakt mittig
  // auf der ersten Überschriften-Zeile der Ansicht. Gemessen wird die
  // erste Überschrift im Inhalt; die Höhe geht als --plus-top an die
  // Kopfzeile (styles/desk.css). Neu gemessen bei Ansichts-Wechsel,
  // Größen-Änderung und wenn Inhalt nachlädt.
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof window === "undefined") return;
    const header = wrap.closest(".glass-header") as HTMLElement | null;
    const page = wrap.closest(".sb-page") as HTMLElement | null;
    if (!header || !page) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      if (window.innerWidth < 1024) return;
      const view = page.querySelector(".view-in") as HTMLElement | null;
      const h = view?.querySelector("h1, h2") as HTMLElement | null;
      if (!view || !h) return;
      const hr = h.getBoundingClientRect();
      const vr = view.getBoundingClientRect();
      const cs = getComputedStyle(h);
      const line = parseFloat(cs.lineHeight) || hr.height;
      const top = header.offsetHeight + (hr.top - vr.top) + parseFloat(cs.paddingTop || "0") + line / 2;
      wrap.style.setProperty("--plus-top", `${Math.round(top)}px`);
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    queue();
    const ro = new ResizeObserver(queue);
    ro.observe(page);
    const mo = new MutationObserver(queue);
    mo.observe(page, { childList: true, subtree: true });
    window.addEventListener("resize", queue);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", queue);
    };
  }, []);

  return (
    // Abstand zur Infoleiste (Stefan, 23:41 Uhr): Die Kopfzeile sass
    // zu nah an der Statusleiste — 20 px mehr Luft oben. Präzisierung
    // (Stefan, 12.12., 11:20 Uhr): Der Header wird insgesamt minimal
    // KLEINER/kompakter (etwas weniger Höhe), dafür DICKER/kräftiger
    // (extrabold Schrift, stärkere Striche) — Basis 24 px bzw.
    // Safe-Area + 16 px statt 28/+20.
    <div ref={wrapRef} className="top-wrap pt-[max(1rem,calc(env(safe-area-inset-top)+0.25rem))]">
      {/* Kopfzeile (Stefan, 20:26 + 20:34 + 20:35 Uhr): Rundes
          Profilfoto eingereiht, daneben der Name — Unternehmen bzw.
          Profilname. Tipp auf den Namen öffnet den Wechsler. Alles
          sitzt weit oben, der Inhalt beginnt direkt darunter. */}
      <div className="top-row relative flex items-center">
        {detailBack ? (
          <button
            type="button"
            onClick={() => getDetailBack()?.()}
            aria-label="Zurück"
            className="glass-btn grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink transition active:scale-95 lg:hidden"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (pressed.current) { pressed.current = false; return; }
              onOpenSidebar();
            }}
            onPointerDown={() => {
              if (!onSettings && !onLogout) return;
              pressed.current = false;
              clearPress();
              pressT.current = window.setTimeout(() => {
                pressed.current = true;
                setAcctMenu(true);
                try { navigator.vibrate?.(8); } catch {}
              }, 550);
            }}
            onPointerUp={clearPress}
            onPointerLeave={clearPress}
            onPointerCancel={clearPress}
            onContextMenu={(e) => { if (onSettings || onLogout) e.preventDefault(); }}
            aria-label={unread > 0 ? `Menü öffnen — ${unread} neue Nachrichten` : "Menü öffnen"}
            className="relative z-30 shrink-0 select-none rounded-full transition active:scale-95 lg:hidden [-webkit-touch-callout:none]"
          >
            {/* Profilbild (Stefan, 13.12.2026, 08:08 Uhr — ZURÜCK
                auf den Stand vor der Halo-Runde und vor der
                40-px-Änderung): wieder das schlichte Profilbild in
                36 px, KEIN Gradient-Halo, kein Kreis dahinter. */}
            <RoleHaloAvatar name={userName} email={userEmail} avatarUrl={userAvatarUrl} size={44} role={roleKind} animated={roleAnimated} />
            {/* Dezenter Menü-Hinweis (Stefan, 22:54 Uhr): ein kleines
                Linien-Zeichen unten rechts am Profilbild — unauffällig,
                aber verständlich: Hier tippen öffnet die Sidebar. */}
            <span
              aria-hidden
              className="glass-btn absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full text-ink"
            >
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
                <path d="M4 7h16M4 12h16M4 17h10" />
              </svg>
            </span>
            {unread > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[14px] font-bold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
        )}
        {acctMenu && (
          <>
            <button type="button" aria-label="Schließen" className="fixed inset-0 z-[60] cursor-default" onClick={() => setAcctMenu(false)} />
            <div
              role="menu"
              className="absolute left-4 z-[61] w-56 overflow-hidden rounded-[20px] bg-white p-1.5 text-[16px] font-semibold shadow-[0_18px_50px_-12px_rgba(0,0,0,.35)] dark:bg-[#2a2722]"
              style={{ top: "calc(100% + 4px)" }}
            >
              {onSettings && (
                <button type="button" role="menuitem" className="flex w-full items-center rounded-2xl px-3.5 py-3 text-left active:bg-fill" onClick={() => { setAcctMenu(false); onSettings(); }}>
                  Einstellungen
                </button>
              )}
              {onLogout && (
                <button type="button" role="menuitem" className="flex w-full items-center rounded-2xl px-3.5 py-3 text-left text-danger active:bg-fill" onClick={() => { setAcctMenu(false); onLogout(); }}>
                  Abmelden
                </button>
              )}
            </div>
          </>
        )}
        {/* NUR die Iris neben dem Profilbild (Stefan, 12.12.2026,
            17:59 Uhr — ersetzt die frühere Mitglieder-Kette):
            Oben steht IMMER NUR das eigene Profilbild + die Iris,
            KEINE fremden Profilbilder und keine Konnektor-Chips
            mehr im Header. Fremde Profilbilder erscheinen im
            Dashboard nur noch im Team-Container. Der Tipp auf die
            Iris öffnet weiter die Gruppen-/Team-Ansicht. */}
        {!detailBack && (
          <button
            type="button"
            onClick={onOpenGroup}
            aria-label="Projekt-Gruppe ansehen"
            className="relative z-10 -ml-3 flex shrink-0 items-center lg:hidden"
          >
            {/* VERSATZ (Stefan, 13.12.2026, 09:57 Uhr): Die Iris
                sass ihm noch minimal zu weit RECHTS — sie rückt
                einen Tick weiter nach LINKS (-ml-2 statt -ml-1),
                also etwas mehr HINTER das Profilbild (Überlappung
                einen Tick stärker). NUR dieser Versatz — Form
                (verformte Wolke), feine Punkte, Grösse und alles
                andere am Header bleiben exakt wie wiederhergestellt. */}
            {/* ORIGINAL-HEADER-IRIS WIEDERHERGESTELLT (Stefan,
                13.12.2026, 08:28 Uhr — dritte Korrektur an dieser
                Stelle, Ansage unmissverständlich): Die Iris ist KEINE
                runde Kugel aus dicken Punkten, die NEBEN dem
                Profilbild steht. Das Original (Stand 12.12.2026,
                vor der Logo-Fix-Runde b2e2a1e) ist die VERFORMTE
                Canvas-Iris (KiFigur/Iris.tsx, Zustand „ruhig"):
                organisch verformte Punkte-Wolke mit FEINEN Punkten
                (tiefenabhängige Grösse/Deckkraft statt gleichmässiger
                Fibonacci-Kugel), in ruhigem Grau (nie blau).
                POSITION WIE AM ANFANG: Die Iris liegt zum Teil
                HINTER dem Profilbild (-ml-5 Überlappung, Button
                z-10 unter dem Avatar-Button z-30) und schaut rechts
                dahinter hervor — NICHT daneben-gestellt.
                GRÖSSE: Die Wolke füllt nur ~83 % ihrer Canvas-Box,
                deshalb rendert die Figur in 44 px im 36-px-Slot
                (Überstand transparent) — sichtbar exakt so gross
                wie das 36-px-Profilbild.
                MITTIG-REGEL (Stefan, 12.12.2026, 14:23 Uhr):
                Profilbild und Iris stehen EXAKT auf einer
                Mittelachse — die Iris ist dafür ABSOLUT auf der
                Slot-Mitte verankert (translate -50 %/-50 %). */}
            {/* MUSE-STAND (Stefan, 13.12.2026, 07:55 Uhr): klein und
                minimal neben dem Profilbild, organisch verformt statt
                runder Kugel, feine Punkte (Iris mini). */}
            <span className="relative block h-11 w-11 shrink-0" style={{ zIndex: 30 }} aria-hidden>
              <span className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2">
                {/* Licht statt erkennbarer Iris (13.12.2026): hinter dem
                    Bild leuchtet es nur weich, ab Plus in Bewegung. */}
                {/* Aven-Iris halb hinter dem Profilbild (Stefan,
                    13.12.2026: „hat schon so gepasst, halb versteckt");
                    arbeitet die KI, übernimmt das Dock. */}
                <AiSignDock size={44} here={<Iris size={44} tone="grau" mini state="thinking" />}>
                  <Iris size={44} tone="grau" mini />
                </AiSignDock>
              </span>
            </span>
          </button>
        )}
        {/* Titelblock: Unternehmen + Projekt.
            FIRMENNAME-REGEL (Stefan, 13.12.2026, 08:30 Uhr): Oben
            steht der FIRMENNAME aus den echten Firmendaten (17 px
            fett), darunter das Projekt (15 px fett) — das Wort
            „Shifta" steht NUR in der Sidebar und NIE im App-Header.
            Deshalb gibt es hier KEINEN Marken-Fallback mehr: Ist
            (noch) kein Firmenname da, bleibt die Zeile leer
            (NBSP hält die Höhe), statt dass die Marke erscheint.
            Der UMSCHALTER ist nur für ADMINS (Stefan, 12.12.2026, 11:43 Uhr) —
            Mitarbeiter haben genau EIN Projekt: Bei ihnen steht nur
            ihr Projekt, ohne Wechsel-Interaktion und ohne Chevron.
            Projektname kräftiger + grösser (selbe Ansage): fett
            statt semibold, 14 statt 13 px. */}
        {/* Projekt-Filter für alle (Stefan, 13.12.2026): unter dem
            Firmennamen steht immer das Projekt oder „Alle Projekte";
            ein Tipp öffnet den Wechsler. Anlegen bleibt Admins. */}
        {/* Projektwechsler raus (Stefan, 14.12.2026, 14:12 Uhr): oben steht nur die
            Firma; ein gewähltes Projekt erscheint als Zeile und lässt sich antippen. */}
        <button
          type="button"
          onClick={() => activeSite && setSwitcherOpen(true)}
          data-site-trigger
          aria-label={activeSite ? "Projekt wählen" : company?.name || "Firma"}
          className="ml-2 flex min-w-0 flex-1 items-center gap-2 text-left transition active:opacity-70 lg:hidden"
        >
          <span className="min-w-0">
            <span className="block truncate pb-[2px] text-[19px] font-extrabold leading-[1.25] tracking-[-0.03em]">
              {company?.name || "\u00A0"}
            </span>
            {activeSite && (
              <span className="block truncate text-[14.5px] font-semibold leading-tight tracking-[-0.005em] text-soft">{activeSite}</span>
            )}
          </span>
          {activeSite && (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-soft lg:hidden">
              <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />
            </svg>
          )}
        </button>
        {/* Aktions-Plus (Stefan, 12.12.2026, 11:15 Uhr; seit
            14:14 Uhr für ALLE Rollen): Rechts oben im Header —
            öffnet das Plus-Menü (Schicht direkt starten, Notiz,
            Nachricht ans Team; für Admins zusätzlich Projekt,
            Aufgabe, Schicht planen, Einladung).
            Glas-Regel (Stefan, 12.12.2026, 13:08 Uhr): Das Plus ist
            Liquid Glass wie alle Header-Buttons — KEIN schwarzer
            Vollkreis, kein deckender Hintergrund, in beiden Modi.
            ZUSATZ (Stefan, 13.12.2026, 07:46 Uhr): KEIN Schatten
            mehr — das Plus tritt in den Hintergrund, dezent wie ins
            Glas eingelassen (glass-btn-flat); Funktion und Größe
            bleiben unverändert. */}
<span className="top-plus relative ml-2 shrink-0 lg:ml-auto">
        <button
          type="button"
          onClick={() => (pageAct ? pageAct.run() : window.dispatchEvent(new Event(CREATE_MENU_EVENT)))}
          aria-label={pageAct ? pageAct.label : "Aktionen öffnen"}
          title={pageAct ? pageAct.label : "Aktionen"}
          className="glass-btn glass-btn-flat grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink transition active:scale-95"
        >
          {/* Feiner (Stefan, 13.12.2026): kleiner und dünner, wirkt ruhiger. */}
          {pageAct?.icon === "upload" ? (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 16V4.5M6.5 10 12 4.5l5.5 5.5M5 19.5h14" />
            </svg>
          ) : (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden>
              <path d="M12 4.5v15M4.5 12h15" />
            </svg>
          )}
        </button>
        {/* Handy (13.12.2026): das Plus öffnet das NATIVE Menü des Geräts
            (iOS- bzw. Android-Auswahl über ein unsichtbares <select>);
            erst nach der Wahl geht das passende Popup auf. */}
        {!pageAct && (
        <select
          className="plus-native"
          aria-label="Aktionen"
          value=""
          onChange={(e) => {
            const v = e.target.value;
            e.target.value = "";
            if (v) window.dispatchEvent(new CustomEvent(CREATE_MENU_EVENT, { detail: v }));
          }}
        >
          <option value="" disabled>{t("plus.title")}</option>
          <option value="shift">{t("plus.shift")}</option>
          <option value="ki">{t("plus.ki")}</option>
          <option value="note">{t("plus.note")}</option>
          <option value="message">{t("plus.message")}</option>
          {isAdmin && (
            <optgroup label={t("plus.create")}>
              <option value="create:project">{t("plus.project")}</option>
              <option value="create:task">{t("plus.task")}</option>
              <option value="create:shift">{t("plus.plan")}</option>
              <option value="create:invite">{t("plus.invite")}</option>
            </optgroup>
          )}
        </select>
        )}
        </span>
      </div>

      {/* Projekt-Filter als natives Popup (13.12.2026, Stefan: „dort oben
          wie davor mit Muse nativ per Pop-up sein Projekt filtern"):
          klappt direkt unter dem Kopf auf, kein Sheet, keine Linien. */}
      {switcherOpen && (
        <SitePopover
          companyName={company?.name || ""}
          sites={company?.sites || []}
          activeSite={activeSite}
          isAdmin={isAdmin}
          autoSwitch={autoSwitch}
          onChoose={chooseSite}
          onToggleAuto={toggleAutoSwitch}
          onCreate={() => {
            setSwitcherOpen(false);
            window.setTimeout(() => window.dispatchEvent(new Event(CREATE_PROJECT_EVENT)), 90);
          }}
          onClose={() => setSwitcherOpen(false)}
        />
      )}

      {/* Handy: oben keine Nachrichten-Karten mehr (13.12.2026, Stefan:
          „nicht neue Nachrichten da schreiben") — die Zahl am Profilbild
          reicht, die Inbox liegt im Menü. Desktop: unter der Begrüßung. */}
      {showNotices && fresh.length > 0 && wide && noticeSlot ? createPortal(noticesEl, noticeSlot) : null}
    </div>
  );
}


function SitePopover({
  companyName,
  sites,
  activeSite,
  isAdmin,
  autoSwitch,
  onChoose,
  onToggleAuto,
  onCreate,
  onClose,
}: {
  companyName: string;
  sites: string[];
  activeSite: string;
  isAdmin: boolean;
  autoSwitch: boolean;
  onChoose: (name: string) => void;
  onToggleAuto: () => void;
  onCreate: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Mehr Logik (Stefan, 14.12.2026, 00:02 Uhr): je Projekt der
  // Live-Stand (wer vor Ort ist, was offen ist), Bild oder Icon, Team-
  // Gesichter; ab sechs Projekten eine Suche.
  const [info, setInfo] = useState<Record<string, ObjectRow>>({});
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!isAdmin) return;
    let on = true;
    void fetch("/api/objects", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!on || !Array.isArray(d?.objects)) return;
        setInfo(Object.fromEntries((d.objects as ObjectRow[]).map((o) => [o.name, o])));
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [isAdmin]);
  const all = Object.values(info);
  const liveAll = all.reduce((n, o) => n + (o.live?.length || 0), 0);
  const openAll = all.reduce((n, o) => n + (o.openTasks || 0), 0);
  const subOf = (live: number, open: number) =>
    [live ? `${live} vor Ort` : "", open ? `${open} offen` : ""].filter(Boolean).join(" · ") || "Ruhig";
  const shown = q.trim() ? sites.filter((n) => n.toLowerCase().includes(q.trim().toLowerCase())) : sites;
  // Natives iOS-Menü (Stefan, 14.12.2026, 00:33 Uhr): schwebt direkt
  // unter dem Projektnamen, Liquid Glass, Haken links, Bild/Symbol
  // rechts, Abschnitte mit breiter Trennfuge wie in iOS 26.
  const [at, setAt] = useState<{ left: number; top: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const t = document.querySelector<HTMLElement>("[data-site-trigger]");
    const r = t?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    // Handy: ganze Breite (8 px Rand), Desktop: 380 px breit unter dem Namen.
    if (window.innerWidth < 640) {
      setAt({ left: 8, top: r.bottom + 8, width: window.innerWidth - 16 });
      return;
    }
    const w = Math.min(380, window.innerWidth - 24);
    setAt({ left: Math.max(12, Math.min(r.left - 6, window.innerWidth - w - 12)), top: r.bottom + 8, width: w });
  }, []);
  const tick = (on: boolean) => (
    <span className={`im-tick ${on ? "is-on" : ""}`} aria-hidden>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
  const row = (name: string, label: string, icon: ReactNode, o?: ObjectRow, sub?: string) => (
    <button
      key={name || "__all"}
      type="button"
      role="menuitemradio"
      aria-checked={activeSite === name}
      onClick={() => onChoose(name)}
      className="im-row"
    >
      {tick(activeSite === name)}
      <span className="min-w-0 flex-1">
        <span className="im-title">{label}</span>
        {sub && <span className="im-sub">{sub}</span>}
      </span>
      {o?.crew && o.crew.length > 0 && (
        <span className="sp2-crew" aria-hidden>
          {o.crew.slice(0, 2).map((c) => (
            <span key={c.email} className="sp2-av">
              <Avatar name={c.name} email={c.email} avatarUrl={c.avatarUrl} size={20} noMenu />
            </span>
          ))}
        </span>
      )}
      <span className="im-ic" aria-hidden>
        {o?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={o.imageUrl} alt="" />
        ) : (
          icon
        )}
        {(o?.live?.length || 0) > 0 && <i className="sp2-live" />}
      </span>
    </button>
  );
  return createPortal(
    <>
      <div className="sp-scrim im-scrim" onClick={onClose} aria-hidden />
      <div
        className="im-menu"
        role="menu"
        aria-label="Projekt wählen"
        style={at ? { left: at.left, top: at.top, width: at.width } : undefined}
      >
        {companyName && (
          <p className="im-head">
            {companyName} · {sites.length === 1 ? "1 Projekt" : `${sites.length} Projekte`}
          </p>
        )}
        {sites.length > 5 && (
          <label className="im-search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" />
            </svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Projekt suchen" aria-label="Projekt suchen" autoFocus />
          </label>
        )}
        <div className="im-sec">
          {!q.trim() &&
            row(
              "",
              "Alle Projekte",
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></svg>,
              undefined,
              isAdmin && all.length ? subOf(liveAll, openAll) : undefined,
            )}
          {shown.map((name) => row(name, name, <ObjectIcon name={name} size={20} bare />, info[name], info[name] ? subOf(info[name].live?.length || 0, info[name].openTasks || 0) : undefined))}
          {sites.length === 0 && !isAdmin && (
            <p className="im-note">Noch keine Projekte. Sie erscheinen, sobald dein Admin Objekte anlegt.</p>
          )}
          {q.trim() && shown.length === 0 && <p className="im-note">Nichts gefunden.</p>}
        </div>
        <div className="im-sec">
          <button type="button" role="menuitemcheckbox" aria-checked={autoSwitch} onClick={onToggleAuto} className="im-row">
            {tick(autoSwitch)}
            <span className="min-w-0 flex-1">
              <span className="im-title">Automatisch wechseln</span>
              <span className="im-sub">Sobald dein Einsatz beginnt</span>
            </span>
            <span className="im-ic" aria-hidden>
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3" /><path d="M18 3v4h-4M6 21v-4h4" /></svg>
            </span>
          </button>
          {isAdmin && (
            <button type="button" role="menuitem" onClick={onCreate} className="im-row">
              {tick(false)}
              <span className="im-title min-w-0 flex-1">Neues Projekt</span>
              <span className="im-ic" aria-hidden>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
              </span>
            </button>
          )}
        </div>
      </div>
    </>,
    document.body,
  );
}
