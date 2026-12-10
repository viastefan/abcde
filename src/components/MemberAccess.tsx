"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Mitarbeiter-Zugang (Bündel 3, Pland-Muster): Der Admin legt den
 * Mitarbeiter mit Name + E-Mail an — das Konto entsteht sofort mit
 * Identifikationsnummer + vorläufigem Passwort, EINE Zugangs-Mail
 * geht raus. Die Zugangsdaten erscheinen hier EINMAL (zum persönlichen
 * Übergeben, solange der Mail-Versand noch aussteht). Pro Mitglied:
 * Zugangs-Status (ausstehend/aktiv) + „Zugang erneut senden".
 */

type MemberInfo = {
  name: string;
  email: string;
  memberRole?: string;
  loginId?: string;
  accessState?: "ausstehend" | "aktiv";
  tempExpiresAt?: string;
};
type Issued = { name: string; email: string; loginId: string; tempPassword: string; expiresAt: string; mailSent: boolean };

const inputCls =
  "min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

function expiryLabel(iso?: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" });
}

export default function MemberAccess() {
  const [hasCompany, setHasCompany] = useState<boolean | null>(null);
  const [members, setMembers] = useState<MemberInfo[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [issued, setIssued] = useState<Issued | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setHasCompany(Boolean(data.company));
    setMembers((data.members || []).filter((m: MemberInfo) => (m.memberRole || "worker") !== "client"));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (hasCompany === null || !hasCompany) return null;

  async function create() {
    if (!name.trim() || !email.trim()) return;
    setBusy(true);
    setNote("");
    setIssued(null);
    const res = await fetch("/api/admin/members", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), email: email.trim() }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) {
      setNote(data.error || "Das hat nicht geklappt.");
      return;
    }
    setIssued({ ...data.member, mailSent: Boolean(data.mailSent) });
    setName("");
    setEmail("");
    void load();
  }

  async function reset(memberEmail: string) {
    setBusy(true);
    setNote("");
    setIssued(null);
    const res = await fetch("/api/admin/members", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "resetAccess", email: memberEmail }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) {
      setNote(data.error || "Das hat nicht geklappt.");
      return;
    }
    setIssued({ ...data.member, mailSent: Boolean(data.mailSent) });
    void load();
  }

  const workers = members.filter((m) => m.loginId || m.accessState);

  return (
    <div className="mt-6 rounded-card p-5 ring-1 ring-line">
      <h3 className="text-base font-semibold tracking-tight">Mitarbeiter-Zugang</h3>
      <p className="mt-1.5 text-[15px] leading-[1.5] text-soft">
        Mitarbeiter hier anlegen — das Konto entsteht sofort. Die Person bekommt eine Mail mit
        Identifikationsnummer und vorläufigem Passwort und vergibt beim ersten Login ihr eigenes Passwort.
        Kein Registrieren, kein Code.
      </p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, z. B. Anna Berger" className={inputCls} aria-label="Name des Mitarbeiters" />
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="E-Mail" inputMode="email" className={inputCls} aria-label="E-Mail des Mitarbeiters" />
        <button
          onClick={create}
          disabled={busy || !name.trim() || !email.trim()}
          className="shrink-0 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
        >
          Mitarbeiter anlegen
        </button>
      </div>
      {note && <p className="mt-2 text-[13px] text-soft">{note}</p>}

      {issued && (
        <div className="mt-4 rounded-2xl bg-primary-faint p-4 ring-1 ring-primary/25">
          <p className="text-[15px] font-semibold tracking-tight">
            Zugang für {issued.name} — {issued.mailSent ? "Mail ist raus." : "Mail-Versand steht noch aus (kein Mail-Schlüssel im Projekt)."}
          </p>
          <p className="mt-1.5 text-[15px] leading-[1.55] text-soft">
            Identifikationsnummer: <span className="font-bold tabular-nums text-ink">{issued.loginId}</span>
            <br />
            Vorläufiges Passwort: <span className="font-bold tabular-nums text-ink">{issued.tempPassword}</span>
            <br />
            Gültig bis {expiryLabel(issued.expiresAt)} · wird nur hier einmal gezeigt
            {!issued.mailSent ? " — gib die Daten der Person bitte persönlich weiter." : "."}
          </p>
        </div>
      )}

      {workers.length > 0 && (
        <ul className="mt-4 flex flex-col">
          {workers.map((m) => (
            <li key={m.email} className="flex flex-wrap items-center justify-between gap-2 border-b border-divider py-3 last:border-0">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold tracking-tight">{m.name}</span>
                <span className="block text-[13px] text-faint">
                  ID {m.loginId} ·{" "}
                  {m.accessState === "ausstehend"
                    ? `Zugang ausstehend${m.tempExpiresAt ? ` · vorläufiges Passwort bis ${expiryLabel(m.tempExpiresAt)}` : ""}`
                    : "Aktiv — eigenes Passwort vergeben"}
                </span>
              </span>
              <button
                onClick={() => void reset(m.email)}
                disabled={busy}
                className="shrink-0 rounded-full bg-white px-4 py-2 text-[13px] font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
              >
                Zugang erneut senden
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
