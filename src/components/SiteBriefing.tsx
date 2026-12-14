"use client";

import { useCallback, useEffect, useState } from "react";
import Avatar from "./Avatar";

/**
 * „Vor Ort“ (14.12.2026): Was die Kraft am Objekt braucht, sobald sie es
 * ansieht — was zu tun ist, WLAN, Zugang, Parken, Alarm, Material,
 * Ansprechperson — und die Übergabe-Notizen der Kolleginnen und Kollegen
 * am selben Objekt. Daten kommen aus der Objekt-Akte (Hinweise) und
 * /api/handover; nur Eingeteilte sehen etwas, sonst bleibt die Karte weg.
 */
type Hints = {
  access: string | null;
  alarmHint: string | null;
  materials: string | null;
  todo: string | null;
  wifiName: string | null;
  wifiPassword: string | null;
  parking: string | null;
  onSite: string | null;
};
type Note = { id: string; authorEmail: string; authorName: string; text: string; at: string };

function ago(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const hm = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (sameDay) return `heute, ${hm}`;
  return `${d.toLocaleDateString("de-DE", { day: "numeric", month: "short" })}, ${hm}`;
}

export default function SiteBriefing({ site }: { site: string }) {
  const [hints, setHints] = useState<Hints | null | undefined>(undefined);
  const [notes, setNotes] = useState<Note[]>([]);
  const [allowed, setAllowed] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const [h, n] = await Promise.all([
      fetch(`/api/objects?hints=${encodeURIComponent(site)}`, { cache: "no-store" }).catch(() => null),
      fetch(`/api/handover?site=${encodeURIComponent(site)}`, { cache: "no-store" }).catch(() => null),
    ]);
    if (h?.ok) setHints(((await h.json()) as { hints: Hints | null }).hints);
    else setHints(null);
    if (n?.ok) {
      setNotes(((await n.json()) as { notes: Note[] }).notes || []);
      setAllowed(true);
    } else setAllowed(false);
  }, [site]);

  useEffect(() => {
    void load();
  }, [load]);

  async function send() {
    if (text.trim().length < 2) return;
    setBusy(true);
    setErr("");
    const res = await fetch("/api/handover", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site, text }) }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (res?.ok) {
      setText("");
      void load();
    } else setErr(d.error || "Das hat nicht geklappt.");
  }

  async function copyWifi() {
    if (!hints?.wifiPassword) return;
    try {
      await navigator.clipboard.writeText(hints.wifiPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Zwischenablage nicht erlaubt — das Passwort steht ja sichtbar da */
    }
  }

  if (!allowed || hints === undefined) return null;

  const rows: [string, string][] = hints
    ? ([
        ["Zu tun", hints.todo],
        ["Zugang", hints.access],
        ["Parken", hints.parking],
        ["Alarm", hints.alarmHint],
        ["Material", hints.materials],
        ["Vor Ort", hints.onSite],
      ].filter(([, v]) => v) as [string, string][])
    : [];

  return (
    <section className="sb-brief mt-6" aria-label={`Vor Ort: ${site}`}>
      <h3 className="sb-h">
        Vor Ort bei {site}. <span>Das solltest du wissen.</span>
      </h3>

      {hints?.todo && (
        <div className="sb-todo">
          <p className="sb-k">Zu tun</p>
          <p className="sb-v">{hints.todo}</p>
        </div>
      )}

      {hints?.wifiName && (
        <div className="sb-wifi">
          <div className="min-w-0 flex-1">
            <p className="sb-k">WLAN</p>
            <p className="sb-v truncate">{hints.wifiName}</p>
            {hints.wifiPassword && <p className="sb-v sb-pw">{hints.wifiPassword}</p>}
          </div>
          {hints.wifiPassword && (
            <button type="button" onClick={() => void copyWifi()} className="sb-copy press">
              {copied ? "Kopiert" : "Passwort kopieren"}
            </button>
          )}
        </div>
      )}

      {rows.filter(([k]) => k !== "Zu tun").length > 0 && (
        <dl className="sb-kv">
          {rows
            .filter(([k]) => k !== "Zu tun")
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
      )}

      <p className="sb-k mt-5">Übergabe an die anderen</p>
      {notes.length === 0 ? (
        <p className="sb-empty">Noch nichts. Schreib kurz auf, was die Kollegen hier wissen sollten.</p>
      ) : (
        <ul className="sb-notes">
          {notes.slice(0, 5).map((n) => (
            <li key={n.id}>
              <Avatar name={n.authorName} email={n.authorEmail} size={30} noMenu />
              <span className="min-w-0 flex-1">
                <strong>{n.authorName.split(" ")[0]}</strong>
                <em>{ago(n.at)}</em>
                <span className="sb-note-t">{n.text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="sb-write">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void send();
          }}
          maxLength={500}
          placeholder="z. B. Seife im Bad ist alle"
          aria-label="Notiz an die Kollegen"
        />
        <button type="button" onClick={() => void send()} disabled={busy || text.trim().length < 2} className="press">
          Senden
        </button>
      </div>
      {err && <p className="sb-err">{err}</p>}
    </section>
  );
}
