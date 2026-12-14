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

/** Schwebende Profilbilder: bis zu sechs Gesichter rund um das Plus. */
export function InviteCloud({ members, size = 168 }: { members: Member[]; size?: number }) {
  const faces = members.slice(0, 6);
  // feste, ruhige Plätze rund um die Mitte (in % der Fläche)
  const spots = [
    { x: 14, y: 30, s: 0.34 },
    { x: 80, y: 22, s: 0.3 },
    { x: 86, y: 70, s: 0.36 },
    { x: 18, y: 78, s: 0.28 },
    { x: 50, y: 4, s: 0.24 },
    { x: 52, y: 96, s: 0.26 },
  ];
  const ghosts = Math.max(0, 3 - faces.length);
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
      {Array.from({ length: ghosts }).map((_, g) => {
        const sp = spots[faces.length + g];
        const d = Math.round(size * sp.s);
        return (
          <span
            key={`g${g}`}
            className="ivc-face ivc-ghost"
            style={{ left: `${sp.x}%`, top: `${sp.y}%`, width: d, height: d, ["--i" as string]: faces.length + g, ["--dx" as string]: `${((50 - sp.x) / 100) * size * 1.6}px`, ["--dy" as string]: `${((50 - sp.y) / 100) * size}px` }}
          >
            <svg width="46%" height="46%" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="8.5" r="4" />
              <path d="M4.5 20c.8-4 4-6 7.5-6s6.7 2 7.5 6z" />
            </svg>
          </span>
        );
      })}
      <span className="ivc-core" style={{ width: size * 0.46, height: size * 0.46 }}>
        <svg width="42%" height="42%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </span>
    </div>
  );
}

const MOSAIC = [
  "/photos/portrait-kraft-1.jpg",
  "/photos/hotel-reinigung-2.jpg",
  "/photos/team-einsatz-2.jpg",
  "/photos/einsatz-anfahrt-1.jpg",
  "/photos/boden-reinigung-1.jpg",
  "/photos/sanitaer-detail-1.jpg",
  "/photos/praxis-raum-1.jpg",
  "/photos/reinigungswagen-1.jpg",
];

/** Foto-Kacheln wie auf der Website, davor die Gesichter des Teams. */
export function InviteMosaic({ members, height = 200 }: { members: Member[]; height?: number }) {
  return (
    <div className="ivm" style={{ height }}>
      <div className="ivm-grid" aria-hidden>
        {MOSAIC.map((src, i) => (
          <span key={src} className="ivm-tile" style={{ backgroundImage: `url(${src})`, ["--i" as string]: i, ["--c" as string]: i % 4, ["--r" as string]: Math.floor(i / 4) }} />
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
        await navigator.share({ title: "Einladung zu Schifta", url });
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

  const roleWord = role === "client" ? "Auftraggeber" : role === "admin" ? "Admin" : "Mitarbeiter";
  const roleOptions: (readonly ["worker" | "client" | "admin", string])[] = isOwner
    ? [["worker", "Mitarbeiter"], ["admin", "Admin"], ["client", "Auftraggeber"]]
    : [["worker", "Mitarbeiter"], ["client", "Auftraggeber"]];

  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Einladen">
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
