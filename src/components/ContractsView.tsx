"use client";

import SubFilter from "./SubFilter";
import { useEffect, useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useSiteColors } from "@/lib/site-look";
import {
  CONTRACT_SERVICES,
  type Contract,
  type ContractService,
  type JobSite,
} from "@/lib/types";
import { contractHint, contractStatus, earliestEnd, monthlyValue, portfolio } from "@/lib/contracts";
import type { SavedDoc } from "@/lib/templates";
import ObjectIcon from "./ObjectIcon";
import PageHero from "./PageHero";
import Sheet from "./Sheet";
import { DateInput } from "./TimeField";
import Agreements from "./Agreements";
import TemplatesSheet from "./TemplatesSheet";

/**
 * Verträge (Ausbau 13.12.2026): Kundenverträge eines Reinigungsbetriebs —
 * Kunde, Objekt, Leistung, Abrechnung nach Stunden oder als Monats-
 * pauschale, Turnus, Laufzeit, Kündigungsfrist, Ansprechpartner.
 * Oben der Monatswert aller aktiven Verträge, darunter je Vertrag eine
 * Zeile mit genau einem Zustand. Anlegen, Bearbeiten, Kündigen und
 * Löschen laufen in Sheets; gerechnet wird in lib/contracts.ts.
 */

type Filter = "aktiv" | "gekuendigt" | "alle";
type Draft = {
  client: string;
  site: string;
  service: ContractService;
  billing: "stunden" | "pauschal";
  hourlyRate: string;
  monthlyFee: string;
  hoursPerMonth: string;
  rhythm: string;
  startDate: string;
  endDate: string;
  noticeMonths: string;
  contactName: string;
  contactEmail: string;
  note: string;
};

const RHYTHMS = ["Mo bis Fr", "Wöchentlich", "Alle 14 Tage", "Monatlich", "Nach Bedarf"];
const NOTICE = ["1", "3", "6"];

const emptyDraft = (): Draft => ({
  client: "",
  site: "",
  service: "unterhalt",
  billing: "stunden",
  hourlyRate: "",
  monthlyFee: "",
  hoursPerMonth: "",
  rhythm: RHYTHMS[0],
  startDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  noticeMonths: "3",
  contactName: "",
  contactEmail: "",
  note: "",
});

function toDraft(c: Contract): Draft {
  const n = (v?: number) => (v === undefined || v === null ? "" : String(v).replace(".", ","));
  return {
    client: c.client,
    site: c.site || "",
    service: c.service || "unterhalt",
    billing: c.billing || "stunden",
    hourlyRate: c.hourlyRate ? n(c.hourlyRate) : "",
    monthlyFee: n(c.monthlyFee),
    hoursPerMonth: n(c.hoursPerMonth),
    rhythm: c.rhythm || "",
    startDate: c.startDate || "",
    endDate: c.endDate || "",
    noticeMonths: c.noticeMonths !== undefined ? String(c.noticeMonths) : "",
    contactName: c.contactName || "",
    contactEmail: c.contactEmail || "",
    note: c.note || "",
  };
}

const field =
  "block w-full min-w-0 max-w-full appearance-none rounded-2xl bg-fill px-4 py-3.5 text-[16px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-faint focus:ring-2 focus:ring-ink/40";

function Label({ children }: { children: React.ReactNode }) {
  return <span className="mb-1.5 block px-1 text-[14px] font-semibold text-soft">{children}</span>;
}

