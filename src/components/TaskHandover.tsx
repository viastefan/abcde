"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { taskStage, type Task } from "@/lib/types";
import { photoMissing } from "@/lib/task-photo";
import { downscale } from "@/lib/photo";

/**
 * Abgabe und Abnahme (26.12.2026): die Person gibt ab, die Leitung nimmt mit Sternen ab oder gibt mit Grund zurück.
 * Gleiche Schritte und Worte wie in der iPhone-App (TaskTimeline und TaskReviewPanel).
 */
export function TaskHandover({ task, isLead, isMine, open, busy, fresh, told, onFinish, send, time }: {
  task: Task; isLead: boolean; isMine: boolean; open: number; busy: boolean; fresh: boolean; told: boolean;
  onFinish: (photo?: string) => Promise<void> | void; send: (body: Record<string, unknown>) => Promise<boolean>; time: (iso: string) => string;
}) {
  const { t } = useT();
  const stage = taskStage(task);
  const review = task.review;
  const [ask, setAsk] = useState<"" | "finish" | "withdraw" | "back">("");
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const seen = useRef("");
  /** Foto-Pflicht: „Abgeben" öffnet gleich die Kamera, das Bild geht mit der Abgabe raus. */
  const cam = useRef<HTMLInputElement>(null);
  const needs = !isLead && photoMissing(task);

  // Öffnet die Leitung eine abgegebene Aufgabe, erfährt die Person „gesehen".
  useEffect(() => {
    if (!isLead || isMine || stage !== "wartet" || task.seenAt || seen.current === task.finishedAt) return;
    seen.current = task.finishedAt || "";
    void send({ action: "seen" });
  }, [isLead, isMine, stage, task.seenAt, task.finishedAt, send]);

  async function act(body: Record<string, unknown>) {
    if (await send(body)) { setAsk(""); setStars(0); setText(""); setAreas([]); }
  }
  const first = (n?: string) => (n || "").split(/[\s@]/)[0];

  if (stage === "abgenommen" && review) {
    return (
      <section className="th" data-done role="status">
        <b className="th-t">{t("fin.accepted")}</b>
        <span className="th-s">{t("fin.by", { name: first(review.by), time: time(review.at) })}</span>
        {review.stars ? <Stars value={review.stars} label={t("fin.stars", { n: review.stars })} /> : null}
        {review.points ? <span className="th-p">{t("fin.points", { n: review.points })}</span> : null}
        {review.text && <p className="th-q">{review.text}</p>}
      </section>
    );
  }

  if (stage === "wartet") {
    return (
      <section className="th" role="status">
        <b className="th-t">{t(fresh ? "fin.great" : "fin.waiting")}</b>
        <ol className="th-l">
          <li data-on>{t("fin.sentAt", { time: time(task.finishedAt!) })}</li>
          <li data-on={task.seenAt || told || !fresh ? "" : undefined}>{task.seenAt ? t("fin.seenBy", { name: first(task.seenBy), time: time(task.seenAt) }) : t("fin.arrived")}</li>
          <li data-now>{t("fin.review")}</li>
        </ol>
        {isLead ? (
          ask === "back" ? (
            <div className="th-f">
              <b>{t("fin.missing")}</b>
              <div className="th-a">
                {task.areas.map((a) => (
                  <button key={a.id} type="button" aria-pressed={areas.includes(a.id)} onClick={() => setAreas((l) => (l.includes(a.id) ? l.filter((x) => x !== a.id) : [...l, a.id]))}>{a.label}</button>
                ))}
              </div>
              <textarea rows={2} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("fin.missingHint")} aria-label={t("fin.missing")} />
              {text.trim() && <button type="button" className="td-finish press" disabled={busy} onClick={() => void act({ action: "review", decision: "back", text, areaIds: areas })}>{t("fin.back")}</button>}
              <button type="button" className="th-k" onClick={() => setAsk("")}>{t("fin.accept2")}</button>
            </div>
          ) : (
            <div className="th-f">
              <b>{t("fin.how")}</b>
              <Stars value={stars} label={t("fin.stars", { n: stars })} onPick={setStars} pick={(n) => t("fin.stars", { n })} />
              {stars > 0 && <textarea rows={2} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("fin.feedback")} aria-label={t("fin.feedback")} />}
              {stars > 0 && <button type="button" className="td-finish press" disabled={busy} onClick={() => void act({ action: "review", decision: "ok", stars, text })}>{t("fin.accept")}</button>}
              <button type="button" className="th-k" onClick={() => setAsk("back")}>{t("fin.notGood")}</button>
            </div>
          )
        ) : ask === "withdraw" ? (
          <Ask title={t("fin.takeAsk")} text={t("fin.takeText")} yes={t("fin.take")} no={t("fin.cancel")} busy={busy} onYes={() => void act({ action: "withdraw" })} onNo={() => setAsk("")} />
        ) : (
          <button type="button" className="th-k" onClick={() => setAsk("withdraw")}>{t("fin.take")}</button>
        )}
      </section>
    );
  }

  return (
    <section className="th" data-bare={review?.state === "zurueck" || ask ? undefined : ""}>
      {review?.state === "zurueck" && (
        <div role="status">
          <b className="th-t">{t("fin.again")}</b>
          <span className="th-s">{t("fin.by", { name: first(review.by), time: time(review.at) })}</span>
          {review.text && <p className="th-q">{review.text}</p>}
        </div>
      )}
      {ask === "finish" ? (
        <Ask title={t("fin.giveAsk")} text={[open > 0 ? t("fin.openText", { n: open }) : "", t(isLead ? "fin.giveLead" : "fin.giveText")].filter(Boolean).join(" ")} yes={t(open > 0 ? "fin.allGive" : "fin.give")} no={t("fin.cancel")} busy={busy} onYes={() => { setAsk(""); void onFinish(); }} onNo={() => setAsk("")} />
      ) : (
        <>
        {task.needsPhoto && <p className="th-foto">{t(photoMissing(task) ? "fin.needPhoto" : "fin.hasPhoto")}</p>}
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void downscale(f, 1600).then((p) => onFinish(p)).catch(() => undefined); }} />
        <button type="button" className="td-finish press" disabled={busy} onClick={() => (needs ? cam.current?.click() : setAsk("finish"))}>
          {busy ? t("task.sending") : needs ? t("fin.shoot") : open === 0 ? t("fin.give") : t("fin.all", { n: open })}
        </button>
        {isLead && <button type="button" className="th-k" disabled={busy} onClick={() => void send({ action: "update", needsPhoto: !task.needsPhoto })}>{t(task.needsPhoto ? "fin.noPhoto" : "fin.askPhoto")}</button>}
        </>
      )}
    </section>
  );
}

function Ask({ title, text, yes, no, busy, onYes, onNo }: { title: string; text: string; yes: string; no: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <div className="th-f" role="alertdialog" aria-label={title}>
      <b>{title}</b>
      <p className="th-s">{text}</p>
      <button type="button" className="td-finish press" disabled={busy} onClick={onYes} autoFocus>{yes}</button>
      <button type="button" className="th-k" onClick={onNo}>{no}</button>
    </div>
  );
}

function Stars({ value, label, onPick, pick }: { value: number; label: string; onPick?: (n: number) => void; pick?: (n: number) => string }) {
  const star = (n: number) => (
    <svg width={onPick ? 34 : 22} height={onPick ? 34 : 22} viewBox="0 0 24 24" aria-hidden data-on={n <= value || undefined}>
      <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9L12 2.8Z" />
    </svg>
  );
  if (!onPick) return <span className="th-stars" role="img" aria-label={label}>{[1, 2, 3, 4, 5].map((n) => <span key={n}>{star(n)}</span>)}</span>;
  return <div className="th-stars" role="group">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={pick?.(n)} aria-pressed={n === value} onClick={() => onPick(n)}>{star(n)}</button>)}</div>;
}
