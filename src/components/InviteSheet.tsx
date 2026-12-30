"use client";

import { useCallback, useEffect, useState } from "react";
import Sheet from "./Sheet";
import { AvatarFace } from "./Avatar";

/**
 * Einladen als Popup mit Griff (13.12.2026, nach festag.app): oben die
 * Profilbilder des Teams schwebend, beim Öffnen fliegen sie zusammen;
 * darunter EIN Feld, die Rolle und EINE große Taste. Wer keine Mail
 * verschickt bekommt, erhält den Link zum Teilen.
 *
 * Öffnen überall per `window.dispatchEvent(new Event(INVITE_EVENT))`.
 */
export const INVITE_EVENT = "schifta:invite";
export const INVITES_CHANGED_EVENT = "schifta:invites-changed";

type Member = { name: string; email: string; avatarUrl?: string };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Schwebende Profilbilder: nur das Team selbst, ohne Plus und Platzhalter. */
export function InviteCloud({ members, size = 168 }: { members: Member[]; size?: number }) {
  const faces = members.slice(0, 6);
  // Eng beieinander: eine Person in der Mitte, die anderen dicht darum (in % der Fläche, die 1,6-mal so breit wie hoch ist).
  const ring = Math.max(1, faces.length - 1);
  const spots = faces.map((_, i) => {
    if (i === 0) return { x: 50, y: 50, s: 0.44 };
    const w = ((i - 1) / ring) * 2 * Math.PI - Math.PI / 6;
    return { x: 50 + (Math.cos(w) * 37) / 1.6, y: 50 + Math.sin(w) * 37, s: 0.31 };
  });
  return (
    <div className="ivc" style={{ width: size * 1.6, height: size }} aria-hidden>
      {faces.map((m, i) => {
        const sp = spots[i];
        const d = Math.round(size * sp.s);
        return (
          <span
            key={m.email}
            className="ivc-face"
            style={{ left: `${sp.x}%`, top: `${sp.y}%`, width: d, height: d, ["--i" as string]: i, ["--dx" as string]: `${((50 - sp.x) / 100) * size * 1.6}px`, ["--dy" as string]: `${((50 - sp.y) / 100) * size}px` }}
          >
            <AvatarFace name={m.name} email={m.email} avatarUrl={m.avatarUrl} size={d} />
          </span>
        );
      })}
    </div>
  );
}

/** Bild und Höhe des Ausschnitts: Köpfe werden nie angeschnitten. */
const MOSAIC: [string, string][] = [
  ["/photos/portrait-kraft-1.jpg", "8%"],
  ["/photos/hotel-reinigung-2.jpg", "50%"],
  ["/photos/team-einsatz-2.jpg", "20%"],
  ["/photos/einsatz-anfahrt-1.jpg", "0%"],
  ["/photos/boden-reinigung-1.jpg", "12%"],
  ["/photos/sanitaer-detail-1.jpg", "50%"],
  ["/photos/praxis-raum-1.jpg", "50%"],
  ["/photos/reinigungswagen-1.jpg", "20%"],
];

/** Foto-Kacheln wie auf der Website, davor die Gesichter des Teams. */
export function InviteMosaic({ members, height = 200 }: { members: Member[]; height?: number }) {
  return (
    <div className="ivm" style={{ height }}>
      <div className="ivm-grid" aria-hidden>
        {MOSAIC.map(([src, y], i) => (
          <span key={src} className="ivm-tile" style={{ backgroundImage: `url(${src})`, ["--y" as string]: y, ["--i" as string]: i, ["--c" as string]: i % 4, ["--r" as string]: Math.floor(i / 4) }} />
        ))}
      </div>
      <div className="ivm-front">
        <InviteCloud members={members} size={Math.round(height * 0.74)} />
      </div>
    </div>
  );
}

