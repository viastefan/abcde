"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEscape } from "@/lib/escape";

/**
 * Sheet der App (neu gebaut 13.12.2026, nach dem Festag-Muster):
 *
 * HANDY: eine schwebende Karte mit 8 px Abstand links, rechts und
 * unten, alle Ecken rund. Oben der Griff, rechts das runde X.
 *  - Am Griff nach UNTEN ziehen schließt (Weg oder Schwung).
 *  - Nach OBEN ziehen zieht die Karte live mit dem Finger auf; los-
 *    gelassen nach genug Weg oder mit Schwung füllt sie den ganzen
 *    Bildschirm, Abstand und Rundung laufen dabei auf null. Dann steht
 *    oben ein normaler Kopf (Titel mittig, X rechts) statt des Griffs.
 *  - Im Vollbild am Kopf nach unten ziehen macht wieder die Karte
 *    daraus, ein weiter Zug schließt.
 *  - Ein Tipp auf den Griff öffnet das Vollbild.
 * Bewegung auf Apples Kurve cubic-bezier(.32,.72,0,1).
 *
 * DESKTOP: mittige Karte, kein Griff.
 *
 * Das Sheet hängt per Portal am Body (sonst macht ein transform in
 * einer Ansicht es zum Bezugspunkt und das Pop-up sitzt versetzt).
 */

const EASE = "cubic-bezier(.32,.72,0,1)";
const DUR = 440;
const INSET = 8;
const RADIUS = 40; // runder wie bei Apple (Stefan, 13.12.2026)
/* Unten konzentrisch zu den runden Ecken des iPhones (≈ 55 pt Geräte-
   Radius minus 8 pt Abstand): die Ecken des Sheets laufen parallel zum
   Bildschirmrand, nichts wird angeschnitten. */
const RADIUS_BOTTOM = 47;
/* Kopf der Karte (14.12.2026): Griff oben mittig, das runde X sitzt mit
   gleichem Rand oben und rechts (16 px) in der runden Ecke — nie mehr
   an den oberen Rand geschoben. */
const EDGE = 20;
const BTN = 44;
/* Stefan, 13.12.2026: Kopf-Tasten größer und mit mehr Luft zum oberen
   Rand (20 px), Inhalt beginnt knapp darunter. */
const HEAD = EDGE + BTN + 8; // 72

/** So viele Fenster sind gerade offen (die Sperre fürs Scrollen fällt erst mit dem letzten). */
let sheets = 0;

/** Liegt dieses Fenster in einem anderen? Dann führt von selbst ein Pfeil eine Ebene zurück (30.12.2026). */
const InSheet = createContext(false);

function useIsMobile() {
  const [m, setM] = useState<boolean | null>(null);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 639px)");
    const on = () => setM(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return m;
}

