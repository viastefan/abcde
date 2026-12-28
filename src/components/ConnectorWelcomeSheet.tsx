"use client";

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { demoRoomOf } from "@/lib/demo-room";
import BrandLogo, { type BrandId } from "./BrandLogo";
import Sheet from "./Sheet";

/**
 * KI verbinden als Fenster (Stefan, 28.12.2026, 10:58: „wo ist anfangs das Pop-up am Desktop zum Konnektor verbinden"):
 * erscheint einmal nach der Einführung, solange noch keine KI verbunden ist, und danach jederzeit über die Zeile unten in der
 * Seitenleiste. KI wählen, ein Tipp kopiert die Adresse und öffnet die richtige Seite. Das Fenster merkt selbst, wenn die
 * Verbindung steht. In der Demo kommt es nicht von allein: dort lässt sich nichts verbinden.
 */
const SEEN = "schifta:ki-fenster-2";
const OPEN = "schifta:open-ki";
const CHANGED = "schifta:ki-stand";

type Ki = "claude" | "openai" | "gemini" | "cursor";
const KIS: { id: Ki; name: string; link?: string }[] = [
  { id: "claude", name: "Claude", link: "https://claude.ai/settings/connectors" },
  { id: "openai", name: "ChatGPT", link: "https://chatgpt.com/#settings/Connectors" },
  { id: "gemini", name: "Gemini", link: "https://gemini.google.com/" },
  { id: "cursor", name: "Cursor" },
];
type Stand = { url: string; on: { id: string; name: string }[]; byok: boolean };

async function stand(): Promise<Stand | null> {
  const res = await fetch("/api/connectors", { cache: "no-store" }).catch(() => null);
  const d = res?.ok ? await res.json().catch(() => null) : null;
  if (!d) return null;
  const list = (Array.isArray(d.tokens) ? d.tokens : []) as { id: string; label: string; client?: string | null; active?: boolean }[];
  return { url: d.mcpUrl || "", on: list.filter((t) => t.active).map((t) => ({ id: t.id, name: t.client || t.label })), byok: Boolean(d.byok?.set) };
}
const isDemo = (email: string) => Boolean(demoRoomOf(email)) || /^demo-.*@beispiel\.de$/i.test(email);
const remember = () => { try { localStorage.setItem(SEEN, "1"); } catch { /* egal */ } };

