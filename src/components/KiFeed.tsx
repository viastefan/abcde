"use client";

import { useHomeCard } from "@/lib/homeCards";
import BrandLogo, { BRAND_NAME } from "./BrandLogo";

import { useCallback, useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";

type Item = {
  id: string;
  kind: "aktion" | "bericht";
  clientKey: string;
  client: string;
  actorName: string;
  tool?: string;
  title: string;
  text?: string;
  items?: { text: string; done: boolean }[];
  status: "laeuft" | "abgeschlossen" | "hinweis" | "fehler";
  createdAt: string;
  updatedAt: string;
};
type Conn = { id: string; label: string; client: string | null; lastUsedAt: string | null };

const MARK: Record<string, { t: string; c: string }> = {
  claude: { t: "C", c: "#1a1916" },
  codex: { t: "Cx", c: "#17181c" },
  muse: { t: "M", c: "#6b6560" },
  chatgpt: { t: "G", c: "#c2581f" },
  cursor: { t: "Cu", c: "#938d87" },
  gemini: { t: "Ge", c: "#9c9286" },
  ki: { t: "KI", c: "#1a1916" },
};

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 45) return "gerade eben";
  const m = Math.round(s / 60);
  if (m < 60) return `vor ${m} Min.`;
  const h = Math.round(m / 60);
  if (h < 24) return `vor ${h} Std.`;
  return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

function Mark({ k, size = 30 }: { k: string; size?: number }) {
  const m = MARK[k] || MARK.ki;
  return (
    <span
      className={`kif-mark kif-mark-${k} grid shrink-0 place-items-center rounded-full font-extrabold text-white`}
      style={{ width: size, height: size, fontSize: size * 0.4, background: m.c }}
      aria-hidden
    >
      {m.t}
    </span>
  );
}

function StatusChip({ s }: { s: Item["status"] }) {
  if (s === "laeuft")
    return (
      <span className="kif-chip is-live">
        <span className="kif-live-dot" aria-hidden />
        läuft
      </span>
    );
  if (s === "fehler") return <span className="kif-chip is-err">Fehler</span>;
  if (s === "hinweis") return <span className="kif-chip">Hinweis</span>;
  return (
    <span className="kif-chip is-done">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      erledigt
    </span>
  );
}

function Progress({ items }: { items: { done: boolean }[] }) {
  const done = items.filter((i) => i.done).length;
  return (
    <span className="mt-2.5 flex items-center gap-2.5">
      <span className="kif-bar" aria-hidden>
        <span style={{ width: `${Math.round((done / items.length) * 100)}%` }} />
      </span>
      <span className="shrink-0 text-[14px] font-semibold tabular-nums text-soft">
        {done} von {items.length}
      </span>
    </span>
  );
}

/**
 * KI-Meldungen im Dashboard (13.12.2026): Was Claude, Codex, Muse & Co.
 * über den Konnektor umsetzen, steht hier als Nachricht — Berichte mit
 * Schritten und Stand, Aktionen automatisch. Live: alle 6 s, solange
 * die Seite sichtbar ist; Neues setzt sich aus leichter Unschärfe.
 */
