"use client";

/**
 * Jemand ist dabei (Stefan, 15.12.2026): angenommene Einladungen erscheinen in
 * allen Konten als Glas-Bild wie „Schicht beendet". Die Leitung sieht, wer dazu-
 * kam, die Person selbst wird begrüßt. Dieselbe Nachricht steht auf „Heute" und
 * in den Nachrichten. Gleich wie `JoinOverlay` in der iOS-App.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { everyActive } from "@/lib/active";
import { useT } from "@/lib/i18n/client";
import type { AppNotification } from "@/lib/types";
import Avatar from "./Avatar";
import SuccessSeal from "./SuccessSeal";

const KEY = "schifta-join-seen";
const seen = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]") as string[]; } catch { return []; }
};

export default function JoinOverlay() {
  const { t } = useT();
  const [item, setItem] = useState<AppNotification | null>(null);
  const [out, setOut] = useState(false);
  const showing = useRef(false);

  const look = useCallback(async () => {
    if (showing.current || document.hidden) return;
    const d = await fetch("/api/notifications?box=inbox", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const old = seen();
    const next = ((d?.notifications || []) as AppNotification[]).find((n) => n.ref?.type === "join" && !n.readAt && !old.includes(n.id) && Date.now() - Date.parse(n.createdAt) < 7 * 86_400_000);
    if (!next || showing.current) return;
    showing.current = true;
    try { localStorage.setItem(KEY, JSON.stringify([next.id, ...old].slice(0, 60))); } catch { /* ohne Speicher: höchstens noch einmal */ }
    setOut(false);
    setItem(next);
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void look(), 1400);
    const every = everyActive(() => void look(), 30_000);
    const wake = () => void look();
    window.addEventListener("focus", wake);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
      window.removeEventListener("focus", wake);
    };
  }, [look]);

  if (!item || item.ref?.type !== "join") return null;
  const mine = item.ref.mine;
  const close = (go?: string) => {
    setOut(true);
    window.setTimeout(() => {
      setItem(null);
      showing.current = false;
      if (go) window.dispatchEvent(new CustomEvent("schifta:go", { detail: { tab: go } }));
      void fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "read", ids: [item.id] }) })
        .then(() => window.dispatchEvent(new Event("schifta:inbox-changed")))
        .catch(() => undefined);
    }, 350);
  };
  return (
    <div className={`se ${out ? "is-out" : ""}`} role="dialog" aria-modal="true" aria-label={item.title}>
      <div className="se-in jo">
        {mine ? <SuccessSeal size={132} /> : <span className="jo-face"><Avatar name={item.body.split(" hat ")[0]} email={item.ref.email} size={148} noMenu /><i /><i /></span>}
        <h2>{item.title}</h2>
        <p className="se-line">{item.body}</p>
        <button type="button" className="se-go" onClick={() => close(mine ? "home" : "chat")}>{mine ? t("jo.start") : t("jo.hello")}</button>
        <button type="button" className="jo-later" onClick={() => close()}>{t("jo.later")}</button>
      </div>
    </div>
  );
}
