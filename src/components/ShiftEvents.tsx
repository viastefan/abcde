"use client";

import { useEffect, useState } from "react";
import type { ShiftEvent } from "@/lib/timesheet";
import { useT } from "@/lib/i18n/client";

/** Der Verlauf einer Schicht als Zeitleiste: was wann wo passiert ist (App: `ShiftEventsList`). */
const TONE: Record<ShiftEvent["kind"], string> = { start: "#2f9a5c", weiter: "#2f9a5c", pause: "#b7aca2", fahrt: "#5590b5", foto: "#8a6fc0", aufgabe: "#c2581f", raum: "#c2581f", unterschrift: "#5590b5", ende: "var(--color-ink)", freigabe: "#2f9a5c", zurueck: "#d4462b", kulanz: "#c79a2b", hinweis: "#d4462b" };

export default function ShiftEvents({ id, email }: { id: string; email?: string }) {
  const { t } = useT();
  const [ev, setEv] = useState<ShiftEvent[] | null>(null);
  useEffect(() => {
    let on = true;
    void fetch(`/api/timesheet?shift=${encodeURIComponent(id)}${email ? `&email=${encodeURIComponent(email)}` : ""}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => on && setEv(j?.events || []))
      .catch(() => on && setEv([]));
    return () => { on = false; };
  }, [id, email]);
  if (!ev) return <div className="sev-wait" aria-label={t("common.loading")} />;
  return (
    <ol className="sev">
      {ev.map((e, i) => (
        <li key={i} style={{ ["--c" as string]: TONE[e.kind], ["--i" as string]: i }}>
          <time>{new Date(e.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</time>
          <p><b>{e.title}</b>{e.text}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {e.photo && <img src={e.photo} alt="" loading="lazy" />}
        </li>
      ))}
    </ol>
  );
}
