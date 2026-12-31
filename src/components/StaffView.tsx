"use client";

import { useCallback, useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { daysTo, HEALTH_KINDS, OTHER_JOBS, POLICY_KINDS, type Policy, type PolicyKind, type StaffData, type StaffField, type StaffForm } from "@/lib/staff-data";
import Avatar from "./Avatar";
import PageHero from "./PageHero";
import Sheet from "./Sheet";
import { EmptyState } from "./UiStates";

/**
 * Versicherung und Lohndaten (Stefan, 27.12.2026, 15:20): Jede Person füllt einmal selbst aus, was für ihren Lohn gebraucht wird.
 * Die Leitung sieht, wem noch etwas fehlt, erinnert, vermerkt die Sofortmeldung und lädt alles fürs Lohnbüro. Darunter stehen die
 * Versicherungen der Firma mit Erinnerung vor dem Ende. Regeln und Rechte: lib/staff.ts. Bewusst ohne Nello.
 */
type Person = { email: string; name: string; form: StaffForm; missing: StaffField[]; at?: string; by?: string; sofort?: { at: string; by: string }; idNoteAt?: string; startDate?: string };
type Ends = { social?: string; taxId?: string; iban?: string };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());

/** Felder, die in der Android-App ein großes Rad öffnen (ui/web/WebArea.kt). Im Browser ohne Wirkung. */
const RAD: Record<string, string | undefined> = { birth: "geburt", birthCountry: "land" };

