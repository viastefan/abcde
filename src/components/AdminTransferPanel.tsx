"use client";

import { useEffect, useState } from "react";
import Avatar from "./Avatar";

/**
 * Admin-Übernahme (Stefan, 13.12.2026): „Bei Admin-Wechsel aber selben
 * Account weiterführen.“ Der Inhaber wählt eine Person aus dem Team,
 * tippt zur Sicherheit den Firmennamen und übergibt. Firma, Daten,
 * Objekte und Tarif bleiben; er selbst bleibt mit seinem Konto im Team.
 */

type Member = { name: string; email: string; memberRole: string; avatarUrl?: string };

export default function AdminTransferPanel({ className = "" }: { className?: string }) {
  const [company, setCompany] = useState<{ name: string; ownerEmail: string } | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [pick, setPick] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/company", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (!live) return;
        if (!d.company || !d.isOwner) {
          setMembers([]);
          return;
        }
        setCompany({ name: d.company.name, ownerEmail: d.company.ownerEmail });
        setMembers(
          (d.members as Member[]).filter(
            (m) => m.email.toLowerCase() !== d.company.ownerEmail && m.memberRole !== "client",
          ),
        );
      })
      .catch(() => live && setMembers([]));
    return () => {
      live = false;
    };
  }, []);

  const chosen = members?.find((m) => m.email === pick);
  const ready = !!chosen && !!company && confirm.trim().toLowerCase() === company.name.trim().toLowerCase();

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setErr("");
    const res = await fetch("/api/company/transfer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: pick, confirmName: confirm }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) {
      setErr(data.error || "Das hat nicht geklappt. Bitte noch einmal versuchen.");
      return;
    }
    setDone(data.newOwner?.name || chosen?.name || "");
    window.setTimeout(() => window.location.reload(), 1800);
  };

  if (members === null) return <p className={`${className} text-[15px] font-semibold text-soft`}>Team wird geladen …</p>;

  if (done !== null) {
    return (
      <div className={className}>
        <p className="text-[19px] font-extrabold text-ink">{done} ist jetzt Admin.</p>
        <p className="mt-1.5 text-[15px] font-semibold text-soft">Du bleibst mit deinem Konto im Team. Die App lädt neu.</p>
      </div>
    );
  }

  if (!company) {
    return <p className={`${className} text-[15px] font-semibold text-soft`}>Die Admin-Rolle übergibt der Inhaber der Firma.</p>;
  }

  return (
    <div className={className}>
      <p className="text-[15px] font-semibold leading-snug text-soft">
        Gib die Admin-Rolle von {company.name} an jemanden aus deinem Team. Firma, Objekte, Zeiten, Tarif und alle Daten
        bleiben, wie sie sind. Du bleibst mit deinem Konto als Mitarbeiter dabei.
      </p>

      {members.length === 0 ? (
        <p className="mt-6 text-[15px] font-semibold text-soft">Lade zuerst jemanden ins Team ein, dann kannst du übergeben.</p>
      ) : (
        <>
          <ul className="mt-6 space-y-1.5" role="radiogroup" aria-label="Neuer Admin">
            {members.map((m) => {
              const on = m.email === pick;
              return (
                <li key={m.email}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setPick(m.email)}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${on ? "bg-primary-faint" : "hover:bg-ink/5"}`}
                  >
                    <Avatar name={m.name} email={m.email} avatarUrl={m.avatarUrl} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-bold text-ink">{m.name}</span>
                      <span className="block truncate text-[14px] font-semibold text-soft">{m.email}</span>
                    </span>
                    <span
                      aria-hidden
                      className={`grid h-6 w-6 place-items-center rounded-full ${on ? "bg-primary text-white" : "shadow-[inset_0_0_0_2px_rgba(120,110,95,.35)]"}`}
                    >
                      {on && (
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                          <path d="M2.5 6.2 5 8.6 9.6 3.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {chosen && (
            <div className="mt-6">
              <label htmlFor="transfer-confirm" className="block text-[15px] font-semibold text-soft">
                Zur Sicherheit: Tippe „{company.name}“ ein.
              </label>
              <input
                id="transfer-confirm"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="off"
                className="mt-2 h-11 w-full rounded-2xl bg-ink/5 px-4 text-[16px] font-semibold text-ink outline-none placeholder:text-faint focus:bg-ink/[.07]"
                placeholder={company.name}
              />
              {err && <p className="mt-2 text-[15px] font-semibold text-danger">{err}</p>}
              <button
                type="button"
                disabled={!ready || busy}
                onClick={submit}
                className="mt-4 h-11 w-full rounded-full bg-ink text-[16px] font-bold text-paper transition-opacity disabled:opacity-40"
              >
                {busy ? "Wird übergeben …" : `Admin an ${chosen.name.split(" ")[0]} übergeben`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
