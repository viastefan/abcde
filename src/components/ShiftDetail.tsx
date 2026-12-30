"use client";

/**
 * Schicht im Detail (Stefan, 15.12.2026): öffnet sich überall gleich, vom
 * Kalender, von der Heute-Karte, aus dem Eingang und aus der Suche. Oben Bild
 * und Objekt, dann wann, für wen, was zu tun ist und wer dabei ist. Darunter
 * direkt handeln: krank melden, absagen, verschieben, nachfragen.
 * Daten: /api/schedule/detail, Aktionen: /api/schedule/request.
 * Öffnen: Event „schifta:shift-detail" mit { id, email? } oder { shiftId }.
 */
import PlaceCover, { placeQuery } from "./PlaceCover";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import ApproveDialog, { type ApproveAsk } from "./ApproveDialog";
import { useSiteLook } from "@/lib/site-look";
import { breakMsTotal, formatDuration, netMs, type ScheduleEntry, type Shift } from "@/lib/types";
import Avatar from "./Avatar";
import GoogleMap from "./GoogleMap";
import ObjectIcon from "./ObjectIcon";
import { StoryCapture, StoryTimeline } from "./SessionStory";
import OnSite from "./OnSite";
import RoomsPanel from "./RoomsPanel";
import Sheet from "./Sheet";
import { DateInput, TimeInput } from "./TimeField";

export const SHIFT_DETAIL_EVENT = "schifta:shift-detail";
/** Zeichen je Hinweis, wie auf dem iPhone (Stefan, 26.12.2026, 20:35). */
const HINT_MARK: Record<string, string> = {
  access: "M15.5 3.5a5 5 0 0 0-4.8 6.4L3.5 17v3.5H7V18h2.5v-2.5H12l1.6-1.6a5 5 0 1 0 1.9-10.4ZM16.8 7.2h.01",
  materials: "M4 8l8-4 8 4v8l-8 4-8-4V8ZM4 8l8 4 8-4M12 12v8",
  alarmHint: "M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10ZM10 20a2.2 2.2 0 0 0 4 0",
  todo: "M12 4.5v9M12 18.5h.01",
  parking: "M8.5 20V4.5H13a4.5 4.5 0 0 1 0 9H8.5",
  onSite: "M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
};
type Ref = { id?: string; email?: string; shiftId?: string };
type Detail = {
  entry: ScheduleEntry | null;
  person: { name: string; email: string; avatarUrl?: string; me: boolean };
  employer: { id: string; name: string; logoUrl?: string; own: boolean; contact: { name: string; email: string; avatarUrl?: string } | null } | null;
  severalEmployers: boolean;
  site: { id?: string; name: string; address?: string; lat?: number; lng?: number; imageUrl?: string; color?: string } | null;
  hints: Record<"access" | "alarmHint" | "materials" | "todo" | "parking" | "onSite", string | null> | null;
  tasks: { id: string; title: string; done: number; total: number; complete: boolean; areas: { label: string; done: boolean }[] }[];
  crew: { name: string; email: string; avatarUrl?: string; startTime: string; endTime?: string; admin: boolean }[];
  shift: Shift | null;
  absence: { id: string; kind: string; status: string; from: string; to: string } | null;
  planned: boolean;
  canDecide: boolean;
};
type Act = "krank" | "absage" | "verschieben" | "frage";

const ACTS: { id: Act; icon: string; tone: string }[] = [
  { id: "krank", icon: "krank", tone: "#4b9bf0" },
  { id: "absage", icon: "sanduhr", tone: "#5aa3f1" },
  { id: "verschieben", icon: "kalender", tone: "#61a7f2" },
  { id: "frage", icon: "chat", tone: "#737066" },
];

const hm = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function ShiftDetailHost() {
  const [ref, setRef] = useState<Ref | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = (e: Event) => {
      setRef((e as CustomEvent<Ref>).detail || null);
      setOpen(true);
    };
    window.addEventListener(SHIFT_DETAIL_EVENT, on);
    return () => window.removeEventListener(SHIFT_DETAIL_EVENT, on);
  }, []);
  return <ShiftDetailSheet target={ref} open={open} onClose={() => setOpen(false)} />;
}