export default function StaffView() {
  const { t, locale } = useT();
  const [data, setData] = useState<StaffData | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [open, setOpen] = useState<Person | null>(null);
  const [own, setOwn] = useState(false);
  const [policy, setPolicy] = useState<Partial<Policy> | null>(null);
  const [sure, setSure] = useState("");
  const [number, setNumber] = useState("");
  const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });

  const take = useCallback((d: StaffData) => { setData(d); setNumber(d.firm?.betriebsnummer || ""); }, []);
  const load = useCallback(async () => {
    const res = await fetch("/api/staff", { cache: "no-store" }).catch(() => null), d = res?.ok ? await res.json().catch(() => null) : null;
    if (d) take(d);
    setFailed(!d);
  }, [take]);
  useEffect(() => { void load(); }, [load]);

  async function call(body: Record<string, unknown>): Promise<(StaffData & { sent?: number }) | null> {
    setBusy(true); setErr(""); setNote("");
    const res = await fetch("/api/staff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    if (!res?.ok || !d) { setErr(d?.error || t("vl.failed")); return null; }
    take(d);
    return d;
  }
  async function show(email: string) {
    setErr(""); setNote("");
    const res = await fetch(`/api/staff?email=${encodeURIComponent(email)}`, { cache: "no-store" }).catch(() => null), d = res?.ok ? await res.json().catch(() => null) : null;
    if (d?.person) setOpen(d.person); else setErr(t("vl.failed"));
  }

  if (!data) return failed ? <EmptyState title={t("vl.failed")} /> : <div className="mt2-cart vl-wait" aria-busy="true" />;
  const lead = data.role === "lead", people = data.people || [], ready = people.filter((p) => !p.missing.length).length, firm = data.firm;
  const list = (m: StaffField[]) => m.map((k) => t(`vl.f.${k}`)).join(", ");
  /** Kurz halten: bis drei Angaben beim Namen, sonst nur die Zahl. */
  const gap = (m: StaffField[], at?: string) => (!m.length ? t("vl.ok") : !at ? t("vl.empty") : m.length > 3 ? t("vl.missingN", { n: m.length }) : t("vl.missing", { list: list(m) }));
  const saved = (d: StaffData | null, missing?: StaffField[]) => { if (d) setNote(t((missing || d.me?.missing || []).length ? "vl.savedSome" : "vl.savedAll")); };
  const mine = data.me && <StaffFields key={data.me.at || "neu"} form={data.me.form} ends={data.me.ends} idNoteAt={data.me.idNoteAt} data={data} busy={busy} err={own || !lead ? err : ""} note={own || !lead ? note : ""} self onSave={async (f) => saved(await call({ action: "save", ...f }))} />;

  if (!lead) return (
    <section className="vl">
      <PageHero icon="geld" title={t("vl.mine")} text={data.demo ? t("vl.demo") : data.me?.missing.length && data.me.at ? gap(data.me.missing, data.me.at) : data.me?.at && !data.me.missing.length ? t("vl.done") : t("vl.mineText")} />
      <div className="mt2-cart">{mine}</div>
    </section>
  );

  const until = (p: Policy) => {
    if (!p.until) return "";
    const n = daysTo(p.until, today());
    return n < 0 ? t("vl.ended") : n === 0 ? t("vl.endsToday") : n <= 30 ? t("vl.endsIn", { n }) : t("vl.untilDay", { day: day(p.until) });
  };
  return (
    <section className="vl">
      <PageHero icon="geld" title={!people.length ? t("vl.noTeam") : ready === people.length ? t("vl.done") : t("vl.count", { n: ready, m: people.length })} text={t(data.demo ? "vl.demo" : "vl.leadText")}>
        {people.length > 0 && <>
          {ready < people.length && <button type="button" disabled={busy} onClick={async () => { if (await call({ action: "remind" })) setNote(t("vl.reminded")); }}>{t("vl.remind")}</button>}
          <a className="vl-soft" href="/api/staff/export" download>{t("vl.export")}</a>
        </>}
      </PageHero>
      {!open && !own && !policy && (err || note) && <p className={err ? "bst-fail" : "vl-note"} role="status">{err || note}</p>}

      {(people.length > 0 || data.me) && <div className="mt2-cart">
        <h3>{t("vl.people")}</h3>
        <ul className="vl-rows">
          {people.map((p) => (
            <li key={p.email}><button type="button" onClick={() => void show(p.email)}>
              <Avatar name={p.name} email={p.email} size={42} noMenu />
              <span className="vl-who"><b>{p.name}</b><span>{gap(p.missing, p.at)}</span>{data.country === "DE" && !p.sofort && <em>{t("vl.sofortOpen")}</em>}</span>
            </button></li>
          ))}
          {data.me && <li><button type="button" onClick={() => { setErr(""); setNote(""); setOwn(true); }}><span className="vl-who"><b>{t("vl.mine")}</b><span>{gap(data.me.missing, data.me.at)}</span></span></button></li>}
        </ul>
      </div>}

      {firm && <div className="mt2-cart">
        <h3>{t("vl.firm")}</h3>
        <p className="vl-sub">{t("vl.firmText")}</p>
        {firm.policies.length > 0 && <ul className="vl-rows">
          {firm.policies.map((p) => {
            const soon = Boolean(p.until && daysTo(p.until, today()) <= 30);
            return <li key={p.id}><button type="button" onClick={() => { setErr(""); setNote(""); setPolicy(p); }}><span className="vl-who"><b>{p.name}</b><span>{t(`vl.pk.${p.kind}`)}</span>{p.until && <span className={soon ? "is-soon" : ""}>{until(p)}</span>}</span></button></li>;
          })}
        </ul>}
        <button type="button" className="vl-add" onClick={() => { setErr(""); setNote(""); setPolicy({ kind: firm.policies.some((p) => p.kind === "haftpflicht") ? "unfall" : "haftpflicht" }); }}>{t("vl.add")}</button>
        {data.country === "DE" && <form className="vl-num" onSubmit={(e) => { e.preventDefault(); void call({ action: "number", number }).then((d) => d && setNote(t("vl.savedNumber"))); }}>
          <label><span>{t("vl.number")}</span><input value={number} onChange={(e) => setNumber(e.target.value)} inputMode="numeric" maxLength={12} autoComplete="off" /></label>
          {number.replace(/\s/g, "") !== firm.betriebsnummer && <button type="submit" disabled={busy}>{t("vl.save")}</button>}
          <p className="vl-sub">{t("vl.numberText")}</p>
        </form>}
      </div>}

      {(data.gone?.length || 0) > 0 && <div className="mt2-cart">
        <h3>{t("vl.gone")}</h3>
        <p className="vl-sub">{t("vl.goneText")}</p>
        <ul className="vl-rows">{data.gone!.map((g) => <li key={g.email} className="vl-gone"><b>{g.name}</b><button type="button" disabled={busy} className={sure === g.email ? "is-sure" : ""} onClick={() => { if (sure !== g.email) return setSure(g.email); setSure(""); void call({ action: "drop", email: g.email }); }}>{t(sure === g.email ? "vl.delSure" : "vl.del")}</button></li>)}</ul>
      </div>}

      <Sheet open={own} onClose={() => { setOwn(false); setErr(""); setNote(""); }} label={t("vl.mine")} size="lg">{own && <div className="mk-form"><h2>{t("vl.mine")}</h2><p className="mk-lead">{t(data.demo ? "vl.demo" : "vl.mineText")}</p>{mine}</div>}</Sheet>

      <Sheet open={Boolean(open)} onClose={() => { setOpen(null); setErr(""); setNote(""); }} label={open?.name || ""} size="lg">
        {open && <div className="mk-form">
          <h2>{open.name}</h2>
          <p className="mk-lead">{gap(open.missing, open.at)}</p>
          {open.missing.length > 0 && <button type="button" className="vl-add" disabled={busy} onClick={async () => { if (await call({ action: "remind", email: open.email })) setNote(t("vl.reminded")); }}>{t("vl.remindOne")}</button>}
          {data.country === "DE" && <Sofort p={open} number={firm?.betriebsnummer || ""} busy={busy} day={day} onMark={async (on) => { const d = await call({ action: "sofort", email: open.email, on }); if (d) setOpen({ ...open, sofort: d.people?.find((x) => x.email === open.email)?.sofort }); }} />}
          <StaffFields key={open.email} form={open.form} ends={{}} idNoteAt={open.idNoteAt} data={data} busy={busy} err={err} note={note} onSave={async (f) => { const d = await call({ action: "save", email: open.email, ...f }); if (d) { const p = d.people?.find((x) => x.email === open.email); setOpen({ ...open, at: p?.at, form: { ...open.form, ...f }, missing: p?.missing || [] }); saved(d, p?.missing || []); } }} />
        </div>}
      </Sheet>

      <Sheet open={Boolean(policy)} onClose={() => { setPolicy(null); setErr(""); }} label={t("vl.add")}>
        {policy && <PolicyForm key={policy.id || "neu"} p={policy} busy={busy} err={err} onSave={async (b) => { if (await call({ action: "policy", ...b })) setPolicy(null); }} onDrop={policy.id ? async () => { if (await call({ action: "policyDrop", id: policy.id })) setPolicy(null); } : undefined} />}
      </Sheet>
    </section>
  );
}