function Chips<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors ${value === o.id ? "sel-on" : "bg-fill text-soft"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function ContractsView() {
  const { t, locale } = useT();
  const color = useSiteColors();
  const [wide, setWide] = useState<boolean | null>(null);
  useEffect(() => {
    const q = window.matchMedia("(min-width: 1180px)");
    const on = () => setWide(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [sites, setSites] = useState<JobSite[]>([]);
  const [companyName, setCompanyName] = useState("");
  const [docs, setDocs] = useState<SavedDoc[]>([]);
  const [templates, setTemplates] = useState<{ doc: SavedDoc | null } | null>(null);
  const [filter, setFilter] = useState<Filter>("aktiv");
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [cancelFor, setCancelFor] = useState<{ id: string; end: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch("/api/contracts", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setContracts((await res.json()).contracts || []);
    setLoaded(true);
  }
  async function loadDocs() {
    const r = await fetch("/api/templates/docs", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setDocs((await r.json()).docs || []);
  }
  useEffect(() => {
    void load();
    void loadDocs();
    void (async () => {
      const r = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      if (!r?.ok) return;
      const c = (await r.json()).company;
      setSites(c?.sites || []);
      setCompanyName(c?.name || "");
    })();
  }, []);

  const sum = useMemo(() => portfolio(contracts), [contracts]);
  const shown = contracts
    .filter((c) => {
      const st = contractStatus(c);
      if (filter === "aktiv") return st === "aktiv" || st === "entwurf";
      if (filter === "gekuendigt") return st === "gekuendigt" || st === "beendet";
      return true;
    })
    .sort((a, b) => monthlyValue(b) - monthlyValue(a) || a.client.localeCompare(b.client));
  const open = contracts.find((c) => c.id === openId) || null;

  async function call(method: "POST" | "PATCH", body: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    setError("");
    const res = await fetch("/api/contracts", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const d = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) {
      setError(d.error || t("ko.failed"));
      return false;
    }
    await load();
    return true;
  }

  async function save() {
    if (!editing) return;
    const d = editing.draft;
    const payload = {
      ...d,
      hourlyRate: d.billing === "stunden" ? d.hourlyRate : d.hourlyRate || undefined,
      monthlyFee: d.billing === "pauschal" ? d.monthlyFee : undefined,
    };
    const ok = editing.id
      ? await call("PATCH", { action: "update", id: editing.id, ...payload })
      : await call("POST", payload);
    if (ok) setEditing(null);
  }

  const d = editing?.draft;
  const setD = (patch: Partial<Draft>) => setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...patch } } : e));
  const canSave = Boolean(
    d && d.client.trim() && (d.billing === "stunden" ? d.hourlyRate.trim() : d.monthlyFee.trim()),
  );

  const eur = (n: number) => n.toLocaleString(locale, { style: "currency", currency: "EUR", ...(n % 1 ? {} : { maximumFractionDigits: 0 }) });
  const dat = (iso?: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "");
  const rhythm = (r: string) => (RHYTHMS.includes(r) ? t(`ctr.r.${RHYTHMS.indexOf(r)}`) : r);
  const hint = (h: NonNullable<ReturnType<typeof contractHint>>) => t(`ctr.h.${h.key}`, { n: h.days ?? 0, date: dat(h.date) });
  const add = () => { setError(""); setEditing({ id: null, draft: emptyDraft() }); };

  /** Ein Vertrag im Ganzen: rechts neben der Liste, am Handy im Fenster. */
  const detail = (c: Contract) => {
    const h = contractHint(c);
    const st = contractStatus(c);
    const facts: [string, string][] = [
      ["ctr.billing", c.billing === "pauschal" ? t("ctr.flat", { n: eur(c.monthlyFee || 0) }) : t("ctr.perH", { n: eur(c.hourlyRate) })],
      ["ctr.hours", c.hoursPerMonth ? `${c.hoursPerMonth.toLocaleString(locale)} h` : ""],
      ["ctr.service", t(`ctr.s.${c.service || "unterhalt"}`)],
      ["ctr.rhythm", c.rhythm ? rhythm(c.rhythm) : ""],
      ["ctr.site", c.site || ""],
      ["ctr.start", dat(c.startDate)],
      ["ctr.end", c.endDate ? dat(c.endDate) : t("ctr.openEnd")],
      ["ctr.notice", c.noticeMonths !== undefined ? t(c.noticeMonths === 1 ? "ctr.month1" : "ctr.monthN", { n: c.noticeMonths }) : ""],
      ["ctr.contact", c.contactName || c.contactEmail || ""],
    ];
    return (
      <div className="ctr-d">
        <ObjectIcon name={c.site || c.client} size={64} />
        <h3>{c.client}</h3>
        {h && <p className={`is-${h.tone}`}>{hint(h)}</p>}
        {monthlyValue(c) > 0 && <p className="ctr-big"><b>{eur(monthlyValue(c))}</b>{t("ctr.aMonth")}</p>}
        <dl>{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}</dl>
        {c.note && <p className="ctr-note">{c.note}</p>}
        {error && <p className="sd-err" role="alert">{error}</p>}
        <div className="ctr-do">
          <button type="button" className="is-main" onClick={() => { setError(""); if (!wide) setOpenId(null); setEditing({ id: c.id, draft: toDraft(c) }); }}>{t("ctr.edit")}</button>
          <a href={`/api/contracts/pdf?id=${encodeURIComponent(c.id)}`} download>{t("ctr.pdf")}</a>
          {st === "aktiv" && <button type="button" onClick={() => setCancelFor({ id: c.id, end: earliestEnd(c) })}>{t("ctr.cancel")}</button>}
          {(st === "entwurf" || st === "gekuendigt") && <button type="button" disabled={busy} onClick={() => void call("PATCH", { action: "activate", id: c.id })}>{t(st === "entwurf" ? "ctr.activate" : "ctr.uncancel")}</button>}
          <button type="button" className="is-red" disabled={busy} onClick={async () => { if (!confirmDelete) return setConfirmDelete(true); if (await call("PATCH", { action: "delete", id: c.id })) setOpenId(null); }}>{t(confirmDelete ? "ctr.reallyDelete" : "ctr.delete")}</button>
        </div>
      </div>
    );
  };

  return (
    <section className="ctr">
      {loaded && contracts.length === 0 ? (
        <PageHero icon="vertrag" title={t("ctr.empty")} text={t("ctr.emptySub")}>
          <button type="button" onClick={add}>{t("ctr.new")}</button>
          <button type="button" className="is-quiet" onClick={() => setTemplates({ doc: null })}>{t("ctr.template")}</button>
        </PageHero>
      ) : loaded && (
        <>
          <header className="ctr-top">
            <p><b>{eur(sum.value)}</b>{t(sum.active === 1 ? "ctr.sum1" : "ctr.sumN", { n: sum.active })}</p>
            <div>
              <button type="button" onClick={() => setTemplates({ doc: null })}>{t("ctr.template")}</button>
              <button type="button" className="is-main" onClick={add}>{t("ctr.new")}</button>
            </div>
          </header>
          {sum.value > 0 && (
            <div className="ctr-bar" aria-hidden>
              {[...contracts].filter((c) => contractStatus(c) === "aktiv" && monthlyValue(c) > 0).sort((x, y) => monthlyValue(y) - monthlyValue(x)).map((c, i) => <i key={c.id} style={{ flexGrow: monthlyValue(c), background: color(c.site || c.client), animationDelay: `${i * 70}ms` }} />)}
            </div>
          )}
          <SubFilter
            label={t("section.contracts")}
            value={filter}
            base="__"
            options={(["aktiv", "gekuendigt", "alle"] as Filter[]).map((id) => ({ id, label: t(`ctr.f.${id}`) }))}
            onPick={(id) => setFilter(id as Filter)}
            fallback={
              <div className="ctr-seg" role="tablist" aria-label={t("section.contracts")}>
            {(["aktiv", "gekuendigt", "alle"] as Filter[]).map((id) => <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}>{t(`ctr.f.${id}`)}</button>)}
          </div>
            }
          />
          <div className={`ctr-body ${open && wide ? "has-side" : ""}`}>
            <ul className="ctr-list">
              {shown.map((c) => {
                const h = contractHint(c);
                const value = monthlyValue(c);
                return (
                  <li key={c.id}>
                    <button type="button" className={openId === c.id ? "is-on" : ""} onClick={() => { setError(""); setConfirmDelete(false); setOpenId(wide && openId === c.id ? null : c.id); }}>
                      <ObjectIcon name={c.site || c.client} size={48} />
                      <span><b>{c.client}</b>{[t(`ctr.s.${c.service || "unterhalt"}`), c.rhythm && rhythm(c.rhythm)].filter(Boolean).join(", ")}</span>
                      <span className="ctr-val"><b>{value > 0 ? eur(value) : c.billing === "pauschal" ? "" : t("ctr.perH", { n: eur(c.hourlyRate) })}</b>{h && h.key !== "aktiv" && <em className={`is-${h.tone}`}>{hint(h)}</em>}</span>
                    </button>
                  </li>
                );
              })}
              {shown.length === 0 && <li className="ctr-none">{t("ctr.none")}</li>}
            </ul>
            {wide && open && <aside className="ctr-side" key={open.id}>{detail(open)}</aside>}
          </div>
        </>
      )}

      <Agreements />
      {docs.length > 0 && (
        <div className="mt-8">
          <h3 className="px-1 text-[19px] font-bold tracking-tight">{t("ctr.docs")}</h3>
          <ul className="mt-3 flex flex-col gap-2.5 xl:grid xl:grid-cols-2">
            {docs.map((doc) => (
              <li key={doc.id}>
                <button
                  type="button"
                  onClick={() => setTemplates({ doc })}
                  className="docs-row flex w-full items-center gap-3.5 rounded-[24px] p-4 text-left transition active:opacity-80"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] font-bold tracking-tight">{doc.title}</span>
                    <span className="mt-0.5 block text-[14px] font-medium text-soft">
                      {t("ctr.savedOn", { date: dat((doc.updatedAt || doc.createdAt).slice(0, 10)) })}{doc.contractId ? `, ${t("ctr.withDraft")}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <TemplatesSheet
        open={Boolean(templates)}
        onClose={() => setTemplates(null)}
        doc={templates?.doc || null}
        companyName={companyName}
        sites={sites}
        onSaved={async () => {
          await Promise.all([loadDocs(), load()]);
        }}
      />

      <Sheet open={Boolean(open) && wide === false} onClose={() => setOpenId(null)} label={open?.client || t("section.contracts")}>
        {open && detail(open)}
      </Sheet>

      {/* Kündigen */}
      <Sheet open={Boolean(cancelFor)} onClose={() => setCancelFor(null)} label={t("ctr.cancelTitle")} onBack={open && wide === false ? () => setCancelFor(null) : undefined}>
        {cancelFor && (
          <div className="flex flex-col gap-4 pb-2">
            <h2 className="pr-12 text-[24px] font-extrabold tracking-tight">{t("ctr.cancelTitle")}</h2>
            <label className="block">
              <Label>{t("ctr.endsOn")}</Label>
              <DateInput
                
                value={cancelFor.end}
                onChange={(e) => setCancelFor({ ...cancelFor, end: e.target.value })}
                className={field}
              />
            </label>
            <p className="px-1 text-[15px] font-medium text-soft">
              {t("ctr.earliest", { date: dat(earliestEnd(contracts.find((c) => c.id === cancelFor.id) || ({} as Contract))) })}
            </p>
            {error && <p className="px-1 text-[15px] font-semibold text-danger">{error}</p>}
            <button
              type="button"
              disabled={busy || !cancelFor.end}
              onClick={async () => {
                if (await call("PATCH", { action: "cancel", id: cancelFor.id, endDate: cancelFor.end })) setCancelFor(null);
              }}
              className="flex h-[52px] items-center justify-center rounded-full bg-ink text-[16px] font-bold text-paper transition active:opacity-80 disabled:opacity-50"
            >
              {t(busy ? "ctr.saving" : "ctr.saveCancel")}
            </button>
          </div>
        )}
      </Sheet>

      {/* Anlegen / Bearbeiten */}
      <Sheet open={Boolean(editing)} onClose={() => setEditing(null)} label={t(editing?.id ? "ctr.editTitle" : "ctr.newTitle")} size="lg" onBack={open && wide === false ? () => setEditing(null) : undefined}>
        {d && (
          <div className="flex flex-col gap-5 pb-2">
            <h2 className="pr-12 text-[24px] font-extrabold tracking-tight">{t(editing?.id ? "ctr.editTitle" : "ctr.newTitle")}</h2>

            <label className="block">
              <Label>{t("ctr.client")}</Label>
              <input value={d.client} onChange={(e) => setD({ client: e.target.value })} placeholder={t("ctr.phClient")} className={field} />
            </label>

            {sites.length > 0 && (
              <div>
                <Label>{t("ctr.site")}</Label>
                <div className="flex flex-wrap gap-2">
                  {[{ id: "", label: t("ctr.noSite") }, ...sites.map((s) => ({ id: s.name, label: s.name }))].map((o) => (
                    <button
                      key={o.id || "none"}
                      type="button"
                      onClick={() => setD({ site: o.id, client: d.client || o.id })}
                      className={`rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors ${d.site === o.id ? "sel-on" : "bg-fill text-soft"}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <Label>{t("ctr.service")}</Label>
              <Chips
                value={d.service}
                options={(Object.keys(CONTRACT_SERVICES) as ContractService[]).map((k) => ({ id: k, label: t(`ctr.s.${k}`) }))}
                onChange={(v) => setD({ service: v })}
              />
            </div>

            <div>
              <Label>{t("ctr.billing")}</Label>
              <Chips
                value={d.billing}
                options={[
                  { id: "stunden", label: t("ctr.byHour") },
                  { id: "pauschal", label: t("ctr.byFlat") },
                ]}
                onChange={(v) => setD({ billing: v })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              {d.billing === "stunden" ? (
                <label className="block min-w-0">
                  <Label>{t("ctr.eurH")}</Label>
                  <input value={d.hourlyRate} onChange={(e) => setD({ hourlyRate: e.target.value })} inputMode="decimal" placeholder="32,50" className={field} />
                </label>
              ) : (
                <label className="block min-w-0">
                  <Label>{t("ctr.eurM")}</Label>
                  <input value={d.monthlyFee} onChange={(e) => setD({ monthlyFee: e.target.value })} inputMode="decimal" placeholder="1.200" className={field} />
                </label>
              )}
              <label className="block min-w-0">
                <Label>{t("ctr.hours")}</Label>
                <input value={d.hoursPerMonth} onChange={(e) => setD({ hoursPerMonth: e.target.value })} inputMode="decimal" placeholder="40" className={field} />
              </label>
            </div>

            <div>
              <Label>{t("ctr.rhythm")}</Label>
              <Chips value={d.rhythm} options={RHYTHMS.map((r) => ({ id: r, label: rhythm(r) }))} onChange={(v) => setD({ rhythm: v })} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block min-w-0">
                <Label>{t("ctr.start")}</Label>
                <DateInput  value={d.startDate} onChange={(e) => setD({ startDate: e.target.value })} className={field} />
              </label>
              <label className="block min-w-0">
                <Label>{t("ctr.endOpt")}</Label>
                <DateInput  value={d.endDate} onChange={(e) => setD({ endDate: e.target.value })} className={field} />
              </label>
            </div>

            <div>
              <Label>{t("ctr.notice")}</Label>
              <Chips
                value={d.noticeMonths}
                options={NOTICE.map((n) => ({ id: n, label: t(n === "1" ? "ctr.month1" : "ctr.monthN", { n }) }))}
                onChange={(v) => setD({ noticeMonths: v })}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block min-w-0">
                <Label>{t("ctr.contact")}</Label>
                <input value={d.contactName} onChange={(e) => setD({ contactName: e.target.value })} placeholder={t("ctr.phName")} className={field} />
              </label>
              <label className="block min-w-0">
                <Label>{t("ctr.mail")}</Label>
                <input value={d.contactEmail} onChange={(e) => setD({ contactEmail: e.target.value })} inputMode="email" placeholder="name@kunde.de" className={field} />
              </label>
            </div>

            <label className="block">
              <Label>{t("ctr.note")}</Label>
              <textarea
                value={d.note}
                onChange={(e) => setD({ note: e.target.value })}
                rows={3}
                placeholder={t("ctr.phNote")}
                className={`${field} resize-none`}
              />
            </label>

            {error && <p className="px-1 text-[15px] font-semibold text-danger">{error}</p>}
            <button
              type="button"
              disabled={busy || !canSave}
              onClick={() => void save()}
              className="flex h-[52px] items-center justify-center rounded-full bg-ink text-[16px] font-bold text-paper transition active:opacity-80 disabled:opacity-40"
            >
              {t(busy ? "ctr.saving" : editing?.id ? "ctr.save" : "ctr.new")}
            </button>
          </div>
        )}
      </Sheet>
    </section>
  );
}
