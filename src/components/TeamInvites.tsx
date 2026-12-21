"use client";

import { WordLoader } from "./Logo";
import { useCallback, useEffect, useState } from "react";
import { INVITE_EVENT, INVITES_CHANGED_EVENT } from "./InviteSheet";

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

/** Alle Einzelheiten einer Einladung: kommt beim Aufklappen vom Server. */
type Detail = {
  by?: string; via: "konto" | "link"; createdAt: string; lastSentAt?: string; mailSent?: boolean; expiresAt?: string; phone?: string; startDate?: string; weeklyHours?: number;
  steps?: { at: string; kind: "created" | "resent"; by: string; mailSent: boolean }[];
};

function stamp(iso: string): string {
  return `${new Date(iso).toLocaleString("de-DE", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" })} Uhr`;
}

function InviteDetail({ email, version }: { email: string; version: string }) {
  const [d, setD] = useState<Detail | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let off = false;
    void fetch(`/api/admin/invitations?email=${encodeURIComponent(email)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((j) => {
        if (off) return;
        if (j?.invitation) setD(j.invitation);
        else setFailed(true);
      });
    return () => { off = true; };
  }, [email, version]);
  if (failed) return <p className="tp-facts-wait">Einzelheiten gerade nicht verfügbar.</p>;
  if (!d) return <WordLoader />;
  const facts: [string, string][] = [
    ["E-Mail", email],
    ["Worüber", d.via === "konto" ? "E-Mail, Anmeldung mit Code" : "E-Mail mit Einladungslink"],
    ...(d.by ? [["Eingeladen von", d.by] as [string, string]] : []),
    ["Eingeladen am", stamp(d.createdAt)],
    ...(d.lastSentAt && Math.abs(Date.parse(d.lastSentAt) - Date.parse(d.createdAt)) > 60_000 ? [["Zuletzt gesendet", stamp(d.lastSentAt)] as [string, string]] : []),
    ...(d.mailSent === undefined ? [] : [["Mail", d.mailSent ? "Verschickt" : "Nicht verschickt"] as [string, string]]),
    ...(d.expiresAt ? [["Link gültig bis", stamp(d.expiresAt)] as [string, string]] : []),
    ...(d.phone ? [["Telefon", d.phone] as [string, string]] : []),
    ...(d.weeklyHours ? [["Wochenstunden", String(d.weeklyHours).replace(".", ",")] as [string, string]] : []),
  ];
  return (
    <div className="tp-facts">
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {(d.steps?.length || 0) > 1 && (
        <ol>{d.steps!.map((s) => <li key={s.at}><b>{s.kind === "created" ? "Eingeladen" : "Erneut gesendet"}</b> {stamp(s.at)} · {s.by}{s.mailSent ? "" : " · Mail nicht verschickt"}</li>)}</ol>
      )}
    </div>
  );
}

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
  const [openKey, setOpenKey] = useState<string | null>(null);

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
    const on = () => void load();
    window.addEventListener(INVITES_CHANGED_EVENT, on);
    return () => window.removeEventListener(INVITES_CHANGED_EVENT, on);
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

  const stateWord = (r: Row) =>
    r.state === "angenommen" ? "Angenommen" : r.state === "offen" ? (r.account ? "Noch nicht angemeldet" : r.mailSent === false ? "Nicht verschickt" : `Gesendet ${r.at ? dateDe(r.at) : ""}`.trim()) : "Abgelaufen";
  const items = [
    ...shown.map((r) => ({
      key: r.key,
      title: r.name || r.email,
      sub: `${r.role === "client" ? "Auftraggeber" : "Mitarbeiter"} · ${stateWord(r)}`,
      tone: r.state === "angenommen" ? "ok" : r.state === "offen" ? "open" : "old",
      row: r as Row | null,
      link: null as Invite | null,
    })),
    ...links.map((l) => ({
      key: l.token,
      title: l.role === "client" ? "Link für Auftraggeber" : "Link für Mitarbeiter",
      sub: `bis ${dateDe(l.expiresAt)}${l.usedBy.length ? ` · ${l.usedBy.length}× beigetreten` : ""}`,
      tone: "open",
      row: null as Row | null,
      link: l as Invite | null,
    })),
  ];

  return (
    <section id="team-einladen" className="tp-card mt-4 scroll-mt-24" aria-label="Einladungen">
      <div className="tp-head">
        <h3 className="tp-title">Einladungen</h3>
        <button type="button" onClick={() => window.dispatchEvent(new Event(INVITE_EVENT))} className="tp-add">
          Einladen
        </button>
      </div>

      {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
      {result && (
        <p className="tp-note" role="status">
          {result.sent ? `Einladung an ${result.email} ist raus.` : `Mail an ${result.email} nicht verschickt.`}
          {!result.sent && result.path && (
            <button type="button" onClick={() => void copy(result.path, "result")} className="tp-link">
              {copied === "result" ? "Kopiert" : "Link kopieren"}
            </button>
          )}
        </p>
      )}

      {items.length === 0 ? (
        <p className="tp-empty">Noch keine offenen Einladungen.</p>
      ) : (
        <ul className="tp-list">
          {items.map((it) => {
            const open = openKey === it.key;
            const token = it.row?.token || it.link?.token;
            return (
              <li key={it.key}>
                <button type="button" className={`tp-row ${it.tone === "open" ? "tp-wait" : ""}`} aria-expanded={open} onClick={() => setOpenKey(open ? null : it.key)}>
                  <span className={`tp-dot is-${it.tone}`} aria-hidden />
                  <span className="tp-text">
                    <span className="tp-name">{it.title}</span>
                    <span className="tp-sub">{it.sub}</span>
                  </span>
                  <svg className={`tp-chev ${open ? "is-open" : ""}`} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
                {open && it.row && (it.row.state === "offen" || it.row.state === "abgelaufen") && <InviteDetail email={it.row.email} version={`${it.row.at}-${result?.email === it.row.email}-${busy === it.key}`} />}
                {open && (
                  <div className="tp-actions">
                    {it.row && (it.row.state === "offen" || it.row.state === "abgelaufen") && (
                      <button type="button" onClick={() => void resend(it.row!)} disabled={busy !== null} className="team-soft">
                        {busy === it.key ? "Sende …" : "Erneut senden"}
                      </button>
                    )}
                    {token && (
                      <button type="button" onClick={() => void copy(`/einladung/${token}`, it.key)} className="team-soft">
                        {copied === it.key ? "Kopiert" : "Link kopieren"}
                      </button>
                    )}
                    {token && (it.link || it.row?.state === "offen") && (
                      <button type="button" onClick={() => void revoke(token, it.key)} disabled={busy !== null} className="team-danger">
                        Zurückziehen
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
