"use client";

/**
 * Wissen (Stefan, 15.12.2026): Regeln für das eigene Land, kurze Kurse für die
 * Reinigung und Beiträge. Inhalte aus lib/wissen.ts über /api/wissen.
 */
import { useCallback, useEffect, useState } from "react";
import RegionPicker, { Flag } from "./RegionPicker";
import Sheet from "./Sheet";
import { useDetailLevel } from "@/lib/detail-nav";
import { setActiveRegion, type Region } from "@/lib/region";
import type { Article, Course, RuleCard } from "@/lib/wissen";
import { useT } from "@/lib/i18n/client";

type Data = {
  region: Region & { countryName: string; stateName: string };
  canEdit: boolean;
  stand: string;
  holidays: { date: string; name: string }[];
  rules: RuleCard[];
  laws: { title: string; text: string; url: string }[];
  courses: Course[];
  done: string[];
  articles: Article[];
};
const day = (d: string, locale: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });

export default function WissenView() {
  const { t, lang, locale } = useT();
  const [d, setD] = useState<Data | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [rule, setRule] = useState<RuleCard | null>(null);
  const [edit, setEdit] = useState(false);
  const [pick, setPick] = useState<Region | null>(null);
  const [err, setErr] = useState("");
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch(`/api/wissen?lang=${lang}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
    setFailed(!r?.ok);
  }, [lang]);
  useEffect(() => void load(), [load]);
  useDetailLevel(Boolean(course), () => setCourse(null));

  async function saveRegion() {
    if (!pick?.state) return;
    setErr("");
    const r = await fetch("/api/region", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pick) }).catch(() => null);
    if (!r?.ok) return setErr((await r?.json().catch(() => null))?.error || t("wi.err"));
    setActiveRegion(pick);
    setEdit(false);
    void load();
  }

  if (!d) return failed ? (
    <div className="wi" role="alert">
      <p className="text-[15px] text-danger">{t("wi.loadErr")}</p>
      <button type="button" className="walk-more" onClick={() => { setFailed(false); void load(); }}>{t("wi.retry")}</button>
    </div>
  ) : null;
  if (course)
    return <CourseRun course={course} done={d.done.includes(course.id)} onBack={() => setCourse(null)} onDone={(done) => setD({ ...d, done })} />;

  return (
    <div className="wi">
      <section className="wi-land">
        <Flag c={d.region.country} />
        <div className="min-w-0 flex-1">
          <h3>{d.region.stateName}</h3>
          <p>{t("wi.rulesFor", { land: d.region.countryName })}</p>
        </div>
        {d.canEdit && <button type="button" data-rad="region" onClick={() => { setPick({ country: d.region.country, state: d.region.state }); setEdit(true); }}>{t("wi.change")}</button>}
      </section>

      <h3 className="pg-h">{t("wi.courses")}</h3>
      <ul className="wi-courses">
        {d.courses.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => setCourse(c)} style={{ ["--tone" as string]: c.tone }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/icons3d/${c.icon}.png`} alt="" aria-hidden />
              <b>{c.title}</b>
              <span>{c.text}</span>
              <em>{d.done.includes(c.id) ? t("wi.doneTag") : t("wi.lessons", { n: c.lessons.length })}</em>
            </button>
          </li>
        ))}
      </ul>

      <h3 className="pg-h">{t("wi.rules", { land: d.region.countryName })}</h3>
      <ul className="wi-rules">
        {d.rules.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => setRule(r)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/icons3d/${r.icon}.png`} alt="" aria-hidden />
              <span className="min-w-0 flex-1"><span>{r.title}</span><b>{r.value}</b></span>
            </button>
          </li>
        ))}
      </ul>

      <div className="wi-two">
        <section>
          <h3 className="pg-h">{t("wi.holidays")}</h3>
          <ul className="wi-days">
            {d.holidays.map((h) => <li key={h.date}><b>{h.name}</b><span>{day(h.date, locale)}</span></li>)}
          </ul>
        </section>
        <section>
          <h3 className="pg-h">{t("wi.laws")}</h3>
          <ul className="wi-days">
            {d.laws.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noreferrer"><b>{l.title}</b><span>{l.text}</span></a></li>)}
          </ul>
        </section>
      </div>

      <h3 className="pg-h">{t("wi.posts")}</h3>
      <ul className="wi-posts">
        {d.articles.map((a) => (
          <li key={a.slug}>
            <a href={`/blog/${a.slug}`} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.img} alt="" loading="lazy" />
              <b>{a.title}</b>
              <span>{a.text}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="wi-note">{t("wi.stand", { d: d.stand })}</p>

      <Sheet open={Boolean(rule)} onClose={() => setRule(null)} label={rule?.title || ""}>
        {rule && (
          <div className="wi-rule">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/icons3d/${rule.icon}.png`} alt="" aria-hidden />
            <p>{rule.title}</p>
            <h2>{rule.value}</h2>
            <p className="is-text">{rule.text}</p>
            <a href={rule.url} target="_blank" rel="noreferrer">{t("wi.source", { s: rule.source })}</a>
          </div>
        )}
      </Sheet>
      <Sheet open={edit} onClose={() => setEdit(false)} label={t("wi.region")}>
        <h2 className="mb-4 pr-12 text-[24px] font-extrabold tracking-tight">{t("wi.regionAsk")}</h2>
        <RegionPicker value={pick} onChange={setPick} />
        {err && <p className="rg-hint text-danger">{err}</p>}
        <button type="button" className="wk-go" disabled={!pick?.state} onClick={() => void saveRegion()}>{t("wi.apply")}</button>
      </Sheet>
    </div>
  );
}

