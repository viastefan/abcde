"use client";

import { useEffect, useState } from "react";
import { loadQueue, OFFLINE_QUEUE_EVENT } from "@/lib/offlinequeue";

/**
 * Offline-Hinweis (Phase H): Erscheint, sobald das Gerät offline ist
 * oder Stempel auf ihre Synchronisierung warten — ruhig als dunkle
 * Pille oben, verschwindet von selbst, wenn alles synchron ist.
 */
export default function OfflineBar() {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    setOnline(navigator.onLine);
    setPending(loadQueue().length);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onQueue = (e: Event) => {
      const count = (e as CustomEvent<{ count: number }>).detail?.count;
      setPending(typeof count === "number" ? count : loadQueue().length);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener(OFFLINE_QUEUE_EVENT, onQueue);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener(OFFLINE_QUEUE_EVENT, onQueue);
    };
  }, []);

  if (online && pending === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(0.6rem,env(safe-area-inset-top))] z-50 flex justify-center px-4">
      <p className="flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white shadow-pop">
        <span className={`h-2 w-2 shrink-0 rounded-full ${online ? "bg-live" : "bg-pause"}`} aria-hidden />
        {online
          ? `${pending} ${pending === 1 ? "Stempel wartet" : "Stempel warten"} auf die Synchronisierung.`
          : `Du bist offline — Stempel werden auf diesem Gerät gespeichert${pending ? ` (${pending} wartet)` : ""}.`}
      </p>
    </div>
  );
}
