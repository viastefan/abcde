"use client";

/**
 * Stundenzettel gezielt laden (Stefan, 16.12.2026): Zeitraum, Wochentage,
 * Uhrzeit, Objekte und Personen, darunter steht sofort, was drin sein wird.
 * Zählen und Laden fragen dieselbe Adresse (/api/export).
 */
import { useEffect, useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";

type Range = "week" | "month" | "last" | "year" | "own";
const RANGES: Range[] = ["week", "month", "last", "year", "own"];
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function bounds(r: Range): [string, string] {
  const n = new Date();
  const y = n.getFullYear(), m = n.getMonth();
  if (r === "week") return [key(new Date(y, m, n.getDate() - ((n.getDay() + 6) % 7))), key(n)];
  if (r === "last") return [key(new Date(y, m - 1, 1)), key(new Date(y, m, 0))];
  if (r === "year") return [key(new Date(y, 0, 1)), key(n)];
  return [key(new Date(y, m, 1)), key(n)];
}

export default function TimesheetFilter({ lead }: { lead: boolean }) {
  const { t, locale } = useT();
  const [range, setRange] = useState<Range>("month");
  const [own, setOwn] = useState<[string, string]>(() => bounds("month"));
  const [days, setDays] = useState<number[]>([]);
  const [timed, setTimed] = useState(false);
  const [clock, setClock] = useState<[string, string]>(["06:00", "14:00"]);
  const [sites, setSites] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [team, setTeam] = useState<{ email: string; name: string }[]>([]);
  const [who, setWho] = useState(lead ? "all" : "");
  const [hits, setHits] = useState<{ count: number; ms: number } | null>(null);
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void fetch("/api/sites", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setSites(((d?.sites || []) as { name: string }[]).map((s) => s.name).filter(Boolean))).catch(() => undefined);
    if (lead) void fetch("/api/company", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setTeam(((d?.members || []) as { email: string; name?: string; memberRole?: string }[]).filter((m) => m.memberRole !== "client" && m.email !== d?.me?.email && m.email !== d?.company?.ownerEmail).map((m) => ({ email: m.email, name: m.name || m.email })))).catch(() => undefined);
  }, [lead]);

  const query = useMemo(() => {
    const [from, to] = range === "own" ? own : bounds(range);
    const q = new URLSearchParams({ from, to });
    if (days.length && days.length < 7) q.set("days", [...days].sort().join(","));
    if (timed) { q.set("fromTime", clock[0]); q.set("toTime", clock[1]); }
    picked.forEach((p) => q.append("site", p));
    if (who) q.set("who", who);
    return q.toString();
  }, [range, own, days, timed, clock, picked, who]);

  useEffect(() => {
    const stop = new AbortController();
    const id = window.setTimeout(() => {
      void fetch(`/api/export?${query}&count=1`, { cache: "no-store", signal: stop.signal }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) setHits(d); }).catch(() => undefined);
    }, 220);
    return () => { window.clearTimeout(id); stop.abort(); };
  }, [query]);

  async function load(format: "pdf" | "csv") {
    setBusy(format);
    setFailed(false);
    const r = await fetch(`/api/export?format=${format}&${query}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) {
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") || "")?.[1] || `stundenzettel.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } else setFailed(true);
    setBusy("");
  }

  const flip = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((v) => v !== x) : [...list, x]);
  const dayName = (d: number) => new Date(2021, 0, 3 + d, 12).toLocaleDateString(locale, { weekday: "short" }).replace(".", "");
  const h = hits ? `${Math.floor(hits.ms / 3_600_000)}:${String(Math.floor(hits.ms / 60_000) % 60).padStart(2, "0")} h` : "";
  const none = hits?.count === 0;

  return (
    <section className="tsf" aria-label={t("tf.title")}>
      <h3>{t("tf.title")}</h3>
      <div className="tsf-grid">
        <div className="tsf-part">
          <p>{t("tf.range")}</p>
          <div className="nb-chips">{RANGES.map((r) => <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>{t(`tf.${r}`)}</button>)}</div>
          {range === "own" && (
            <div className="tsf-two">
              <label>{t("tf.from")}<input type="date" value={own[0]} max={own[1]} onChange={(e) => e.target.value && setOwn([e.target.value, own[1]])} /></label>
              <label>{t("tf.to")}<input type="date" value={own[1]} min={own[0]} onChange={(e) => e.target.value && setOwn([own[0], e.target.value])} /></label>
            </div>
          )}
        </div>
        <div className="tsf-part">
          <p>{t("tf.days")}</p>
          <div className="tsf-days">{[1, 2, 3, 4, 5, 6, 7].map((d) => <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => setDays(flip(days, d))}>{dayName(d)}</button>)}</div>
        </div>
        <div className="tsf-part">
          <p>{t("tf.time")}</p>
          <div className="nb-chips">
            <button type="button" aria-pressed={!timed} onClick={() => setTimed(false)}>{t("tf.allDay")}</button>
            <button type="button" aria-pressed={timed} onClick={() => setTimed(true)}>{t("tf.between")}</button>
          </div>
          {timed && (
            <div className="tsf-two">
              <label>{t("tf.from")}<input type="time" value={clock[0]} onChange={(e) => e.target.value && setClock([e.target.value, clock[1]])} /></label>
              <label>{t("tf.to")}<input type="time" value={clock[1]} onChange={(e) => e.target.value && setClock([clock[0], e.target.value])} /></label>
            </div>
          )}
        </div>
        {sites.length > 1 && (
          <div className="tsf-part">
            <p>{t("tf.sites")}</p>
            <div className="nb-chips tsf-wrap">
              <button type="button" aria-pressed={!picked.length} onClick={() => setPicked([])}>{t("tf.all")}</button>
              {sites.map((s) => <button key={s} type="button" aria-pressed={picked.includes(s)} onClick={() => setPicked(flip(picked, s))}>{s}</button>)}
            </div>
          </div>
        )}
        {lead && team.length > 0 && (
          <div className="tsf-part">
            <p>{t("tf.who")}</p>
            <div className="nb-chips tsf-wrap">
              <button type="button" aria-pressed={!who} onClick={() => setWho("")}>{t("tf.me")}</button>
              <button type="button" aria-pressed={who === "all"} onClick={() => setWho("all")}>{t("tf.team")}</button>
              {team.map((m) => <button key={m.email} type="button" aria-pressed={who === m.email} onClick={() => setWho(m.email)}>{m.name}</button>)}
            </div>
          </div>
        )}
      </div>
      <footer>
        <p aria-live="polite">{failed ? t("pdf.failed") : none ? t("tf.none") : hits ? <><b key={h}>{h}</b> {hits.count === 1 ? t("tf.one") : t("tf.many", { n: hits.count })}</> : " "}</p>
        <div>
          <button type="button" className="is-main" disabled={Boolean(busy) || none} onClick={() => void load("pdf")}>{busy === "pdf" ? t("area.loading") : t("tf.pdf")}</button>
          <button type="button" disabled={Boolean(busy) || none} onClick={() => void load("csv")}>{busy === "csv" ? t("area.loading") : t("tf.csv")}</button>
        </div>
      </footer>
    </section>
  );
}
