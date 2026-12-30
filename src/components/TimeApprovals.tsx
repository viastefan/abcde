"use client";

import { useEffect, useState } from "react";
import ApprovalDeck from "./ApprovalDeck";
import ApproveDialog, { type ApproveAsk } from "./ApproveDialog";
import Avatar from "./Avatar";
import { usePretty } from "./Protection";
import ShiftReportBox from "./ShiftReportBox";
import type { ShiftReport } from "@/lib/shift-check-report";

/**
 * Offene Zeiten freigeben (neu 16.12.2026). Was passt, geht mit einer Taste.
 * Was die Prüfung bemerkt hat, steht mit Grund daneben und wird einzeln
 * entschieden. Keine Koordinaten, kein Kartenlink: die Entfernung reicht.
 */
export type OpenTime = {
  id: string; userEmail: string; userName: string; startAt: string; endAt?: string; label?: string;
  netMinutes: number; breakMinutes: number; check?: ShiftReport; note?: string; own?: boolean;
};

/** Vor „alle passenden" und „Trotzdem freigeben" (I6, wie am iPhone `ApprovalsView.swift`). */
export function timeAsk(f: ReturnType<typeof usePretty>, rows: OpenTime[], run: () => unknown, anyway = false): ApproveAsk {
  const people = new Set(rows.map((r) => r.userEmail));
  const one = people.size === 1 ? rows[0] : undefined;
  const told = one ? f.t("ok.told", { name: one.userName.split(" ")[0] }) : f.t("ok.allTold");
  const single = rows.length === 1;
  return {
    title: anyway ? f.t("ok.anyway") : single ? f.t("ok.rel1") : f.t("ok.relN", { n: rows.length }),
    name: one?.userName,
    email: one?.userEmail,
    line: anyway ? f.weekday(rows[0].startAt) : undefined,
    rows: [[f.t("ok.work"), f.dur(rows.reduce((a, r) => a + r.netMinutes, 0))]],
    effects: [f.t(single ? "ok.fix1" : "ok.fix"), f.t(single ? "ok.pay1" : "ok.pay"), told],
    warning: anyway ? (rows[0].check?.points || []).filter((p) => p.level === "hinweis").map((p) => f.point(p)) : undefined,
    button: f.t("zf.ok"),
    run,
  };
}

const quiet = "rounded-full bg-paper px-4 py-2 text-[15px] font-semibold disabled:opacity-50";

function Row({ t, busy, decide }: { t: OpenTime; busy: boolean; decide: (ids: string[], how: "freigegeben" | "zurueck", comment?: string) => void }) {
  const f = usePretty();
  const [back, setBack] = useState(false);
  const [why, setWhy] = useState("");
  const look = t.check?.verdict === "ansehen";
  const [ask, setAsk] = useState<ApproveAsk | null>(null);
  const hints = (t.check?.points || []).filter((p) => p.level === "hinweis");
  const time = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  return (
    <li className="rounded-[22px] bg-fill px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[16px] font-semibold">{t.label || f.t("prot.noPlace")}</p>
          <p className="text-[15px] font-medium text-soft">
            {f.weekday(t.startAt)}, {time(t.startAt)}–{t.endAt ? time(t.endAt) : "…"}
            {t.breakMinutes > 0 ? `, ${f.t("zf.break", { n: t.breakMinutes })}` : ""}
          </p>
          {t.note && <p className="mt-1 text-[15px] font-medium text-soft">{f.t("prot.said", { text: t.note })}</p>}
        </div>
        <p className="shrink-0 text-[16px] font-bold tabular-nums">{f.dur(t.netMinutes)}</p>
      </div>
      <ShiftReportBox check={t.check} />
      {back ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder={f.t("zf.why")} aria-label={f.t("zf.why")} className="h-11 min-w-[200px] flex-1 rounded-full bg-paper px-4 text-[16px] font-semibold outline-none placeholder:text-soft" />
          <button type="button" disabled={busy || why.trim().length < 3} onClick={() => decide([t.id], "zurueck", why.trim())} className="rounded-full bg-ink px-5 text-[15px] font-semibold text-paper disabled:opacity-50">{f.t("zf.back")}</button>
          <button type="button" onClick={() => setBack(false)} className={quiet}>{f.t("zf.cancel")}</button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => (look || hints.length ? setAsk(timeAsk(f, [t], () => decide([t.id], "freigegeben"), true)) : decide([t.id], "freigegeben"))} className={quiet}>{f.t(look || hints.length ? "zf.anyway" : "zf.ok")}</button>
          <button type="button" disabled={busy} onClick={() => setBack(true)} className={quiet}>{f.t("zf.back")}</button>
        </div>
      )}
      <ApproveDialog ask={ask} onClose={() => setAsk(null)} />
    </li>
  );
}