export default function Sheet({
  open,
  onClose,
  label,
  title,
  children,
  size,
  tone,
  onBack: onBackProp,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  /** Titel im Vollbild-Kopf; ohne Angabe das Label. */
  title?: string;
  children: ReactNode;
  /** „lg" = grosses Sheet am Desktop. „xl" = breites Fenster mit Liste links und Inhalt rechts (oder drei Karten nebeneinander). */
  size?: "lg" | "xl";
  /** „paper" = deckender App-Grund (Einstellungen). */
  tone?: "glass" | "paper";
  /** Eine Ebene zurück im Sheet: runder Pfeil-Knopf oben links (nie Text). */
  onBack?: () => void;
}) {
  const nested = useContext(InSheet);
  const onBack = onBackProp ?? (nested ? onClose : undefined);
  const mobile = useIsMobile();
  const card = useRef<HTMLDivElement | null>(null);
  const [full, setFull] = useState(false);
  // p = 0 Karte … 1 Vollbild; h = feste Höhe in px oder null (Inhaltshöhe).
  const [p, setP] = useState(0);
  const [h, setH] = useState<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [shown, setShown] = useState(false);
  const cardH = useRef(0);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ y0: number; h0: number; dy: number; t: number; vel: number; moved: boolean } | null>(null);
  const settle = useRef<number | null>(null);

  // Tastatur (15.12.2026): Öffnet sich unten die Tastatur, hebt sich die
  // Karte darüber, statt dahinter zu verschwinden (iPhone-Safari lässt
  // fixierte Elemente sonst hinter der Tastatur).
  const [kb, setKb] = useState(0);
  const [vvH, setVvH] = useState(0);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!open || !vv) return;
    const on = () => {
      const lift = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      setKb(lift > 100 ? lift : 0);
      setVvH(Math.round(vv.height));
    };
    on();
    vv.addEventListener("resize", on);
    vv.addEventListener("scroll", on);
    return () => {
      vv.removeEventListener("resize", on);
      vv.removeEventListener("scroll", on);
      setKb(0);
    };
  }, [open]);

  const deskBody = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const root = deskBody.current;
    if (!root) return;
    // Fenster mit zwei Spalten setzen ihre Überschriften selbst.
    if (root.querySelector(".st-zwei")) { root.style.paddingTop = ""; return; }
    root.querySelectorAll(".sheet-title-up").forEach((n) => n.classList.remove("sheet-title-up"));
    const top = root.getBoundingClientRect().top;
    let found: HTMLElement | null = null;
    let seen = 0;
    const all = root.querySelectorAll<HTMLElement>("h1,h2,h3,p,div,span");
    for (const el of Array.from(all)) {
      if (seen > 40) break;
      seen++;
      const own = Array.from(el.childNodes).some((c) => c.nodeType === 3 && (c.textContent || "").trim());
      const head = /^H[1-3]$/.test(el.tagName);
      if (!own && !head) continue;
      const cs = getComputedStyle(el);
      const big = parseFloat(cs.fontSize) >= 22 && parseInt(cs.fontWeight, 10) >= 700;
      if ((head || big) && el.getBoundingClientRect().top - top < 56) found = el;
      break;
    }
    if (found) found.classList.add("sheet-title-up");
    root.style.paddingTop = found ? "" : "64px";
  });

  const vh = () => (typeof window === "undefined" ? 800 : window.innerHeight);
  // Flacker-Fix (14.12.2026): onClose kommt oft als neue Funktion pro Render (z. B. jede Sekunde aus der Uhr). Der
  // Öffnen-Effekt darf nicht daran hängen, sonst fährt das Sheet bei jedem Render raus und wieder rein. useEscape hält sie frisch.
  // Escape schließt nur das oberste Fenster, darunter bleibt alles stehen.
  useEscape(open, onClose);

  // Schließen gleitet zu Ende (13.12.2026): das Sheet bleibt gemountet,
  // bis seine Bewegung angekommen ist, und zeigt dabei den letzten
  // Inhalt weiter (sonst schrumpft es leer, während es hinausfährt).
  const [render, setRender] = useState(open);
  const lastChildren = useRef<ReactNode>(children);
  if (open) lastChildren.current = children;
  useEffect(() => {
    if (open) {
      setRender(true);
      return;
    }
    setShown(false);
    setDragY(0);
    const t = window.setTimeout(() => setRender(false), DUR);
    return () => window.clearTimeout(t);
  }, [open]);
  const body = open ? children : lastChildren.current;

  useEffect(() => {
    if (!open) return;
    setFull(false);
    setP(0);
    setH(null);
    setDragY(0);
    setDragging(false);
    setShown(false);
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    sheets += 1;
    document.documentElement.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(r);
      // Liegt darunter noch ein Fenster, bleibt die Seite dahinter fest.
      sheets -= 1;
      if (sheets === 0) document.documentElement.style.overflow = "";
      if (settle.current) window.clearTimeout(settle.current);
    };
  }, [open]);

  // Vollbild folgt der Fensterhöhe (Drehen, Tastatur).
  useLayoutEffect(() => {
    if (!full) return;
    const on = () => setH(vh());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [full]);

  const toFull = useCallback(() => {
    const el = card.current;
    if (!el) return;
    if (settle.current) window.clearTimeout(settle.current);
    if (!full && el.offsetHeight < vh() - 40) cardH.current = el.offsetHeight;
    const go = () => {
      setH(vh());
      setP(1);
      setFull(true);
    };
    if (h === null) {
      setH(el.offsetHeight);
      requestAnimationFrame(() => requestAnimationFrame(go));
    } else go();
  }, [full, h]);

  const toCard = useCallback(() => {
    // Ziel = die echte Inhaltshöhe der Karte (Kopf 52 px + Inhalt, bis
    // zur Höchsthöhe). So landet die Fahrt genau dort, wo die Karte nach
    // dem Umschalten auf „auto“ ohnehin steht — kein Nachzucken mehr.
    const maxH = (vh() * (size === "lg" ? 0.94 : 0.88)) - INSET;
    const natural = bodyRef.current ? HEAD + bodyRef.current.scrollHeight : 0;
    const target = natural > 0 ? Math.min(maxH, natural) : cardH.current || Math.round(vh() * 0.6);
    setH(Math.round(target));
    setP(0);
    setFull(false);
    if (settle.current) window.clearTimeout(settle.current);
    // Nach der Bewegung zurück auf Inhaltshöhe.
    settle.current = window.setTimeout(() => setH(null), DUR + 40);
  }, [size]);

  // Info-Leiste (Stefan, 13.12.2026, 22:32 Uhr): Kommt ein Sheet, bleibt
  // die Statusleiste in der Seitenfarbe und wird genauso abgedunkelt wie
  // die Seite darunter — kein Sprung auf Weiß oder Schwarz.
  useEffect(() => {
    const root = document.documentElement;
    if (shown) root.dataset.sheetDim = String(p > 0.9 ? 0 : 0.42);
    else delete root.dataset.sheetDim;
    window.dispatchEvent(new Event("schifta:sheet"));
    return () => {
      delete root.dataset.sheetDim;
      window.dispatchEvent(new Event("schifta:sheet"));
    };
  }, [shown, p]);

  // Titel beim Scrollen (Stefan, 13.12.2026): Sobald der Inhalt
  // gescrollt ist, steht der Titel klein mittig im Kopf — keine
  // eigene schwebende Pille im Inhalt.
  const [bodyScrolled, setBodyScrolled] = useState(false);
  useEffect(() => {
    if (!open) setBodyScrolled(false);
  }, [open]);
  const onBodyScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const v = e.currentTarget.scrollTop > 40;
    setBodyScrolled((o) => (o === v ? o : v));
  };

  if (!render || typeof document === "undefined" || mobile === null) return null;

  function onGripDown(e: React.PointerEvent) {
    if (!mobile) return;
    if ((e.target as HTMLElement).closest("button:not([data-grip]),a,input,textarea,select")) return;
    const el = card.current;
    if (!el) return;
    if (settle.current) window.clearTimeout(settle.current);
    const h0 = el.offsetHeight;
    if (!full) cardH.current = h0;
    drag.current = { y0: e.clientY, h0, dy: 0, t: performance.now(), vel: 0, moved: false };
    setDragging(true);
    const max = vh();
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dy = ev.clientY - d.y0;
      const now = performance.now();
      d.vel = 0.7 * d.vel + 0.3 * ((dy - d.dy) / Math.max(1, now - d.t));
      d.dy = dy;
      d.t = now;
      if (Math.abs(dy) > 4) d.moved = true;
      if (!full) {
        if (dy >= 0) {
          setH(null);
          setP(0);
          setDragY(dy);
        } else {
          // Nach oben: die Karte wächst mit dem Finger, über dem Rand gedämpft.
          const want = d.h0 - dy;
          const nh = want <= max ? want : max + (want - max) * 0.15;
          setDragY(0);
          setH(Math.round(nh));
          setP(Math.min(1, Math.max(0, (nh - d.h0) / Math.max(1, max - d.h0))));
        }
      } else {
        const base = cardH.current || max * 0.6;
        const nh = Math.max(base * 0.6, max - Math.max(0, dy));
        setH(Math.round(nh));
        setP(Math.min(1, Math.max(0, (nh - base) / Math.max(1, max - base))));
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const d = drag.current;
      drag.current = null;
      setDragging(false);
      if (!d) return;
      if (!d.moved) {
        if (!full) toFull();
        return;
      }
      if (!full) {
        if (d.dy > 0) {
          setDragY(0);
          if (d.dy > 90 || (d.dy > 28 && d.vel > 0.55)) onClose();
          return;
        }
        if (-d.dy > 70 || d.vel < -0.5) toFull();
        else toCard();
      } else {
        if (d.dy > max * 0.55 || (d.dy > 140 && d.vel > 1.1)) onClose();
        else if (d.dy > 90 || d.vel > 0.5) toCard();
        else toFull();
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  const surface = tone === "paper" ? "sheet-surface-paper" : "sheet-surface";
  const heading = title || label;

  const closeBtn = (
    <button
      type="button"
      onClick={onClose}
      aria-label="Schließen"
      className="sheet-x grid h-11 w-11 place-items-center rounded-full text-ink transition active:scale-90"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );

  const backBtn = onBack ? (
    <button
      type="button"
      onClick={onBack}
      aria-label="Eine Ebene zurück"
      className="sheet-x grid h-11 w-11 place-items-center rounded-full text-ink transition active:scale-90"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </button>
  ) : null;

  // ── Desktop: mittige Karte ──
  // Kopfzeile (15.12.2026, Stefan): Pfeil links, X rechts, beide hoch in den
  // Ecken; die Überschrift des Inhalts rutscht auf dieselbe Linie und ist
  // größer. Sie wird im Inhalt gesucht (jedes Sheet schreibt seine eigene).
  if (!mobile) {
    return createPortal(
      <div className="fixed inset-0 z-[80] flex items-center justify-center p-6" role="dialog" aria-modal="true" aria-label={label} style={{ pointerEvents: open ? undefined : "none" }}>
        <button
          type="button"
          aria-label="Schließen"
          onClick={onClose}
          className="absolute inset-0 bg-[#050607]/40"
          style={{ opacity: shown ? 1 : 0, transition: "opacity 300ms ease" }}
        />
        <div
          className={`relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-[20px] shadow-pop ${surface} ${size === "xl" ? "max-w-[960px]" : size === "lg" ? "max-w-[680px]" : "max-w-[520px]"}`}
          style={{
            transform: shown ? "none" : "translateY(16px) scale(.98)",
            opacity: shown ? 1 : 0,
            transition: `transform ${DUR}ms ${EASE}, opacity 260ms ease`,
          }}
        >
          {backBtn && <div className="absolute left-4 top-4 z-10">{backBtn}</div>}
          <div className="absolute right-4 top-4 z-10">{closeBtn}</div>
          <div ref={deskBody} data-back={backBtn ? "1" : undefined} className="sheet-dbody min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-4"><InSheet.Provider value={true}>{body}</InSheet.Provider></div>
        </div>
      </div>,
      document.body,
    );
  }

  // ── Handy: schwebende Karte ⇄ Vollbild ──
  const inset = INSET * (1 - p);
  const radius = RADIUS * (1 - p);
  const anim = dragging
    ? "none"
    : `height ${DUR}ms ${EASE}, left ${DUR}ms ${EASE}, right ${DUR}ms ${EASE}, bottom ${DUR}ms ${EASE}, border-radius ${DUR}ms ${EASE}, transform ${DUR}ms ${EASE}`;
  const enterY = shown ? dragY : vh();
  const safeTop = p > 0.01 ? `calc(env(safe-area-inset-top) * ${p.toFixed(3)})` : "0px";

  return createPortal(
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={label} style={{ pointerEvents: open ? undefined : "none" }}>
      <button
        type="button"
        aria-label="Schließen"
        onClick={onClose}
        className="absolute inset-0 bg-[#050607]"
        style={{
          opacity: shown ? Math.max(0, 0.42 + 0.2 * p - dragY / 900) : 0,
          transition: dragging ? "none" : `opacity ${DUR}ms ${EASE}`,
        }}
      />
      <div
        ref={card}
        className={`absolute flex flex-col overflow-hidden shadow-pop ${surface}`}
        style={{
          left: inset,
          right: inset,
          bottom: inset + kb,
          height: h ?? undefined,
          maxHeight: h === null ? (kb > 0 && vvH > 0 ? `${vvH - INSET * 2}px` : `calc(${size === "lg" ? 94 : 88}dvh - ${INSET}px)`) : undefined,
          borderRadius: `${radius}px ${radius}px ${RADIUS_BOTTOM * (1 - p)}px ${RADIUS_BOTTOM * (1 - p)}px`,
          transform: `translateY(${enterY}px)`,
          transition: anim,
        }}
      >
        {/* Kopf: Griff (Karte) und normaler Kopf (Vollbild) blenden ineinander. */}
        <div className="relative shrink-0 select-none" onPointerDown={onGripDown} style={{ paddingTop: safeTop, touchAction: "none" }}>
          {/* Etwas mehr Luft zwischen Griff und Kopfzeile (Stefan, 13.12.2026):
              Griff oben, Titel und Kreuz 8 px tiefer als zuvor. */}
          <div className="relative" style={{ height: HEAD }}>
            <button
              type="button"
              data-grip
              aria-label="Auf ganze Höhe ziehen"
              className="absolute left-1/2 top-0 flex h-7 w-24 -translate-x-1/2 items-start justify-center pt-2"
              style={{ opacity: 1 - p }}
              tabIndex={p > 0.5 ? -1 : 0}
            >
              <span className="sheet-grip-bar" aria-hidden />
            </button>
            <span
              className="absolute inset-x-16 truncate text-center text-[16px] font-bold leading-[44px] tracking-tight"
              style={{ top: EDGE, opacity: Math.max(p, bodyScrolled ? 1 : 0), transition: "opacity 220ms ease" }}
              aria-hidden={p < 0.5 && !bodyScrolled}
            >
              {heading}
            </span>
            {backBtn && <div className="absolute z-10" style={{ top: EDGE, left: EDGE }}>{backBtn}</div>}
            <div className="absolute z-10" style={{ top: EDGE, right: EDGE }}>{closeBtn}</div>
          </div>
        </div>
        <div
          ref={bodyRef}
          onScroll={onBodyScroll}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6"
          style={{ paddingBottom: "max(24px, calc(env(safe-area-inset-bottom) + 8px))" }}
        >
          <InSheet.Provider value={true}>{body}</InSheet.Provider>
        </div>
      </div>
    </div>,
    document.body,
  );
}
