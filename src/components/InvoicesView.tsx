"use client";

/**
 * Rechnungen (Stefan, 15.12.2026): oben, was noch offen ist, darunter die
 * Rechnungen mit genau einem Stand. Rechts liegt die gewählte Rechnung als Blatt
 * mit Positionen und dem einen nächsten Schritt (senden, dann bezahlt). Am Handy
 * liegt das Blatt im Fenster. Gesendet wird nur auf Knopfdruck, nie von allein.
 */
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { Contract, Invoice } from "@/lib/types";
import ObjectIcon from "./ObjectIcon";
import PageHero from "./PageHero";
import Sheet from "./Sheet";
import { DateInput } from "./TimeField";

type State = "draft" | "open" | "late" | "paid";
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const month = (shift: number) => { const n = new Date(); return { from: key(new Date(n.getFullYear(), n.getMonth() + shift, 1)), to: key(new Date(n.getFullYear(), n.getMonth() + shift + 1, 0)) }; };
/** Ohne eigenes Zahlungsziel gelten 14 Tage ab Versand. */
const dueOf = (i: Invoice) => i.dueDate || key(new Date(Date.parse(i.sentAt || i.createdAt) + 14 * 86_400_000));
const stateOf = (i: Invoice): State => (i.status === "open" && dueOf(i) < key(new Date()) ? "late" : i.status);
const TONE = { draft: "grey", open: "blue", late: "red", paid: "green" } as const;