function StaffFields({ form, ends, idNoteAt, data, busy, err, note, self, onSave }: { form: StaffForm; ends: Ends; idNoteAt?: string; data: StaffData; busy: boolean; err: string; note: string; self?: boolean; onSave: (f: StaffForm) => void }) {
  const { t, locale } = useT();
  const [f, setF] = useState(form);
  const de = data.country === "DE";
  const set = <K extends keyof StaffForm>(k: K, v: StaffForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const field = (k: "birth" | "street" | "zip" | "city" | "healthName" | "social" | "birthName" | "birthPlace" | "birthCountry" | "taxId" | "iban", label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}, end?: string) =>
    <label className="vl-f"><span>{label}</span><input value={f[k]} onChange={(e) => set(k, e.target.value)} placeholder={end ? t("vl.saved", { n: end }) : ""} maxLength={120} autoComplete="off" data-rad={RAD[k]} {...more} /></label>;
  const chips = <T extends string>(all: readonly T[], on: string, key: string, go: (v: T) => void, label: string) =>
    <div className="nb-chips" role="radiogroup" aria-label={label}>{all.map((v) => <button key={v} type="button" role="radio" aria-checked={on === v} aria-pressed={on === v} onClick={() => go(v)}>{t(`${key}.${v}`)}</button>)}</div>;
  return (
    <form className="vl-form" onSubmit={(e) => { e.preventDefault(); onSave(f); }}>
      <h3>{t(self ? "vl.person" : "vl.personOf")}</h3>
      {field("birth", t("vl.f.birth"), { type: "date", autoComplete: self ? "bday" : "off" })}
      {field("street", t("vl.street"), { autoComplete: self ? "street-address" : "off" })}
      <div className="vl-pair">{field("zip", t("vl.zip"), { inputMode: "numeric", autoComplete: self ? "postal-code" : "off" })}{field("city", t("vl.city"), { autoComplete: self ? "address-level2" : "off" })}</div>

      <h3>{t("vl.insurance")}</h3>
      {de && chips(HEALTH_KINDS, f.healthKind, "vl.hk", (v) => set("healthKind", v), t("vl.insurance"))}
      {de && field("healthName", t("vl.healthName"))}
      {!f.socialNone && field("social", t(`vl.social.${data.country}`), { autoCapitalize: "characters" }, ends.social)}
      {!f.socialNone && <p className="vl-sub">{t(`vl.where.${data.country}`)}</p>}
      {de && !ends.social && <ul className="mk-ticks"><li><button type="button" role="checkbox" aria-checked={f.socialNone} onClick={() => set("socialNone", !f.socialNone)}>{t("vl.none")}</button></li></ul>}
      {de && f.socialNone && <><p className="vl-sub">{t("vl.noneText")}</p>{field("birthName", t("vl.birthName"))}{field("birthPlace", t("vl.birthPlace"))}{field("birthCountry", t("vl.birthCountry"))}</>}
      {de && <><h3>{t("vl.other")}</h3>{chips(OTHER_JOBS, f.other, "vl.o", (v) => set("other", v), t("vl.other"))}</>}

      <h3>{t(de ? "vl.pay" : "vl.account")}</h3>
      {de && field("taxId", t("vl.taxId"), { inputMode: "numeric" }, ends.taxId)}
      {field("iban", t(self ? "vl.iban" : "vl.f.iban"), { autoCapitalize: "characters", maxLength: 44 }, ends.iban)}

      {de && <><h3>{t("vl.idHead")}</h3>
        {idNoteAt ? <p className="vl-sub">{t("vl.idAt", { day: new Date(idNoteAt).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) })}</p>
          : self ? <ul className="mk-ticks"><li><button type="button" role="checkbox" aria-checked={f.idNote} onClick={() => set("idNote", !f.idNote)}>{t("vl.idNote")}</button></li></ul>
          : <p className="vl-sub">{t("vl.idWait")}</p>}</>}

      {(err || note) && <p className={err ? "bst-fail" : "vl-note"} role="status">{err || note}</p>}
      <button type="submit" className="mk-go vl-go" disabled={busy}>{t("vl.save")}</button>
    </form>
  );
}

