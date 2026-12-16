"use client";

import { useCallback, useEffect, useState } from "react";
import Sheet from "./Sheet";
import { useT } from "@/lib/i18n/client";
import type { ChatReport } from "@/lib/chat-safety";

/** Melden, Blockieren, Regeln im Chat (lib/chat-safety, iOS: ChatSafety.swift). */
export type Safety = { blocked: { email: string; name: string }[]; rules: boolean; reports: Omit<ChatReport, "companyId" | "convoKey">[] };
const EVENT = "schifta:chat-safety";
const REASONS = ["beleidigung", "belaestigung", "bedrohung", "unpassend", "anderes"];

export function useSafety() {
  const [s, setS] = useState<Safety | null>(null);
  const load = useCallback(async () => {
    const r = await fetch("/api/chat/safety", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setS(await r.json());
  }, []);
  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [load]);
  return s;
}

export async function safetyPost(body: Record<string, unknown>): Promise<{ error?: string; support?: boolean }> {
  const r = await fetch("/api/chat/safety", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  window.dispatchEvent(new Event(EVENT));
  window.dispatchEvent(new Event("schifta:chat-sent"));
  return r?.ok ? d : { error: d.error || "Das hat nicht geklappt." };
}

const main = "w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper disabled:opacity-50";

/** Vor der ersten Nachricht: was im Chat gilt. */
export function ChatRules({ onDone }: { onDone: () => void }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  return (
    <div className="rounded-[26px] bg-fill p-5">
      <p className="text-[18px] font-extrabold tracking-tight">{t("cs.rulesTitle")}</p>
      <p className="mt-1.5 text-[15px] font-medium text-soft">{t("cs.rulesText")}</p>
      <button type="button" disabled={busy} onClick={() => { setBusy(true); void safetyPost({ action: "rules" }).then(() => { setBusy(false); onDone(); }); }} className={`mt-4 ${main}`}>{t("cs.rulesOk")}</button>
    </div>
  );
}

export function ReportSheet({ target, onClose }: { target: { with: string; messageId: string; email: string; name: string; text: string } | null; onClose: () => void }) {
  const { t } = useT();
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [block, setBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<"" | "lead" | "support">("");
  useEffect(() => { setReason(""); setNote(""); setBlock(false); setError(""); setDone(""); }, [target]);
  const send = async () => {
    if (!target) return;
    setBusy(true);
    const r = await safetyPost({ action: "report", with: target.with, messageId: target.messageId, reason, note });
    if (!r.error && block) await safetyPost({ action: "block", email: target.email });
    setBusy(false);
    if (r.error) setError(r.error); else setDone(r.support ? "support" : "lead");
  };
  return (
    <Sheet open={!!target} onClose={onClose} label={t("cs.report")}>
      {target && (done ? (
        <div className="pb-4">
          <p className="pr-12 text-[22px] font-extrabold leading-tight tracking-tight">{t("cs.thanks")}</p>
          <p className="mt-2 text-[16px] font-medium text-soft">{t(done === "support" ? "cs.sentSupport" : "cs.sentLead")}</p>
          <button type="button" onClick={onClose} className={`mt-6 ${main}`}>{t("prot.done")}</button>
        </div>
      ) : (
        <div className="pb-4">
          <p className="pr-12 text-[22px] font-extrabold leading-tight tracking-tight">{t("cs.report")}</p>
          <p className="mt-3 rounded-[22px] bg-fill px-5 py-4 text-[15px] font-medium"><b>{target.name}</b><br />{target.text}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={`rounded-full px-4 py-2 text-[15px] font-semibold ${reason === r ? "bg-ink text-paper" : "bg-fill text-ink"}`}>{t(`cs.r.${r}`)}</button>)}
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("cs.note")} aria-label={t("cs.note")} className="mt-3 h-12 w-full rounded-full bg-fill px-5 text-[16px] font-semibold outline-none placeholder:text-soft" />
          <label className="mt-4 flex items-center gap-3 text-[15px] font-semibold"><input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} className="h-5 w-5 accent-current" />{t("cs.alsoBlock", { name: target.name.split(" ")[0] })}</label>
          {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
          <button type="button" disabled={busy || !reason} onClick={() => void send()} className={`mt-5 ${main}`}>{t("cs.send")}</button>
          <p className="mt-3 text-[14px] font-medium text-soft">{t("cs.who")}</p>
        </div>
      ))}
    </Sheet>
  );
}

/** Über der Gesprächsliste: offene Meldungen (nur Leitung). */
export function OpenReports({ s }: { s: Safety | null }) {
  const { t } = useT();
  const open = (s?.reports || []).filter((r) => r.status === "offen");
  const [error, setError] = useState("");
  if (!open.length) return null;
  const decide = (id: string, remove: boolean) => void safetyPost({ action: "decide", id, remove }).then((r) => setError(r.error || ""));
  return (
    <>
      <h3>{t("cs.open")}</h3>
      <ul className="flex flex-col gap-2">
        {open.map((r) => (
          <li key={r.id} className="rounded-[24px] bg-fill p-4">
            <p className="text-[15px] font-semibold">{r.fromName}: {t(`cs.r.${r.reason}`)}</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-[15px] font-medium">{r.text}</p>
            <p className="mt-1 text-[14px] font-medium text-soft">{t("cs.by", { name: r.byName })}{r.note ? `: ${r.note}` : ""}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => decide(r.id, true)} className="rounded-full bg-ink px-4 py-2 text-[15px] font-semibold text-paper">{t("cs.remove")}</button>
              <button type="button" onClick={() => decide(r.id, false)} className="rounded-full bg-paper px-4 py-2 text-[15px] font-semibold">{t("cs.keep")}</button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-[15px] font-semibold text-danger">{error}</p>}
    </>
  );
}

export function BlockedList({ s }: { s: Safety | null }) {
  const { t } = useT();
  if (!s?.blocked.length) return null;
  return (
    <>
      <h3>{t("cs.blocked")}</h3>
      <ul>
        {s.blocked.map((b) => (
          <li key={b.email} className="flex items-center justify-between gap-3 px-3.5 py-2 text-[16px] font-semibold">
            <span className="min-w-0 truncate">{b.name}</span>
            <button type="button" onClick={() => void safetyPost({ action: "unblock", email: b.email })} className="rounded-full bg-fill px-4 py-2 text-[15px] font-semibold">{t("cs.unblock")}</button>
          </li>
        ))}
      </ul>
    </>
  );
}