export default function KiFeed({ className = "" }: { className?: string }) {
  const [cardOn, setCardOn] = useHomeCard("kis");
  const [items, setItems] = useState<Item[] | null>(null);
  const [conns, setConns] = useState<Conn[]>([]);
  const [open, setOpen] = useState<Item | null>(null);
  const [all, setAll] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const sinceRef = useRef<string>("");
  const deniedRef = useRef(false);

  const load = useCallback(async () => {
    if (deniedRef.current) return;
    const q = sinceRef.current ? `?since=${encodeURIComponent(sinceRef.current)}` : "";
    const res = await fetch(`/api/connectors/activity${q}`, { cache: "no-store" }).catch(() => null);
    if (!res) return;
    if (res.status === 403 || res.status === 401) {
      deniedRef.current = true;
      setItems([]);
      return;
    }
    if (!res.ok) return;
    const d = await res.json();
    setConns(d.connections || []);
    setNow(Date.parse(d.now) || Date.now());
    const incoming = (d.items || []) as Item[];
    setItems((prev) => {
      if (!prev || !sinceRef.current) return incoming;
      if (!incoming.length) return prev;
      const ids = new Set(incoming.map((i) => i.id));
      setFresh(ids);
      window.setTimeout(() => setFresh(new Set()), 2400);
      return [...incoming, ...prev.filter((p) => !ids.has(p.id))].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 60);
    });
    setOpen((o) => (o ? incoming.find((i) => i.id === o.id) || o : o));
    sinceRef.current = d.now || new Date().toISOString();
  }, []);

  useEffect(() => {
    void load();
    const tick = () => document.visibilityState === "visible" && void load();
    const t = window.setInterval(tick, 6000);
    const clock = window.setInterval(() => setNow(Date.now()), 30_000);
    window.addEventListener("schifta:live-tick", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(t);
      window.clearInterval(clock);
      window.removeEventListener("schifta:live-tick", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  if (items === null || deniedRef.current) return null;

  const openConnectors = () => {
    try {
      sessionStorage.setItem("schifta:settings-panel", "konnektoren");
    } catch {}
    window.dispatchEvent(new Event("schifta:open-settings"));
    // Ist die Einstellung schon offen, springt sie trotzdem aufs Panel.
    window.dispatchEvent(new CustomEvent("schifta:settings-panel", { detail: "konnektoren" }));
  };
  // „Verbunden" erst, wenn eine KI den Zugang wirklich benutzt hat
  // (Stefan, 14.12.2026): ein nur angelegter Token ist noch keine Verbindung.
  const usedConns = conns.filter((c) => c.lastUsedAt);
  const running = items.filter((i) => i.status === "laeuft").length;
  const shown = items.slice(0, 4);
  const names = [...new Set(conns.map((c) => c.client).filter(Boolean))] as string[];

  const row = (i: Item, idx: number) => (
    <li key={i.id} style={{ animationDelay: `${idx * 40}ms` }} className={`kif-in ${fresh.has(i.id) ? "kif-fresh" : ""}`}>
      <button type="button" onClick={() => setOpen(i)} className={`kif-msg ${i.status === "laeuft" ? "is-live" : ""} w-full text-left`}>
        <span className="flex items-center gap-2.5">
          <Mark k={i.clientKey} />
          <span className="min-w-0 flex-1 truncate text-[15px] font-bold">
            {i.client}
            <span className="font-medium text-soft">, {ago(i.updatedAt, now)}</span>
          </span>
          <StatusChip s={i.status} />
        </span>
        <span className="mt-2 block text-[16.5px] font-semibold leading-snug">{i.title}</span>
        {i.text && <span className="mt-1 line-clamp-2 block text-[15px] font-medium leading-snug text-soft">{i.text}</span>}
        {i.items && i.items.length > 0 && <Progress items={i.items} />}
      </button>
    </li>
  );

  if (!cardOn) return null;
  return (
    <section className={className} aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[22px] font-extrabold tracking-[-0.02em]">Deine KIs</h2>
        <button type="button" onClick={() => setCardOn(false)} aria-label="Deine KIs ausblenden" title="Ausblenden (in den Einstellungen wieder an)" className="home-x order-last">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
        {running > 0 ? (
          <span className="kif-chip is-live">
            <span className="kif-live-dot" aria-hidden />
            {running} {running === 1 ? "arbeitet" : "arbeiten"}
          </span>
        ) : (
          names.length > 0 && <span className="truncate text-[14px] font-semibold text-soft">{names.slice(0, 2).join(", ")}</span>
        )}
      </div>

      {conns.length === 0 && items.length === 0 ? (
        <div className="kif-empty mt-3">
          {/* Noch nicht verbunden: die Konnektoren als ruhige, graue
              Logos — Anregung, was geht (Stefan, 13.12.2026). */}
          <span className="kif-logos">
            {(["claude", "openai", "meta", "cursor", "mcp"] as const).map((id) => (
              <button key={id} type="button" onClick={openConnectors} className="kif-logo" aria-label={`${BRAND_NAME[id]} verbinden`}>
                <BrandLogo id={id} size={22} />
              </button>
            ))}
          </span>
          <p className="mt-4 text-[18px] font-bold leading-snug tracking-[-0.01em]">
            Verbinde Claude, ChatGPT oder Muse. <span className="text-soft">Was sie umsetzen, steht hier live.</span>
          </p>
          <button type="button" onClick={openConnectors} className="mt-4 inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-semibold text-paper transition active:scale-[0.97]">
            KI verbinden
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="kif-empty mt-3">
          <span className="kif-logos">
            {(["claude", "openai", "meta", "cursor", "mcp"] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={openConnectors}
                aria-label={`${BRAND_NAME[id]} verbinden`}
                className={`kif-logo ${usedConns.some((c) => (c.client || "").toLowerCase().includes(id === "openai" ? "chatgpt" : id === "meta" ? "muse" : id)) ? "is-on" : ""}`}
              >
                <BrandLogo id={id} size={22} />
              </button>
            ))}
          </span>
          {usedConns.length > 0 ? (
            <p className="mt-4 text-[18px] font-bold leading-snug tracking-[-0.01em]">
              Verbunden. <span className="text-soft">Sobald deine KI etwas umsetzt, steht es hier.</span>
            </p>
          ) : (
            <p className="mt-4 text-[18px] font-bold leading-snug tracking-[-0.01em]">
              Fast fertig. <span className="text-soft">Füge den Text aus der Anleitung in deine KI ein. Dann steht hier live, was sie umsetzt.</span>
            </p>
          )}
          <button type="button" onClick={openConnectors} className="mt-4 inline-flex h-11 items-center rounded-full bg-ink px-5 text-[15px] font-semibold text-paper transition active:scale-[0.97]">
            {usedConns.length > 0 ? "Verbindungen verwalten" : "Anleitung öffnen"}
          </button>
        </div>
      ) : (
        <>
          <ol className="mt-3 flex flex-col gap-2">{shown.map(row)}</ol>
          {items.length > shown.length && (
            <button type="button" onClick={() => setAll(true)} className="mt-2 h-10 px-1 text-[15px] font-semibold text-primary dark:text-[#f1ece3]">
              Alle {items.length} Meldungen
            </button>
          )}
        </>
      )}

      <Sheet open={all} onClose={() => setAll(false)} label="Meldungen deiner KIs">
        <div className="pb-6 pt-1">
          <h3 className="pr-12 text-[22px] font-extrabold tracking-[-0.02em]">Meldungen</h3>
          <ol className="mt-4 flex flex-col gap-2">{items.map(row)}</ol>
        </div>
      </Sheet>

      <Sheet open={!!open} onClose={() => setOpen(null)} label="Bericht">
        {open && (
          <div className="pb-6 pt-1">
            <div className="flex items-center gap-3 pr-12">
              <Mark k={open.clientKey} size={40} />
              <div className="min-w-0">
                <p className="truncate text-[17px] font-bold">{open.client}</p>
                <p className="truncate text-[14px] font-medium text-soft">
                  {open.kind === "bericht" ? "Bericht" : "Aktion"}, {new Date(open.createdAt).toLocaleString("de-DE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
            <h3 className="mt-5 text-[22px] font-extrabold leading-tight tracking-[-0.02em]">{open.title}</h3>
            <div className="mt-2">
              <StatusChip s={open.status} />
            </div>
            {open.text && <p className="mt-4 whitespace-pre-line text-[16px] font-medium leading-relaxed">{open.text}</p>}
            {open.items && open.items.length > 0 && (
              <ul className="mt-5 flex flex-col gap-1.5">
                {open.items.map((s, n) => (
                  <li key={n} className="kif-step">
                    <span className={`kif-tick ${s.done ? "is-done" : ""}`} aria-hidden>
                      {s.done && (
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      )}
                    </span>
                    <span className={`text-[15.5px] font-semibold ${s.done ? "" : "text-soft"}`}>{s.text}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-6 text-[14px] font-medium text-soft">
              Über die KI-Verbindung von {open.actorName.split(" ")[0]}
              {open.tool ? `, Werkzeug ${open.tool.replace(/^schifta_/, "").replace(/_/g, " ")}` : ""}. Im Protokoll festgehalten.
            </p>
          </div>
        )}
      </Sheet>
    </section>
  );
}
