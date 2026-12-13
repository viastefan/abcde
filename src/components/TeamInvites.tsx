"use client";

import { useCallback, useEffect, useState } from "react";
import InfoChip, { ChipIcon } from "./InfoChip";

/**
 * Einladen und Einladungen (Team-Paket, 13.12.2026) — EIN Ort auf der
 * Team-Unterseite statt drei verstreuter Kästen (E-Mail-Feld im
 * Firmen-Kasten, Link-Liste, Mitarbeiter-Zugang):
 *
 *  - Einladen per E-Mail mit Rolle (Mitarbeiter / Auftraggeber). Die Mail
 *    geht über Resend raus (lib/mail → lib/mailqueue). Ehrlich: Ist kein
 *    Resend-Schlüssel gesetzt oder schlägt der Versand fehl, steht dort
 *    „nicht verschickt" und der Link liegt zum Kopieren bereit.
 *  - Liste aller Einladungen mit Stand (offen / angenommen / abgelaufen /
 *    zurückgezogen), Rolle und den Aktionen „Erneut senden",
 *    „Link kopieren" und „Zurückziehen".
 *  - Teilbare Links ohne Adresse (für Gruppen-Chats) bleiben, klein.
 */

type Invite = {
  token: string;
  role: "worker" | "client";
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
  status: "ok" | "expired" | "revoked" | "notfound";
  usedBy: { email: string; name: string; at: string }[];
  invitedEmail?: string;
  accepted?: boolean;
  lastSentAt?: string;
  mailSent?: boolean;
};
type Member = { name: string; email: string; memberRole?: string; accessState?: "ausstehend" | "aktiv" };