export default function InvoicesView() {
  const { t, locale } = useT();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [list, setList] = useState<Invoice[] | null>(null);
  const [wide, setWide] = useState<boolean | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [draft, setDraft] = useState({ contract: "", ...month(0) });
  const [ex, setEx] = useState(month(0));
  const [mail, setMail] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  /** So viele Schichten fehlen auf der neuen Rechnung, weil sie noch niemand freigegeben hat. */
  const [waiting, setWaiting] = useState(0);

  async function load() {
    const [c, i] = await Promise.all(["/api/contracts", "/api/invoices"].map((u): Promise<{ contracts?: Contract[]; invoices?: Invoice[] }> => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))));
    setContracts(c.contracts || []);
    setList(i.invoices || []);
  }
  useEffect(() => {
    void load();
    const q = window.matchMedia("(min-width: 1180px)");
    const on = () => setWide(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);

  const eur = (n: number) => n.toLocaleString(locale, { style: "currency", currency: "EUR" });
  const dat = (iso: string, year = false) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) });
  const rows = list || [];
  const sum = (l: Invoice[]) => l.reduce((a, i) => a + i.totalGross, 0);
  const of = (...s: State[]) => rows.filter((i) => s.includes(stateOf(i)));
  const paidYear = of("paid").filter((i) => i.createdAt.slice(0, 4) === String(new Date().getFullYear()));
  const open = rows.find((i) => i.id === openId) || null;
  const contractOf = (i: Invoice) => contracts.find((c) => c.id === i.contractId);
  const show = (i: Invoice, open = 0) => { setErr(""); setWaiting(open); setSure(false); setMaking(false); setMail(i.sentTo || contractOf(i)?.contactEmail || ""); setOpenId(i.id); };
  const make = () => { setErr(""); setOpenId(null); setDraft({ ...draft, contract: contracts.some((c) => c.id === draft.contract) ? draft.contract : contracts[0]?.id || "" }); setMaking(true); };

  async function call(url: string, method: string, body: unknown) {
    setBusy(true);
    setErr("");
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok) await load(); else setErr(d.error || t("ko.failed"));
    setBusy(false);
    return r?.ok ? d : null;
  }
  const patch = (id: string, body: object) => call("/api/invoices", "PATCH", { id, ...body });

  const form = (
    <div className="inv-new">
      <h3>{t("inv.new")}</h3>
      <div className="inv-pick" role="radiogroup" aria-label={t("section.contracts")}>
        {contracts.map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={draft.contract === c.id} onClick={() => setDraft({ ...draft, contract: c.id })}>
            <ObjectIcon name={c.site || c.client} size={40} />
            <span><b>{c.client}</b>{c.billing === "pauschal" ? t("ctr.flat", { n: eur(c.monthlyFee || 0) }) : t("ctr.perH", { n: eur(c.hourlyRate) })}</span>
          </button>
        ))}
      </div>
      <div className="inv-quick">{([[0, "inv.thisMonth"], [-1, "inv.lastMonth"]] as const).map(([m, k]) => <button key={k} type="button" aria-pressed={draft.from === month(m).from && draft.to === month(m).to} onClick={() => setDraft({ ...draft, ...month(m) })}>{t(k)}</button>)}</div>
      <div className="inv-dates">
        <DateInput className="inv-date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} aria-label={t("inv.from")} />
        <DateInput className="inv-date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} aria-label={t("inv.to")} />
      </div>
      {err && <p className="sd-err" role="alert">{err}</p>}
      <button type="button" className="inv-go" disabled={busy || !draft.contract} onClick={async () => { const d = await call("/api/invoices", "POST", { contractId: draft.contract, from: draft.from, to: draft.to }); if (d?.invoice) show(d.invoice, d.waiting || 0); }}>{t("inv.make")}</button>
    </div>
  );

  const paper = (i: Invoice) => {
    const s = stateOf(i);
    return (
      <div className="inv-d">
        <div className="inv-paper">
          <header><span>{i.number}</span><em className={`is-${TONE[s]}`}>{t(`inv.s.${s}`)}</em></header>
          <h3>{i.client}</h3>
          <p>{dat(i.periodFrom)} {t("absence.until")} {dat(i.periodTo, true)}</p>
          <ul>
            {i.items.slice(0, 8).map((x, n) => <li key={n}><span>{x.description.replace(/ — /g, ", ")}{contractOf(i)?.billing !== "pauschal" && <small>{x.hours.toLocaleString(locale)} h × {eur(x.rate)}</small>}</span><b>{eur(x.amount)}</b></li>)}
            {i.items.length > 8 && <li><span>{t("inv.more", { n: i.items.length - 8 })}</span><b>{eur(i.items.slice(8).reduce((a, x) => a + x.amount, 0))}</b></li>}
          </ul>
          <dl>
            <div><dt>{t("inv.net")}</dt><dd>{eur(i.totalNet)}</dd></div>
            {i.vatRate > 0 && <div><dt>{t("inv.vat", { n: i.vatRate })}</dt><dd>{eur(i.totalVat)}</dd></div>}
            <div className="is-sum"><dt>{t("inv.total")}</dt><dd>{eur(i.totalGross)}</dd></div>
          </dl>
          {s !== "draft" && s !== "paid" && <p>{t("inv.due", { date: dat(dueOf(i), true) })}{i.sentTo ? `, ${t("inv.sentTo", { to: i.sentTo })}` : ""}</p>}
        </div>
        {s !== "paid" && (
          <div className="inv-mail">
            <input type="email" value={mail} onChange={(e) => setMail(e.target.value)} placeholder={t("inv.mail")} aria-label={t("inv.mail")} />
            <button type="button" disabled={busy || !/^\S+@\S+\.\S+$/.test(mail.trim())} onClick={() => void call("/api/invoices/send", "POST", { id: i.id, to: mail.trim() })}>{t(i.sentAt ? "inv.sendAgain" : "inv.send")}</button>
          </div>
        )}
        {waiting > 0 && <p className="sd-err" role="status">{t("inv.waiting", { n: waiting })}</p>}
        {err && <p className="sd-err" role="alert">{err}</p>}
        <div className="ctr-do">
          {i.status === "open" && <button type="button" className="is-main" disabled={busy} onClick={() => void patch(i.id, { action: "status", status: "paid" })}>{t("inv.markPaid")}</button>}
          {i.status === "draft" && <button type="button" disabled={busy} onClick={() => void patch(i.id, { action: "status", status: "open" })}>{t("inv.markSent")}</button>}
          {i.status === "paid" && <button type="button" disabled={busy} onClick={() => void patch(i.id, { action: "status", status: "open" })}>{t("inv.unpaid")}</button>}
          <a href={`/api/invoices/pdf?id=${i.id}`} download>{t("ctr.pdf")}</a>
          {i.status === "draft" && !i.sentAt && <button type="button" className="is-red" disabled={busy} onClick={async () => { if (!sure) return setSure(true); if (await patch(i.id, { action: "delete" })) setOpenId(null); }}>{t(sure ? "ctr.reallyDelete" : "ctr.delete")}</button>}
        </div>
      </div>
    );
  };

  const side = making ? form : open ? paper(open) : null;
  const go = () => window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "contracts" } }));
  if (!list || wide === null) return <div className="ko-wait" />;

  return (
    <section className="ctr inv">
      {rows.length === 0 && !making ? (
        <PageHero icon="rechnung" title={t(contracts.length ? "inv.first" : "inv.noContract")} text={t(contracts.length ? "inv.firstSub" : "inv.noContractSub")}>
          <button type="button" onClick={contracts.length ? make : go}>{t(contracts.length ? "inv.new" : "ctr.new")}</button>
        </PageHero>
      ) : (
        <>
          <header className="ctr-top">
            <p><b>{eur(sum(of("open", "late")))}</b>{t("inv.openSum")}</p>
            <div><button type="button" className="is-main" onClick={contracts.length ? make : go}>{t("inv.new")}</button></div>
          </header>
          <ul className="inv-kpi">
            <li><b className={of("late").length ? "is-red" : ""}>{eur(sum(of("late")))}</b>{t("inv.s.late")}</li>
            <li><b>{eur(sum(of("draft")))}</b>{t("inv.drafts")}</li>
            <li><b>{eur(sum(paidYear))}</b>{t("inv.paidYear", { y: new Date().getFullYear() })}</li>
          </ul>
        </>
      )}
      <div className={`ctr-body ${side && wide ? "has-side" : ""}`}>
        <ul className="ctr-list">
          {rows.map((i) => {
            const s = stateOf(i);
            return (
              <li key={i.id}>
                <button type="button" className={openId === i.id && !making ? "is-on" : ""} onClick={() => (wide && openId === i.id ? setOpenId(null) : show(i))}>
                  <ObjectIcon name={contractOf(i)?.site || i.client} size={48} />
                  <span><b>{i.client}</b>{i.number}, {dat(i.periodFrom)} {t("absence.until")} {dat(i.periodTo)}</span>
                  <span className="ctr-val"><b>{eur(i.totalGross)}</b><em className={`is-${TONE[s]}`}>{t(`inv.s.${s}`)}</em></span>
                </button>
              </li>
            );
          })}
        </ul>
        {wide && side && <aside className="ctr-side" key={making ? "neu" : openId}>{side}</aside>}
      </div>
      <Sheet open={!wide && Boolean(side)} onClose={() => { setMaking(false); setOpenId(null); }} label={open?.number || t("inv.new")}>{side}</Sheet>

      <details className="tsb-edit inv-ex">
        <summary>{t("inv.export")}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg></summary>
        <div>
          <DateInput className="inv-date" value={ex.from} onChange={(e) => setEx({ ...ex, from: e.target.value })} aria-label={t("inv.from")} />
          <DateInput className="inv-date" value={ex.to} onChange={(e) => setEx({ ...ex, to: e.target.value })} aria-label={t("inv.to")} />
          {["csv", "pdf"].map((f) => <a key={f} href={`/api/export?format=${f}&from=${ex.from}&to=${ex.to}`} download>{f.toUpperCase()}</a>)}
        </div>
      </details>
    </section>
  );
}
