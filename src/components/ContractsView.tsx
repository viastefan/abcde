"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CONTRACT_SERVICES,
  formatEuro,
  type Contract,
  type ContractService,
  type JobSite,
} from "@/lib/types";
import { contractHint, contractStatus, dateDe, earliestEnd, monthlyValue, portfolio } from "@/lib/contracts";
import type { SavedDoc } from "@/lib/templates";
import ObjectIcon from "./ObjectIcon";
import Sheet from "./Sheet";
import { EmptyState } from "./UiStates";
import { DateInput } from "./TimeField";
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
  rhythm: "Mo bis Fr",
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
      setError(d.error || "Das hat nicht geklappt. Bitte noch einmal.");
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

  return (
    <section className="lg:max-w-4xl">
      {/* Überblick: Monatswert der aktiven Verträge, darunter eine Zeile. */}
      <div className="contract-sum mt-2 rounded-[30px] p-6">
        <p className="font-display text-[44px] font-extrabold leading-none tabular-nums tracking-[-0.04em]">
          {formatEuro(sum.value)}
        </p>
        <h3 className="mt-2 text-[17px] font-bold tracking-tight">
          im Monat aus {sum.active} {sum.active === 1 ? "aktivem Vertrag" : "aktiven Verträgen"}
        </h3>
        {sum.ending > 0 && (
          <span className="tg tg-red mt-4 inline-flex">
            {sum.ending} {sum.ending === 1 ? "Vertrag endet" : "Verträge enden"} in den nächsten 60 Tagen
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            setError("");
            setEditing({ id: null, draft: emptyDraft() });
          }}
          className="mt-5 flex h-[52px] w-full items-center justify-center rounded-full bg-ink text-[16px] font-bold text-paper transition active:opacity-80 sm:w-auto sm:px-8"
        >
          Vertrag anlegen
        </button>
        <button
          type="button"
          onClick={() => setTemplates({ doc: null })}
          className="mt-2 flex h-12 w-full items-center justify-center rounded-full bg-fill text-[15.5px] font-bold text-ink transition active:opacity-80 sm:ml-2 sm:inline-flex sm:w-auto sm:px-7"
        >
          Aus Vorlage erstellen
        </button>
      </div>

      {contracts.length > 0 && (
        <div className="mt-6 flex gap-2" role="tablist" aria-label="Verträge filtern">
          {(
            [
              ["aktiv", "Aktiv"],
              ["gekuendigt", "Gekündigt"],
              ["alle", "Alle"],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={filter === id}
              onClick={() => setFilter(id)}
              className={`rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors ${filter === id ? "sel-on" : "text-soft"}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {loaded && contracts.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="Noch keine Verträge." />
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-2.5 xl:grid xl:grid-cols-2">
          {shown.map((c) => {
            const hint = contractHint(c);
            const value = monthlyValue(c);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setConfirmDelete(false);
                    setOpenId(c.id);
                  }}
                  className="contract-row flex w-full items-center gap-3.5 rounded-[24px] p-4 text-left transition active:opacity-80"
                >
                  <ObjectIcon name={c.site || c.client} size={44} />
                  <span className="min-w-0 flex-1">
                    <h3 className="truncate text-[17px] font-bold tracking-tight">{c.client}</h3>
                    {hint && <span className={`tg tg-${hint.tone} mt-1.5 inline-flex`}>{hint.text}</span>}
                  </span>
                  <span className="shrink-0 text-right text-[17px] font-extrabold tabular-nums">
                    {value > 0 ? formatEuro(value) : c.billing === "pauschal" ? "" : `${formatEuro(c.hourlyRate)}/h`}
                  </span>
                </button>
              </li>
            );
          })}
          {shown.length === 0 && contracts.length > 0 && (
            <li className="px-1 py-6 text-center text-[15px] font-semibold text-soft">Hier steht gerade nichts.</li>
          )}
        </ul>
      )}

      {docs.length > 0 && (
        <div className="mt-8">
          <h3 className="px-1 text-[19px] font-bold tracking-tight">Dokumente aus Vorlagen</h3>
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
                      Gespeichert am{" "}
                      {new Date(doc.updatedAt || doc.createdAt).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" })}
                      {doc.contractId ? ", mit Vertrags-Entwurf" : ""}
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

      {/* Detail */}
      <Sheet open={Boolean(open)} onClose={() => setOpenId(null)} label={open?.client || "Vertrag"}>
        {open && (
          <div className="flex flex-col gap-5 pb-2">
            <div className="flex items-center gap-3.5 pr-12">
              <ObjectIcon name={open.site || open.client} size={48} />
              <div className="min-w-0">
                <h2 className="truncate text-[24px] font-extrabold leading-tight tracking-tight">{open.client}</h2>
                {(() => {
                  const h = contractHint(open);
                  return h ? <span className={`tg tg-${h.tone} mt-1 inline-flex`}>{h.text}</span> : null;
                })()}
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-2">
              {[
                ["Monatswert", monthlyValue(open) > 0 ? formatEuro(monthlyValue(open)) : "offen"],
                [
                  "Abrechnung",
                  open.billing === "pauschal" ? `${formatEuro(open.monthlyFee || 0)} Pauschale` : `${formatEuro(open.hourlyRate)} je Stunde`,
                ],
                ["Objekt", open.site || "kein Objekt"],
                ["Leistung", CONTRACT_SERVICES[open.service || "unterhalt"]],
                ["Turnus", open.rhythm || "nicht festgelegt"],
                ["Stunden im Monat", open.hoursPerMonth ? `${String(open.hoursPerMonth).replace(".", ",")} Std.` : "nicht geplant"],
                ["Beginn", open.startDate ? dateDe(open.startDate) : "offen"],
                ["Ende", open.endDate ? dateDe(open.endDate) : "unbefristet"],
                ["Kündigungsfrist", open.noticeMonths !== undefined ? `${open.noticeMonths} ${open.noticeMonths === 1 ? "Monat" : "Monate"}` : "keine"],
                ["Ansprechpartner", open.contactName || open.contactEmail || "keiner"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-fill px-4 py-3">
                  <dt className="text-[14px] font-semibold text-soft">{k}</dt>
                  <dd className="mt-0.5 truncate text-[16px] font-bold">{v}</dd>
                </div>
              ))}
            </dl>
            {open.note && <p className="rounded-2xl bg-fill px-4 py-3 text-[15px] font-medium">{open.note}</p>}
            {error && <p className="px-1 text-[15px] font-semibold text-danger">{error}</p>}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setOpenId(null);
                  setEditing({ id: open.id, draft: toDraft(open) });
                }}
                className="flex h-[52px] items-center justify-center rounded-full bg-ink text-[16px] font-bold text-paper transition active:opacity-80"
              >
                Bearbeiten
              </button>
              <a
                href={`/api/contracts/pdf?id=${encodeURIComponent(open.id)}`}
                download
                className="flex h-12 items-center justify-center rounded-full bg-fill text-[15.5px] font-bold text-ink transition active:opacity-80"
              >
                Als PDF laden
              </a>
              {contractStatus(open) === "entwurf" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void call("PATCH", { action: "activate", id: open.id })}
                  className="flex h-12 items-center justify-center rounded-full bg-fill text-[15.5px] font-bold text-ink transition active:opacity-80"
                >
                  Als aktiv markieren
                </button>
              )}
              {contractStatus(open) === "aktiv" && (
                <button
                  type="button"
                  onClick={() => setCancelFor({ id: open.id, end: earliestEnd(open) })}
                  className="flex h-12 items-center justify-center rounded-full bg-fill text-[15.5px] font-bold text-ink transition active:opacity-80"
                >
                  Kündigen
                </button>
              )}
              {contractStatus(open) === "gekuendigt" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void call("PATCH", { action: "activate", id: open.id })}
                  className="flex h-12 items-center justify-center rounded-full bg-fill text-[15.5px] font-bold text-ink transition active:opacity-80"
                >
                  Kündigung zurücknehmen
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (!confirmDelete) {
                    setConfirmDelete(true);
                    return;
                  }
                  if (await call("PATCH", { action: "delete", id: open.id })) setOpenId(null);
                }}
                className="flex h-11 items-center justify-center rounded-full text-[15px] font-bold text-danger transition active:opacity-70"
              >
                {confirmDelete ? "Wirklich löschen?" : "Löschen"}
              </button>
            </div>
          </div>
        )}
      </Sheet>

      {/* Kündigen */}
      <Sheet open={Boolean(cancelFor)} onClose={() => setCancelFor(null)} label="Kündigen">
        {cancelFor && (
          <div className="flex flex-col gap-4 pb-2">
            <h2 className="pr-12 text-[24px] font-extrabold tracking-tight">Vertrag kündigen</h2>
            <label className="block">
              <Label>Endet am</Label>
              <DateInput
                
                value={cancelFor.end}
                onChange={(e) => setCancelFor({ ...cancelFor, end: e.target.value })}
                className={field}
              />
            </label>
            <p className="px-1 text-[15px] font-medium text-soft">
              Frühestes Ende nach Frist: {dateDe(earliestEnd(contracts.find((c) => c.id === cancelFor.id) || ({} as Contract)))}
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
              {busy ? "Wird gekündigt …" : "Kündigung speichern"}
            </button>
          </div>
        )}
      </Sheet>

      {/* Anlegen / Bearbeiten */}
      <Sheet open={Boolean(editing)} onClose={() => setEditing(null)} label={editing?.id ? "Vertrag bearbeiten" : "Vertrag anlegen"} size="lg">
        {d && (
          <div className="flex flex-col gap-5 pb-2">
            <h2 className="pr-12 text-[24px] font-extrabold tracking-tight">{editing?.id ? "Vertrag bearbeiten" : "Neuer Vertrag"}</h2>

            <label className="block">
              <Label>Kunde</Label>
              <input value={d.client} onChange={(e) => setD({ client: e.target.value })} placeholder="z. B. Praxis Dr. Sommer" className={field} />
            </label>

            {sites.length > 0 && (
              <div>
                <Label>Objekt</Label>
                <div className="flex flex-wrap gap-2">
                  {[{ id: "", label: "Keins" }, ...sites.map((s) => ({ id: s.name, label: s.name }))].map((o) => (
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
              <Label>Leistung</Label>
              <Chips
                value={d.service}
                options={(Object.keys(CONTRACT_SERVICES) as ContractService[]).map((k) => ({ id: k, label: CONTRACT_SERVICES[k] }))}
                onChange={(v) => setD({ service: v })}
              />
            </div>

            <div>
              <Label>Abrechnung</Label>
              <Chips
                value={d.billing}
                options={[
                  { id: "stunden", label: "Nach Stunden" },
                  { id: "pauschal", label: "Monatspauschale" },
                ]}
                onChange={(v) => setD({ billing: v })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              {d.billing === "stunden" ? (
                <label className="block min-w-0">
                  <Label>Euro je Stunde</Label>
                  <input value={d.hourlyRate} onChange={(e) => setD({ hourlyRate: e.target.value })} inputMode="decimal" placeholder="32,50" className={field} />
                </label>
              ) : (
                <label className="block min-w-0">
                  <Label>Euro im Monat</Label>
                  <input value={d.monthlyFee} onChange={(e) => setD({ monthlyFee: e.target.value })} inputMode="decimal" placeholder="1.200" className={field} />
                </label>
              )}
              <label className="block min-w-0">
                <Label>Stunden im Monat</Label>
                <input value={d.hoursPerMonth} onChange={(e) => setD({ hoursPerMonth: e.target.value })} inputMode="decimal" placeholder="40" className={field} />
              </label>
            </div>

            <div>
              <Label>Turnus</Label>
              <Chips value={d.rhythm} options={RHYTHMS.map((r) => ({ id: r, label: r }))} onChange={(v) => setD({ rhythm: v })} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block min-w-0">
                <Label>Beginn</Label>
                <DateInput  value={d.startDate} onChange={(e) => setD({ startDate: e.target.value })} className={field} />
              </label>
              <label className="block min-w-0">
                <Label>Ende (optional)</Label>
                <DateInput  value={d.endDate} onChange={(e) => setD({ endDate: e.target.value })} className={field} />
              </label>
            </div>

            <div>
              <Label>Kündigungsfrist</Label>
              <Chips
                value={d.noticeMonths}
                options={NOTICE.map((n) => ({ id: n, label: `${n} ${n === "1" ? "Monat" : "Monate"}` }))}
                onChange={(v) => setD({ noticeMonths: v })}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block min-w-0">
                <Label>Ansprechpartner</Label>
                <input value={d.contactName} onChange={(e) => setD({ contactName: e.target.value })} placeholder="Name" className={field} />
              </label>
              <label className="block min-w-0">
                <Label>E-Mail</Label>
                <input value={d.contactEmail} onChange={(e) => setD({ contactEmail: e.target.value })} inputMode="email" placeholder="name@kunde.de" className={field} />
              </label>
            </div>

            <label className="block">
              <Label>Notiz</Label>
              <textarea
                value={d.note}
                onChange={(e) => setD({ note: e.target.value })}
                rows={3}
                placeholder="z. B. Schlüssel beim Empfang"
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
              {busy ? "Wird gespeichert …" : editing?.id ? "Änderungen speichern" : "Vertrag anlegen"}
            </button>
          </div>
        )}
      </Sheet>
    </section>
  );
}