export default function ConnectorWelcomeSheet({ onMore, userEmail }: { onMore: () => void; userEmail: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [ki, setKi] = useState<Ki>("claude");
  const [now, setNow] = useState<Stand | null>(null);
  const [had, setHad] = useState<string[]>([]);
  const [sent, setSent] = useState<"" | "copied" | "open">("");
  const [failed, setFailed] = useState(false);
  const demo = isDemo(userEmail);

  const show = useCallback(async () => {
    setSent(""); setFailed(false); setOpen(true);
    const s = await stand();
    setNow(s); setHad(s?.on.map((x) => x.id) || []); setFailed(!s);
  }, []);
  useEffect(() => {
    const on = () => void show();
    window.addEventListener(OPEN, on);
    return () => window.removeEventListener(OPEN, on);
  }, [show]);

  // Einmal von allein: nach der Einführung, nie darüber.
  useEffect(() => {
    if (demo) return;
    let off = false, timer = 0;
    const start = (ms: number) => { timer = window.setTimeout(() => { if (!off) void show(); }, ms); };
    const done = () => start(600);
    void (async () => {
      let intro = true;
      try {
        if (localStorage.getItem(SEEN)) return;
        intro = Boolean(localStorage.getItem(`schifta-onboarding-${userEmail.toLowerCase()}`));
      } catch { return; }
      const s = await stand();
      if (off || !s) return;
      if (s.on.length || s.byok) return remember();
      if (intro) start(1500); else window.addEventListener("schifta:onboarding-done", done, { once: true });
    })();
    return () => { off = true; window.clearTimeout(timer); window.removeEventListener("schifta:onboarding-done", done); };
  }, [demo, show, userEmail]);

  // Zurück im Fenster einmal nachsehen und kurz danach noch einmal: kein Takt im Hintergrund (Regel vom 27.12.2026).
  const fresh = now?.on.find((x) => !had.includes(x.id));
  useEffect(() => {
    if (!open || !sent || fresh) return;
    let timer = 0;
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      const s = await stand();
      if (!s) return;
      setNow(s);
      if (s.on.some((x) => !had.includes(x.id))) window.dispatchEvent(new Event(CHANGED));
    };
    const back = () => { window.clearTimeout(timer); void look(); timer = window.setTimeout(() => void look(), 3500); };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
  }, [open, sent, fresh, had]);

  const close = () => { remember(); setOpen(false); };
  const cur = KIS.find((k) => k.id === ki)!;
  async function go() {
    if (!now?.url) return;
    if (ki === "cursor") {
      // Cursor nimmt den Eintrag direkt über seinen eigenen Link an.
      window.location.href = `cursor://anysphere.cursor-deeplink/mcp/install?name=Stundello&config=${encodeURIComponent(btoa(JSON.stringify({ url: now.url })))}`;
      return setSent("open");
    }
    const ok = await navigator.clipboard?.writeText(now.url).then(() => true).catch(() => false);
    setSent(ok ? "copied" : "open");
    window.open(cur.link, "_blank", "noopener");
  }

  return (
    <Sheet open={open} onClose={close} label={t("kv.title")} size="lg">
      {fresh ? (
        <div className="kv kv-da">
          <svg className="kv-haken" viewBox="0 0 64 64" width="72" height="72" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path pathLength={1} d="M12 34l14 14 26-32" /></svg>
          <h2>{t("kv.done", { name: fresh.name })}</h2>
          <p>{t("kv.doneText")}</p>
          <button type="button" className="kv-go" onClick={close}>{t("kv.ok")}</button>
        </div>
      ) : (
        <div className="kv">
          <h2>{t("kv.title")}</h2>
          <p>{t("kv.text")}</p>
          <div className="kv-wahl" role="radiogroup" aria-label={t("kv.pick")}>
            {KIS.map((k) => (
              <button key={k.id} type="button" role="radio" aria-checked={ki === k.id} onClick={() => { setKi(k.id); setSent(""); }}>
                <BrandLogo id={k.id as BrandId} size={34} className="text-ink" />
                <span>{k.name}</span>
              </button>
            ))}
          </div>
          <p className="kv-weg">{demo ? t("kv.demo") : t(`kv.${ki}`)}</p>
          {!demo && now?.url && ki !== "cursor" && <code className="kv-adr">{now.url.replace(/^https?:\/\//, "")}</code>}
          {(sent || failed) && <p className={failed ? "bst-fail" : "kv-note"} role="status">{t(failed ? "kv.off" : sent === "copied" ? "kv.copied" : "kv.waiting")}</p>}
          <div className="kv-fuss">
            {!demo && <button type="button" className="kv-go" disabled={!now?.url} onClick={() => void go()}>{ki === "cursor" ? t("kv.goCursor") : t("kv.go", { name: cur.name })}</button>}
            <button type="button" className={demo ? "kv-go" : "kv-leise"} onClick={() => { close(); onMore(); }}>{t("kv.more")}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** Zeile unten in der Seitenleiste: führt immer zum Verbinden und zeigt, was schon verbunden ist. */
export function KiZeile() {
  const { t } = useT();
  const [on, setOn] = useState<string[]>([]);
  useEffect(() => {
    const load = () => void stand().then((s) => s && setOn([...new Set(s.on.map((x) => x.name))]));
    load();
    window.addEventListener(CHANGED, load);
    return () => window.removeEventListener(CHANGED, load);
  }, []);
  return (
    <button type="button" className={`sb-ki ${on.length ? "is-on" : ""}`} onClick={() => window.dispatchEvent(new Event(OPEN))}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1" /></svg>
      <span>{on.length ? t("kv.rowOn", { name: on.length > 1 ? `${on[0]} +${on.length - 1}` : on[0] }) : t("kv.row")}</span>
      {!on.length && <span className="sb-ki-l" aria-hidden>{(["claude", "openai", "gemini"] as const).map((id) => <i key={id}><BrandLogo id={id} size={13} className="text-ink" /></i>)}</span>}
    </button>
  );
}