function ShiftDetailSheet({ target, open, onClose }: { target: Ref | null; open: boolean; onClose: () => void }) {
  const { t, locale } = useT();
  const [ask, setAsk] = useState<ApproveAsk | null>(null);
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<Act | null>(null);
  const [note, setNote] = useState("");
  const [until, setUntil] = useState("");
  const [date, setDate] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [gone, setGone] = useState(false);
  const look = useSiteLook(d?.site?.name);
  // t ist je Render neu und darf das Laden nicht wieder anstoßen.
  const tRef = useRef(t);
  tRef.current = t;

  const load = useCallback(async () => {
    if (!target) return;
    const q = target.shiftId ? `shiftId=${encodeURIComponent(target.shiftId)}` : `id=${encodeURIComponent(target.id || "")}${target.email ? `&email=${encodeURIComponent(target.email)}` : ""}`;
    const res = await fetch(`/api/schedule/detail?${q}`, { cache: "no-store" }).catch(() => null);
    const data = await res?.json().catch(() => null);
    if (res?.ok && data) setD(data as Detail);
    else setError(data?.error || tRef.current("sd.failed"));
  }, [target]);

  useEffect(() => {
    if (!open || !target) return;
    setD(null);
    setError("");
    setView(null);
    setDone("");
    setGone(false);
    setNote("");
    void load();
  }, [open, target, load]);

  const e = d?.entry || null;
  const dayOf = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  const range = (x: { startTime: string; endTime?: string }) => t("shift.clock", { time: `${x.startTime}${x.endTime ? `–${x.endTime}` : ""}` });

  function start(a: Act) {
    setError("");
    setDone("");
    setNote("");
    if (e) {
      setUntil(e.date);
      setDate(e.date);
      setFrom(e.startTime);
      setTo(e.endTime || "");
    }
    setView(a);
  }

  async function send(method: "POST" | "PATCH", payload: Record<string, unknown>) {
    if (!e || busy) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/schedule/request", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: e.id, ...payload }) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError(data?.error || t("sd.failed"));
      return;
    }
    setDone(data?.message || t("sd.saved"));
    setView(null);
    window.dispatchEvent(new Event("schifta:schedule-changed"));
    window.dispatchEvent(new Event("schifta:live-tick"));
    if (data?.deleted) setGone(true);
    else void load();
  }

  // Nello hat mich als Ersatz eingeteilt, aber es passt nicht: der Nächste rückt nach.
  async function cannot() {
    if (!e?.autopilot || busy) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/autopilot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cannot", event: e.autopilot.event, move: e.autopilot.move }) }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(data?.error || t("sd.failed"));
    setDone(data.next ? t("ap.cannotNext", { name: data.next }) : t("ap.cannotDone"));
    setGone(true);
    window.dispatchEvent(new Event("schifta:schedule-changed"));
  }

  const name = d?.site?.name || "";
  const past = e ? e.date < todayKey() : true;
  const live = d?.shift && d.shift.status !== "done" ? d.shift : null;
  const req = e?.request;
  const hints = d?.hints ? (Object.entries(d.hints).filter(([, v]) => v) as [string, string][]).sort((x, y) => Number(y[0] === "todo") - Number(x[0] === "todo")) : [];
  const mine = Boolean(d?.person.me);

  return (
    <>
    <Sheet open={open} onClose={onClose} label={t("sd.title")} title={name || t("sd.title")} onBack={view ? () => setView(null) : undefined}>
      {!d ? (
        <div className="sd-wait">{error || <span className="sd-skel" />}</div>
      ) : gone ? (
        <div className="sd-wait">{done}</div>
      ) : view ? (
        <form
          className="sd-form"
          onSubmit={(ev) => {
            ev.preventDefault();
            void send("POST", view === "krank" ? { kind: view, to: until, note } : view === "verschieben" ? { kind: view, date, startTime: from, endTime: to, note } : { kind: view, note });
          }}
        >
          <h2>
            {t(`sd.${view}`)}. <span>{t(view === "absage" || view === "verschieben" ? (d.planned ? `sd.${view}Ask` : `sd.${view}Own`) : `sd.${view}Sub`)}</span>
          </h2>
          {view === "krank" && (
            <label>
              <span>{t("sd.until")}</span>
              <DateInput value={until} onChange={(ev) => setUntil(ev.target.value)} min={e?.date} />
            </label>
          )}
          {view === "verschieben" && (
            <div className="sd-when">
              <label><span>{t("sd.newDay")}</span><DateInput value={date} onChange={(ev) => setDate(ev.target.value)} min={todayKey()} /></label>
              <label><span>{t("sd.from")}</span><TimeInput value={from} onChange={(ev) => setFrom(ev.target.value)} /></label>
              <label><span>{t("sd.to")}</span><TimeInput value={to} onChange={(ev) => setTo(ev.target.value)} /></label>
            </div>
          )}
          {(view !== "absage" || d.planned) && (
            <textarea value={note} onChange={(ev) => setNote(ev.target.value)} rows={3} maxLength={500} placeholder={t(view === "frage" ? "sd.askPh" : "sd.notePh")} aria-label={t("sd.notePh")} />
          )}
          {error && <p className="sd-err" role="alert">{error}</p>}
          <button type="submit" className="sd-main" disabled={busy || (view === "frage" && !note.trim())}>
            {busy ? t("create.sending") : t(view === "krank" ? "sd.krank" : view === "frage" ? "chat.send" : d.planned ? "sd.request" : view === "absage" ? "common.delete" : "sd.verschieben")}
          </button>
        </form>
      ) : (
        <div className="sd">
          <div className="sd-cover" style={{ ["--obj" as string]: look.color }}>
            {d.site?.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.site.imageUrl} alt="" />
            ) : d.site && placeQuery(d.site) ? (
              <PlaceCover place={d.site} pin={0} />
            ) : null}
            <span className="sd-cover-in">
              <ObjectIcon name={name || "Schicht"} size={56} onColor plain={Boolean(d.site?.imageUrl)} />
              <span className="min-w-0">
                <b>{name || t("shift.shift")}</b>
                {e && e.title && e.title !== name && <span>{e.title}</span>}
              </span>
            </span>
          </div>

          {done && <p className="sd-done" role="status">{done}</p>}

          <div className="sd-facts">
            <p><b>{e ? dayOf(e.date) : d.shift ? dayOf(todayKey()) : ""}</b>{e ? range(e) : d.shift ? t("day.since", { time: hm(d.shift.startAt) }) : ""}</p>
            {!mine && <p className="sd-person"><Avatar name={d.person.name} email={d.person.email} avatarUrl={d.person.avatarUrl} size={40} /><b>{d.person.name}</b></p>}
            {live && <span className="sd-live"><i />{live.status === "paused" ? t("shift.pause") : t("day.running")}, {formatDuration(netMs(live))}</span>}
            {d.shift && !live && netMs(d.shift) >= 60_000 && <span className="sd-tag">{t("sd.worked", { time: formatDuration(netMs(d.shift)) })}{breakMsTotal(d.shift) > 0 ? `, ${t("day.pauseSoFar", { time: formatDuration(breakMsTotal(d.shift)) })}` : ""}</span>}
            {d.absence && <span className="sd-tag is-warn">{t(`absence.kind.${d.absence.kind}`)}{d.absence.status === "beantragt" ? `, ${t("sd.pending")}` : ""}</span>}
          </div>

          {mine && e?.autopilot && !past && !d.shift && (
            <div className="sd-req">
              <p><b>{t("ap.jumpIn", { name: (e.coverFrom || "").split(" ")[0] })}</b></p>
              <button type="button" className="sd-sec" disabled={busy} onClick={() => void cannot()}>{t("ap.cannot")}</button>
            </div>
          )}

          {req && req.status === "offen" && (
            <div className="sd-req">
              <p>
                <b>{t(req.kind === "absage" ? "sd.reqCancel" : "sd.reqMove")}</b>{" "}
                {req.kind === "verschieben" && req.date ? `${dayOf(req.date)}, ${range({ startTime: req.startTime || "", endTime: req.endTime })}. ` : ""}
                {req.note ? `„${req.note}"` : ""}
              </p>
              {d.canDecide ? (
                <div className="sd-row2">
                  <button type="button" className="sd-main" disabled={busy} onClick={() => setAsk({
                    title: t(req.kind === "absage" ? "ok.cancelTitle" : "ok.moveTitle"),
                    name: d.person.name,
                    email: d.person.email,
                    rows: [
                      [t("ok.entry"), name],
                      ...(req.kind === "verschieben" && req.date ? [[t("ok.newTime"), `${dayOf(req.date)}, ${range({ startTime: req.startTime || "", endTime: req.endTime })}`] as [string, string]] : []),
                      ...(req.note ? [[t("ok.note"), req.note] as [string, string]] : []),
                    ],
                    effects: [t(req.kind === "absage" ? "ok.cancelFx" : "ok.moveFx"), t("ok.told", { name: d.person.name.split(" ")[0] })],
                    run: () => send("PATCH", { email: d.person.email, decision: "genehmigt" }),
                  })}>{t("sd.approve")}</button>
                  <button type="button" className="sd-sec" disabled={busy} onClick={() => void send("PATCH", { email: d.person.email, decision: "abgelehnt" })}>{t("sd.decline")}</button>
                </div>
              ) : mine ? (
                <button type="button" className="sd-sec" disabled={busy} onClick={() => void send("POST", { kind: "zurueckziehen" })}>{t("sd.withdraw")}</button>
              ) : null}
            </div>
          )}
          {req && req.status === "abgelehnt" && mine && <p className="sd-req"><b>{t("sd.declined")}</b> {req.answer || ""}</p>}
          {error && <p className="sd-err" role="alert">{error}</p>}

          {mine && e && !past && !d.absence && (
            <div className="sd-acts">
              {ACTS.filter((a) => (a.id === "krank" ? Boolean(d.employer) && !d.employer?.own && d.shift?.status !== "done" : a.id === "frage" ? Boolean(d.employer) && !d.employer?.own : !d.shift && req?.status !== "offen")).map((a) => (
                <button key={a.id} type="button" onClick={() => start(a.id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/icons3d/${a.icon}.png`} alt="" aria-hidden />
                  {t(a.id === "absage" && !d.planned ? "common.delete" : `sd.${a.id}`)}
                </button>
              ))}
            </div>
          )}

          {d.employer && (
            <section className="sd-sec-b">
              <h3>{t("sd.employer")}</h3>
              <div className="sd-emp">
                {d.employer.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.employer.logoUrl} alt="" />
                ) : (
                  <span aria-hidden>{d.employer.name.slice(0, 1).toUpperCase()}</span>
                )}
                <p className="min-w-0 flex-1"><b>{d.employer.name}</b>{d.employer.contact && !d.employer.own ? t("sd.contact", { name: d.employer.contact.name }) : ""}</p>
              </div>
            </section>
          )}

          {d.tasks.length > 0 && (
            <section className="sd-sec-b">
              <h3>{t("sd.what")}</h3>
              <ul className="sd-tasks">
                {d.tasks.map((x) => (
                  <li key={x.id} className={x.complete ? "is-done" : ""}>
                    <i aria-hidden>{x.complete && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}</i>
                    <span className="min-w-0 flex-1"><b>{x.title}</b>{x.areas.map((a) => a.label).filter((l) => l !== x.title).join(", ")}</span>
                    <em>{x.done}/{x.total}</em>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(d.site?.address || d.site?.lat) && (
            <section className="sd-sec-b">
              <h3>{t("sd.where")}</h3>
              {d.site?.lat && d.site?.lng ? (
                <div className="sd-map"><GoogleMap markers={[{ id: "site", lat: d.site.lat, lng: d.site.lng, label: d.site.name, sub: d.site.address }]} height={180} plain /></div>
              ) : null}
              <div className="sd-addr">
                <p className="min-w-0 flex-1">{d.site?.address || d.site?.name}</p>
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${d.site?.lat ? `${d.site.lat},${d.site.lng}` : encodeURIComponent(d.site?.address || "")}`} target="_blank" rel="noreferrer">{t("home.route")}</a>
              </div>
            </section>
          )}

          {d.site?.name && <RoomsPanel site={d.site.name} />}
          {d.site?.name && <OnSite site={d.site.name} />}

          {hints.length > 0 && (
            <section className="sd-sec-b sd-gut">
              <h3>{t("sd.onSite")}</h3>
              <dl className="sd-hints">
                {hints.map(([k, v]) => (<div key={k}><i aria-hidden><svg viewBox="0 0 24 24"><path d={HINT_MARK[k] ?? HINT_MARK.onSite} /></svg></i><dt>{t(`sd.h.${k}`)}</dt><dd>{v}</dd></div>))}
              </dl>
            </section>
          )}

          {(e?.note || d.crew.length > 0) && (
            <section className="sd-sec-b">
              {d.crew.length > 0 && (
                <>
                  <h3>{t("sd.with")}</h3>
                  <ul className="sd-crew">
                    {d.crew.map((p) => (
                      <li key={p.email}><Avatar name={p.name} email={p.email} avatarUrl={p.avatarUrl} size={40} /><span><b>{p.name}</b>{range(p)}</span></li>
                    ))}
                  </ul>
                </>
              )}
              {e?.note && <p className="sd-note"><b>{t("sd.note")}</b>{e.note}</p>}
            </section>
          )}

          {live && mine && (
            <section className="sd-sec-b">
              <h3>{t("sd.moments")}</h3>
              <StoryCapture shift={live} onChanged={load} />
              {live.story && live.story.length > 0 && (
                <StoryTimeline
                  moments={live.story}
                  onRemove={async (momentId) => {
                    await fetch("/api/shifts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: live.id, action: "removeStory", momentId }) }).catch(() => null);
                    await load();
                  }}
                />
              )}
            </section>
          )}
        </div>
      )}
    </Sheet>
    <ApproveDialog ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