/** Was die Sofortmeldung braucht, zum Kopieren, und der Vermerk, dass sie raus ist. */
function Sofort({ p, number, busy, day, onMark }: { p: Person; number: string; busy: boolean; day: (iso: string) => string; onMark: (on: boolean) => void }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  const f = p.form;
  const rows: [string, string][] = [
    [t("vl.firstName"), p.name], [t("vl.number"), number], [t("vl.start"), p.startDate ? day(p.startDate) : ""],
    ...(f.social ? [[t("vl.social.DE"), f.social]] as [string, string][] : [[t("vl.f.birth"), f.birth ? day(f.birth) : ""], [t("vl.birthName"), f.birthName], [t("vl.birthPlace"), f.birthPlace], [t("vl.birthCountry"), f.birthCountry], [t("vl.f.address"), [f.street, `${f.zip} ${f.city}`.trim()].filter(Boolean).join(", ")]] as [string, string][]),
  ];
  return (
    <div className="vl-sofort">
      <h3>{t("vl.sofort")}</h3>
      <p className="vl-sub">{p.sofort ? t("vl.sofortAt", { day: day(p.sofort.at), name: p.sofort.by }) : t("vl.sofortText")}</p>
      <div className="vl-do">
        <button type="button" onClick={async () => { await navigator.clipboard.writeText(rows.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n")).then(() => setDone(true)).catch(() => undefined); }}>{t(done ? "vl.copied" : "vl.copy")}</button>
        <button type="button" role="checkbox" aria-checked={Boolean(p.sofort)} aria-pressed={Boolean(p.sofort)} disabled={busy} onClick={() => onMark(!p.sofort)}>{t("vl.sofortDone")}</button>
      </div>
    </div>
  );
}

function PolicyForm({ p, busy, err, onSave, onDrop }: { p: Partial<Policy>; busy: boolean; err: string; onSave: (b: Record<string, unknown>) => void; onDrop?: () => void }) {
  const { t } = useT();
  const [kind, setKind] = useState<PolicyKind>(p.kind || "haftpflicht");
  const [f, setF] = useState({ name: p.name || "", number: p.number || "", until: p.until || "", phone: p.phone || "" });
  const field = (k: keyof typeof f, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label className="vl-f"><span>{label}</span><input value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} maxLength={80} autoComplete="off" {...more} /></label>;
  return (
    <form className="mk-form vl-form" onSubmit={(e) => { e.preventDefault(); onSave({ id: p.id, kind, ...f }); }}>
      <h2>{t("vl.insurance")}</h2>
      <div className="nb-chips" role="radiogroup" aria-label={t("vl.firm")}>{POLICY_KINDS.map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} aria-pressed={kind === k} onClick={() => setKind(k)}>{t(`vl.pk.${k}`)}</button>)}</div>
      {field("name", t("vl.pName"))}
      {field("number", t("vl.pNumber"))}
      {field("until", t("vl.pUntil"), { type: "date" })}
      {field("phone", t("vl.pPhone"), { type: "tel" })}
      {err && <p className="bst-fail" role="alert">{err}</p>}
      <button type="submit" className="mk-go vl-go" disabled={busy || f.name.trim().length < 2}>{t("vl.save")}</button>
      {onDrop && <button type="button" className="vl-drop" disabled={busy} onClick={onDrop}>{t("vl.remove")}</button>}
    </form>
  );
}