export default function TimeApprovals({ times, busy, decide }: { times: OpenTime[]; busy: boolean; decide: (ids: string[], how: "freigegeben" | "zurueck", comment?: string) => Promise<void> | void }) {
  const f = usePretty();
  const [open, setOpen] = useState<string | null>(null);
  // Auf dem Handy der Stapel, sonst die Liste. Beides bleibt erreichbar.
  const [phone, setPhone] = useState(false);
  const [list, setList] = useState(false);
  const [ask, setAsk] = useState<ApproveAsk | null>(null);
  useEffect(() => {
    const q = window.matchMedia("(max-width: 639px)");
    const on = () => setPhone(q.matches);
    on();
    try { setList(localStorage.getItem("zf-liste") === "1"); } catch { /* ohne Speicher gilt der Stapel */ }
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  const flip = () => { setList(!list); try { localStorage.setItem("zf-liste", list ? "0" : "1"); } catch { /* egal */ } };
  const people = new Map<string, OpenTime[]>();
  for (const t of times) people.set(t.userEmail, [...(people.get(t.userEmail) || []), t]);
  if (!people.size) return <p className="mt-3 text-[15px] font-medium text-soft">{f.t("zf.none")}</p>;
  const both = phone && times.some((t) => !t.own);
  const swap = both && <button type="button" onClick={flip} className="mt-1 w-full py-3 text-[15px] font-semibold text-soft">{f.t(list ? "zf.deck" : "zf.list")}</button>;
  if (both && !list) return <><ApprovalDeck times={times} busy={busy} decide={decide} />{swap}</>;
  // Nur bei der ersten Person mit passenden Zeiten ist die Taste blau (I9).
  const main = [...people.entries()].find(([, r]) => !r.some((x) => x.own) && r.some((x) => x.check?.verdict !== "ansehen"))?.[0];
  return (
    <>
    <ul className="mt-5 flex flex-col gap-8">
      {[...people.entries()].map(([email, rows]) => {
        const look = rows.filter((r) => r.check?.verdict === "ansehen");
        const fine = rows.filter((r) => r.check?.verdict !== "ansehen");
        const own = rows.some((r) => r.own);
        return (
          <li key={email}>
            <div className="flex flex-wrap items-center gap-3">
              <Avatar name={rows[0].userName} email={email} size={44} />
              <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-60px)]">
                <p className="truncate text-[18px] font-extrabold tracking-tight">{rows[0].userName}</p>
                <p className="text-[15px] font-medium text-soft">{f.t(rows.length === 1 ? "zf.one" : "zf.many", { n: rows.length })}, {f.dur(rows.reduce((a, r) => a + r.netMinutes, 0))}</p>
              </div>
              {!own && fine.length > 0 && (
                <button type="button" disabled={busy} onClick={() => setAsk(timeAsk(f, fine, () => decide(fine.map((r) => r.id), "freigegeben")))} className={`rounded-full px-5 py-2.5 text-[15px] font-semibold disabled:opacity-50 max-sm:w-full ${email === main ? "bg-ink text-paper" : "bg-fill text-ink"}`}>
                  {f.t(look.length ? "zf.fine" : "zf.all", { n: fine.length })}
                </button>
              )}
            </div>
            {own ? (
              <p className="mt-3 text-[15px] font-medium text-soft">{f.t("zf.own")}</p>
            ) : (
              <>
                {look.length > 0 && <ul className="mt-3 flex flex-col gap-2">{look.map((t) => <Row key={t.id} t={t} busy={busy} decide={decide} />)}</ul>}
                {fine.length > 0 && (
                  <button type="button" aria-expanded={open === email} onClick={() => setOpen(open === email ? null : email)} className="mt-2 py-2 text-[15px] font-semibold text-soft">
                    {f.t(open === email ? "prot.less" : "zf.show", { n: fine.length })}
                  </button>
                )}
                {open === email && <ul className="mt-1 flex flex-col gap-2">{fine.map((t) => <Row key={t.id} t={t} busy={busy} decide={decide} />)}</ul>}
              </>
            )}
          </li>
        );
      })}
    </ul>
    <ApproveDialog ask={ask} onClose={() => setAsk(null)} />
    {swap}
    </>
  );
}
