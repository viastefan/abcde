"use client";

/**
 * Vor jeder Zustimmung ein ruhiges Blatt mit der Sache selbst (I6, wie `Design/ApproveSheet.swift` am iPhone):
 * wer und was, die Fakten, was die Zustimmung auslöst. Die Tasten stehen unten.
 */
import { useState } from "react";
import Avatar from "./Avatar";
import Sheet from "./Sheet";
import { useT } from "@/lib/i18n/client";

export type ApproveAsk = {
  /** Frage als Titel, z. B. „Urlaub genehmigen?". */
  title: string;
  name?: string;
  email?: string;
  line?: string;
  rows?: [string, string][];
  /** Was danach passiert, je Zeile ein Satz. Nur was der Server wirklich tut. */
  effects?: string[];
  /** Was man vorher wissen muss (in zartem Rot). */
  warning?: string[];
  button?: string;
  run: () => unknown;
};

export default function ApproveDialog({ ask, onClose }: { ask: ApproveAsk | null; onClose: () => void }) {
  const { t } = useT();
  // Beim Schließen bleibt der Inhalt stehen, bis das Blatt weg ist.
  const [last, setLast] = useState(ask);
  if (ask && ask !== last) setLast(ask);
  const a = ask || last;
  return (
    <Sheet open={Boolean(ask)} onClose={onClose} label={a?.title || t("sd.approve")}>
      {a && (
        <div className="flex flex-col gap-5 pb-4 pt-1">
          <h3 className="pr-12 text-[24px] font-extrabold leading-tight tracking-tight">{a.title}</h3>
          {a.name ? (
            <div className="flex items-center gap-3">
              <Avatar name={a.name} email={a.email} size={48} noMenu />
              <div className="min-w-0">
                <p className="truncate text-[16px] font-bold">{a.name}</p>
                {a.line && <p className="text-[14px] font-medium text-soft">{a.line}</p>}
              </div>
            </div>
          ) : a.line ? <p className="text-[16px] font-medium text-soft">{a.line}</p> : null}
          {a.rows && a.rows.length > 0 && (
            <dl className="flex flex-col gap-3 rounded-[18px] bg-fill p-4 text-[15px]">
              {a.rows.map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-4">
                  <dt className="font-medium text-soft">{k}</dt>
                  <dd className="text-right font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {a.effects && a.effects.length > 0 && (
            <div>
              <p className="text-[15px] font-semibold text-soft">{t("ok.after")}</p>
              <ol className="mt-3 flex flex-col gap-3">
                {a.effects.map((e, i) => (
                  <li key={e} className="flex items-start gap-3">
                    <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-[9px] bg-[#4b9bf0]/15 text-[14px] font-bold tabular-nums text-[var(--color-link)]" aria-hidden>{i + 1}</span>
                    <span className="pt-0.5 text-[16px] leading-snug">{e}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {a.warning && a.warning.length > 0 && (
            <div className="rounded-2xl bg-danger/10 px-4 py-3 text-[15px] font-semibold text-danger">
              {a.warning.map((w) => <p key={w}>{w}</p>)}
            </div>
          )}
          <div className="flex gap-2.5">
            <button type="button" onClick={onClose} className="h-12 flex-1 rounded-full bg-fill text-[16px] font-semibold">{t("common.cancel")}</button>
            <button type="button" onClick={() => { onClose(); void a.run(); }} className="h-12 flex-1 rounded-full bg-primary px-5 text-[16px] font-bold text-white transition active:scale-[0.98]">{a.button || t("sd.approve")}</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** Vor dem Genehmigen einer Abwesenheit: die Sätze beschreiben, was `api/absences` („decide") wirklich tut. */
export function absenceAsk(
  t: (key: string, vars?: Record<string, string | number>) => string,
  locale: string,
  a: { kind: string; from: string; to: string; userName: string; userEmail: string; note?: string },
  me: string,
  run: () => unknown,
): ApproveAsk {
  const mine = a.userEmail.toLowerCase() === me.toLowerCase();
  const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  const count = Math.round((Date.parse(`${a.to}T12:00:00`) - Date.parse(`${a.from}T12:00:00`)) / 864e5) + 1;
  const kind = t(`absence.kind.${a.kind}`);
  const rows: [string, string][] = [[t("ok.kind"), kind], [t("ok.span"), a.from === a.to ? day(a.from) : `${day(a.from)} – ${day(a.to)}`]];
  if (count > 0) rows.push([t("ok.days"), count === 1 ? t("ok.day1") : t("ok.dayN", { n: count })]);
  if (a.note) rows.push([t("ok.note"), a.note]);
  const effects = [t("ok.cal"), t(a.kind === "krank" ? "ok.sick" : "ok.drop")];
  if (!mine) effects.push(t("ok.told", { name: a.userName.split(" ")[0] }));
  return { title: t("ok.absTitle", { kind }), name: mine ? t("absence.me") : a.userName, email: a.userEmail, rows, effects, run };
}