/** Ein Kurs: Lektion für Lektion, am Ende ein paar Fragen. */
function CourseRun({ course, done, onBack, onDone }: { course: Course; done: boolean; onBack: () => void; onDone: (done: string[]) => void }) {
  const { t } = useT();
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const total = course.lessons.length + course.quiz.length;
  const lesson = course.lessons[i];
  const q = course.quiz[i - course.lessons.length];
  const end = i >= total;

  useEffect(() => {
    if (!end) return;
    void fetch("/api/wissen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ course: course.id }) })
      .then((r) => (r.ok ? r.json() : null)).then((r) => r && onDone(r.done)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [end]);

  const go = (n: number) => { setPick(null); setI(Math.max(0, n)); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return (
    <div className="wi-run" style={{ ["--tone" as string]: course.tone }}>
      <div className="wi-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(i, total)}>{Array.from({ length: total }, (_, k) => <i key={k} className={k < i ? "is-done" : k === i ? "is-on" : ""} />)}</div>
      <section key={i} className="wi-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/icons3d/${end ? "pokal" : course.icon}.png`} alt="" aria-hidden />
        {lesson && (
          <>
            <p className="wi-step">{course.title}</p>
            <h2>{lesson.title}</h2>
            <ul>{lesson.points.map((p) => <li key={p}>{p}</li>)}</ul>
            {lesson.tip && <p className="wi-tip">{lesson.tip}</p>}
          </>
        )}
        {q && (
          <>
            <p className="wi-step">{t("wi.question")}</p>
            <h2>{q.q}</h2>
            <div className="wi-opts">
              {q.options.map((o, k) => (
                <button key={o} type="button" disabled={pick !== null} onClick={() => setPick(k)} className={pick === null ? "" : k === q.right ? "is-right" : k === pick ? "is-wrong" : "is-off"}>{o}</button>
              ))}
            </div>
            {pick !== null && <p className="wi-tip">{pick === q.right ? t("wi.right") : t("wi.wrong")} {q.why}</p>}
          </>
        )}
        {end && (
          <>
            <p className="wi-step">{course.title}</p>
            <h2>{t("wi.doneTag")}</h2>
            <p className="wi-tip">{t("wi.finished")} {done ? t("wi.again") : t("wi.nextOne")}</p>
          </>
        )}
      </section>
      <div className="wi-nav">
        <button type="button" onClick={() => (i === 0 || end ? onBack() : go(i - 1))}>{i === 0 || end ? t("wi.all") : t("wi.back")}</button>
        {!end && <button type="button" className="is-main" disabled={Boolean(q) && pick === null} onClick={() => go(i + 1)}>{i === total - 1 ? t("wi.finish") : t("wi.next")}</button>}
      </div>
    </div>
  );
}