type Row = {
  key: string;
  email: string;
  name?: string;
  role: "worker" | "client";
  state: "offen" | "angenommen" | "abgelaufen" | "zurückgezogen";
  token?: string;
  /** Konto schon angelegt (alter Weg „Mitarbeiter-Zugang") → erneut senden über /api/admin/members. */
  account?: boolean;
  mailSent?: boolean;
  at: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function dateDe(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short", timeZone: "Europe/Berlin" });
}

export default function TeamInvites() {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [mailReady, setMailReady] = useState<boolean | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"worker" | "client">("worker");
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ email: string; sent: boolean; path: string } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    if (!d?.company) return;
    setIsOwner(Boolean(d.isOwner));
    setInvites(Array.isArray(d.invites) ? d.invites : []);
    setMembers(Array.isArray(d.members) ? d.members : []);
    setMailReady(typeof d.mailReady === "boolean" ? d.mailReady : null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isOwner) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const linkOf = (path: string) => `${origin}${path}`;

  async function copy(path: string, key: string) {
    try {
      await navigator.clipboard.writeText(linkOf(path));
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
    } catch {
      setError("Kopieren ging nicht. Bitte den Link markieren und kopieren.");
    }
  }

  async function post(body: Record<string, unknown>) {
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    return { ok: Boolean(res?.ok), data };
  }

  async function invite() {
    const to = email.trim().toLowerCase();
    if (!EMAIL_RE.test(to)) {
      setError("Bitte eine gültige E-Mail-Adresse eingeben.");
      return;
    }
    setBusy("invite");
    setError("");
    setResult(null);
    const { ok, data } = await post({ action: "invite", email: to, client: role === "client" });
    setBusy(null);
    if (!ok) {
      setError(data.error || "Einladen hat nicht geklappt.");
      return;
    }
    setResult({ email: to, sent: Boolean(data.mailSent), path: String(data.invitePath || "") });
    setEmail("");
    void load();
  }

  async function resend(row: Row) {
    setBusy(row.key);
    setError("");
    setResult(null);
    if (row.account) {
      const res = await fetch("/api/admin/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resetAccess", email: row.email }),
      }).catch(() => null);
      const data = res ? await res.json().catch(() => ({})) : {};
      setBusy(null);
      if (!res?.ok) setError(data.error || "Erneut senden hat nicht geklappt.");
      else setResult({ email: row.email, sent: Boolean(data.mailSent), path: "" });
      void load();
      return;
    }
    const { ok, data } = await post({ action: "invite.resend", token: row.token });
    setBusy(null);
    if (!ok) setError(data.error || "Erneut senden hat nicht geklappt.");
    else setResult({ email: row.email, sent: Boolean(data.mailSent), path: String(data.invitePath || "") });
    void load();
  }

  async function revoke(token: string, key: string) {
    setBusy(key);
    setError("");
    const { ok, data } = await post({ action: "invite.revoke", token });
    setBusy(null);
    if (!ok) setError(data.error || "Zurückziehen hat nicht geklappt.");
    void load();
  }

  async function makeLink(r: "worker" | "client") {
    setBusy(`link-${r}`);
    setError("");
    const { ok, data } = await post({ action: "invite.link", role: r });
    setBusy(null);
    if (!ok) {
      setError(data.error || "Link erstellen hat nicht geklappt.");
      return;
    }
    await copy(String(data.path), `new-${r}`);
    void load();
  }

  // ── Zeilen: E-Mail-Einladungen + angelegte Zugänge (ältere Einladungen
  //    zur selben Adresse fallen weg, die neueste zählt).
  const rows: Row[] = [];
  const seen = new Set<string>();
  for (const i of invites) {
    if (!i.invitedEmail || seen.has(i.invitedEmail)) continue;
    seen.add(i.invitedEmail);
    rows.push({
      key: i.token,
      email: i.invitedEmail,
      role: i.role,
      token: i.token,
      mailSent: i.mailSent,
      at: i.lastSentAt || i.createdAt,
      state: i.accepted ? "angenommen" : i.status === "revoked" ? "zurückgezogen" : i.status === "expired" ? "abgelaufen" : "offen",
    });
  }
  for (const m of members) {
    if (!m.accessState || seen.has(m.email.toLowerCase())) continue;
    if (m.accessState !== "ausstehend") continue;
    seen.add(m.email.toLowerCase());
    rows.push({
      key: `acc-${m.email}`,
      email: m.email,
      name: m.name,
      role: m.memberRole === "client" ? "client" : "worker",
      account: true,
      state: "offen",
      at: "",
    });
  }
  const order = { offen: 0, abgelaufen: 1, angenommen: 2, "zurückgezogen": 3 } as const;
  rows.sort((a, b) => order[a.state] - order[b.state] || b.at.localeCompare(a.at));
  const shown = rows.filter((r) => r.state !== "zurückgezogen").slice(0, 20);
  const links = invites.filter((i) => !i.invitedEmail && i.status === "ok");

  const stateChip = (r: Row) =>
    r.state === "angenommen" ? (
      <InfoChip tone="live" icon={ChipIcon.check}>Angenommen</InfoChip>
    ) : r.state === "offen" ? (
      <InfoChip tone="primary" icon={ChipIcon.clock}>{r.account ? "Noch nicht angemeldet" : "Offen"}</InfoChip>
    ) : (
      <InfoChip tone="neutral" icon={ChipIcon.clock}>Abgelaufen</InfoChip>
    );

  return (
    <section id="team-einladen" className="team-live person-card mt-6 scroll-mt-24 rounded-card bg-white p-5 card-soft sm:p-6" aria-label="Einladen">
      <h3 className="text-[21px] font-bold leading-tight tracking-tight">Einladen</h3>

      <div className="mt-4 flex flex-col gap-2.5">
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
          className="h-12 w-full rounded-2xl bg-fill px-4 text-[16px] font-semibold outline-none placeholder:font-medium placeholder:text-faint focus:ring-2 focus:ring-primary/40"
          aria-label="E-Mail-Adresse der Person"
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-fill p-1" role="radiogroup" aria-label="Rolle">
            {(
              [
                ["worker", "Mitarbeiter"],
                ["client", "Auftraggeber"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={role === id}
                onClick={() => setRole(id)}
                className={`h-9 rounded-full px-3.5 text-[14.5px] font-semibold transition ${role === id ? "team-seg-on" : "text-soft"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void invite()}
            disabled={busy !== null || !email.trim()}
            className="team-main inline-flex h-11 shrink-0 max-[420px]:w-full max-[420px]:justify-center min-[421px]:ml-auto items-center rounded-full px-5 text-[15px] font-bold transition active:scale-95 disabled:opacity-45"
          >
            {busy === "invite" ? "Sende …" : mailReady === false ? "Link erstellen" : "Einladen"}
          </button>
        </div>
      </div>

      {mailReady === false && (
        <p className="mt-3 text-[15px] font-semibold leading-snug text-soft">
          Der Mail-Versand ist noch nicht eingerichtet. Du bekommst einen Link zum Weitergeben.
        </p>
      )}
      {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}

      {result && (
        <div
          className="mt-4 rounded-[20px] p-4"
          style={{ background: `color-mix(in srgb, var(--color-${result.sent ? "live" : "primary"}) 11%, transparent)` }}
          role="status"
        >
          <p className="text-[15.5px] font-bold tracking-tight">
            {result.sent ? `Einladung an ${result.email} ist verschickt.` : `Die Mail an ${result.email} ist nicht verschickt.`}
          </p>
          {!result.sent && result.path && (
            <div className="mt-3 flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate rounded-xl bg-white/70 px-3 py-2 text-[14.5px] font-semibold dark:bg-black/20">
                {linkOf(result.path)}
              </span>
              <button
                type="button"
                onClick={() => void copy(result.path, "result")}
                className="team-soft h-10 shrink-0 rounded-full px-4 text-[14.5px] font-bold"
              >
                {copied === "result" ? "Kopiert" : "Link kopieren"}
              </button>
            </div>
          )}
          {!result.sent && !result.path && (
            <p className="mt-1 text-[15px] font-semibold text-soft">Die Person meldet sich einfach mit ihrer E-Mail-Adresse an.</p>
          )}
        </div>
      )}

      {shown.length > 0 && (
        <ul className="mt-5 flex flex-col gap-1">
          {shown.map((r) => (
            <li key={r.key} className="team-row rounded-[20px] px-2 py-3">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold tracking-tight">{r.name || r.email}</span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    {stateChip(r)}
                    <InfoChip tone="neutral" icon={r.role === "client" ? ChipIcon.building : ChipIcon.dot}>
                      {r.role === "client" ? "Auftraggeber" : "Mitarbeiter"}
                    </InfoChip>
                    {r.state === "offen" && r.at && (
                      <InfoChip tone="neutral" icon={ChipIcon.calendar}>
                        {r.mailSent === false ? "Nicht verschickt" : `Gesendet ${dateDe(r.at)}`}
                      </InfoChip>
                    )}
                  </span>
                </span>
              </div>
              {(r.state === "offen" || r.state === "abgelaufen") && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void resend(r)}
                    disabled={busy !== null}
                    className="team-soft h-10 rounded-full px-4 text-[14.5px] font-bold disabled:opacity-50"
                  >
                    {busy === r.key ? "Sende …" : "Erneut senden"}
                  </button>
                  {r.token && (
                    <button
                      type="button"
                      onClick={() => void copy(`/einladung/${r.token}`, r.key)}
                      className="team-soft h-10 rounded-full px-4 text-[14.5px] font-bold"
                    >
                      {copied === r.key ? "Kopiert" : "Link kopieren"}
                    </button>
                  )}
                  {r.token && r.state === "offen" && (
                    <button
                      type="button"
                      onClick={() => void revoke(r.token!, r.key)}
                      disabled={busy !== null}
                      className="team-danger h-10 rounded-full px-4 text-[14.5px] font-bold disabled:opacity-50"
                    >
                      Zurückziehen
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Teilbare Links ohne Adresse (z. B. für den Gruppen-Chat). */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void makeLink("worker")}
          disabled={busy !== null}
          className="team-soft h-10 rounded-full px-4 text-[14.5px] font-bold disabled:opacity-50"
        >
          {copied === "new-worker" ? "Link kopiert" : "Link für Mitarbeiter"}
        </button>
        <button
          type="button"
          onClick={() => void makeLink("client")}
          disabled={busy !== null}
          className="team-soft h-10 rounded-full px-4 text-[14.5px] font-bold disabled:opacity-50"
        >
          {copied === "new-client" ? "Link kopiert" : "Link für Auftraggeber"}
        </button>
      </div>
      {links.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1">
          {links.map((l) => (
            <li key={l.token} className="team-row flex flex-wrap items-center gap-2 rounded-[20px] px-2 py-2.5">
              <InfoChip tone="primary" icon={ChipIcon.clock}>
                {l.role === "client" ? "Auftraggeber-Link" : "Mitarbeiter-Link"} bis {dateDe(l.expiresAt)}
              </InfoChip>
              {l.usedBy.length > 0 && (
                <InfoChip tone="live" icon={ChipIcon.check}>
                  {l.usedBy.length}× beigetreten
                </InfoChip>
              )}
              <span className="ml-auto flex gap-2">
                <button type="button" onClick={() => void copy(`/einladung/${l.token}`, l.token)} className="team-soft h-10 rounded-full px-4 text-[14.5px] font-bold">
                  {copied === l.token ? "Kopiert" : "Kopieren"}
                </button>
                <button type="button" onClick={() => void revoke(l.token, l.token)} disabled={busy !== null} className="team-danger h-10 rounded-full px-4 text-[14.5px] font-bold disabled:opacity-50">
                  Zurückziehen
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