export default function InviteSheetHost() {
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [mailReady, setMailReady] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"worker" | "client" | "admin">("worker");
  const [isOwner, setIsOwner] = useState(false);
  const [busy, setBusy] = useState<"invite" | "link" | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ email: string; sent: boolean; path: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    const list = (Array.isArray(d?.members) ? d.members : []) as Member[];
    setMembers(list);
    setMailReady(typeof d?.mailReady === "boolean" ? d.mailReady : null);
    setIsOwner(Boolean(d?.isOwner));
  }, []);

  useEffect(() => {
    const on = () => {
      setEmail("");
      setError("");
      setDone(null);
      setCopied(false);
      setOpen(true);
      void load();
    };
    window.addEventListener(INVITE_EVENT, on);
    return () => window.removeEventListener(INVITE_EVENT, on);
  }, [load]);

  async function post(body: Record<string, unknown>) {
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    return { ok: Boolean(res?.ok), data };
  }

  async function shareLink(path: string) {
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Einladung zu Stundello", url });
        return;
      }
    } catch { /* abgebrochen → kopieren */ }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Kopieren ging nicht.");
    }
  }

  async function invite() {
    const to = email.trim().toLowerCase();
    if (!EMAIL_RE.test(to)) {
      setError("Bitte eine gültige E-Mail-Adresse eingeben.");
      return;
    }
    setBusy("invite");
    setError("");
    const { ok, data } = await post({ action: "invite", email: to, role });
    setBusy(null);
    if (!ok) {
      setError(data.error || "Einladen hat nicht geklappt.");
      return;
    }
    setDone({ email: to, sent: Boolean(data.mailSent), path: String(data.invitePath || "") });
    setEmail("");
    window.dispatchEvent(new Event(INVITES_CHANGED_EVENT));
  }

  async function link() {
    setBusy("link");
    setError("");
    const { ok, data } = await post({ action: "invite.link", role });
    setBusy(null);
    if (!ok) {
      setError(data.error || "Link erstellen hat nicht geklappt.");
      return;
    }
    window.dispatchEvent(new Event(INVITES_CHANGED_EVENT));
    await shareLink(String(data.path));
  }

  const roleWord = role === "client" ? "Kunde" : role === "admin" ? "Admin" : "Mitarbeiter";
  const roleOptions: (readonly ["worker" | "client" | "admin", string])[] = isOwner
    ? [["worker", "Mitarbeiter"], ["admin", "Admin"], ["client", "Kunde"]]
    : [["worker", "Mitarbeiter"], ["client", "Kunde"]];

  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Einladen" onBack={done ? () => setDone(null) : undefined}>
      <div className="ivs">
        <div className="ivs-hero">{open && <InviteMosaic members={members} />}</div>
        <h2 className="ivs-title">
          {done ? (done.sent ? "Einladung ist raus. " : "Link zum Weitergeben. ") : "Team einladen. "}
          <span className="ivs-title-soft">
            {done
              ? done.sent
                ? `${done.email} bekommt gleich eine Mail und ist nach dem Anmelden dabei.`
                : `Die Mail an ${done.email} ging nicht raus, teile den Link direkt.`
              : "Wer dazukommt, sieht Schichten, Aufgaben und den Team-Chat sofort."}
          </span>
        </h2>

        {done ? (
          <div className="ivs-form">
            {!done.sent && done.path ? (
              <button type="button" onClick={() => void shareLink(done.path)} className="ivs-main">
                {copied ? "Link kopiert" : "Link teilen"}
              </button>
            ) : (
              <button type="button" onClick={() => setDone(null)} className="ivs-main">
                Weitere Person einladen
              </button>
            )}
            {done.sent && done.path && (
              <button type="button" onClick={() => void shareLink(done.path)} className="ivs-quiet">
                {copied ? "Link kopiert" : "Mail nicht angekommen? Link teilen"}
              </button>
            )}
            <button type="button" onClick={() => setOpen(false)} className="ivs-quiet">
              Fertig
            </button>
          </div>
        ) : (
          <div className="ivs-form">
            <input
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") void invite();
              }}
              placeholder="E-Mail-Adresse"
              type="email"
              inputMode="email"
              autoComplete="off"
              enterKeyHint="send"
              className="ivs-input"
              aria-label="E-Mail-Adresse der Person"
            />
            <div className="ivs-seg" role="radiogroup" aria-label="Rolle" style={{ gridTemplateColumns: `repeat(${roleOptions.length}, 1fr)` }}>
              {(
                roleOptions
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={role === id}
                  onClick={() => setRole(id)}
                  className={`ivs-seg-b ${role === id ? "is-on" : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {error && <p className="ivs-err">{error}</p>}
            <button
              type="button"
              onClick={() => void invite()}
              disabled={busy !== null || !email.trim()}
              className="ivs-main"
            >
              {busy === "invite" ? "Wird gesendet …" : mailReady === false ? `${roleWord} per Link einladen` : `${roleWord} einladen`}
            </button>
            {role !== "admin" && <button type="button" onClick={() => void link()} disabled={busy !== null} className="ivs-quiet">
              {busy === "link" ? "Link wird erstellt …" : copied ? "Link kopiert" : "Oder Link teilen, z. B. in WhatsApp"}
            </button>}
            {role === "admin" && <p className="ivs-quiet" style={{ height: "auto", padding: "6px 4px" }}>Admin-Zugang geht nur per Mail an genau diese Adresse, der Link gilt 7 Tage.</p>}
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** Dashboard-Karte, solange niemand außer dir im Team ist. */
export function InviteCard({ members }: { members: Member[] }) {
  return (
    <section className="ivk" aria-label="Team einladen">
      <InviteMosaic members={members} height={170} />
      <h3 className="ivk-title">
        Hol dein Team dazu. <span className="ivs-title-soft">Schichten planen, Zeiten sehen, Aufgaben verteilen.</span>
      </h3>
      <button type="button" onClick={() => window.dispatchEvent(new Event(INVITE_EVENT))} className="ivs-main">
        Einladen
      </button>
    </section>
  );
}
