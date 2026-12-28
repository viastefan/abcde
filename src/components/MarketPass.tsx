"use client";

/**
 * Freischaltung für den Marktplatz (Stefan, 16.12.2026): einmal Person, Gewerbe,
 * Steuer und die rechtlichen Punkte. Ohne geht nur Anschauen. Regeln: lib/market-pass.ts.
 */
import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { downscale } from "@/lib/photo";
import { PASS_COUNTRIES, PASS_FORMS, PASS_POINTS, type MarketData, type PassCountry, type PassForm } from "@/lib/market-data";
import type { MarketCall } from "./MarketView";

const readFile = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(f); });

export default function MarketPass({ data, call, busy, err, onDone }: { data: MarketData; call: MarketCall; busy: boolean; err: string; onDone: (d: MarketData) => void }) {
  const { t, locale } = useT();
  const p = data.pass, demo = data.myEmail.endsWith("@beispiel.de");
  const ex = demo && !p.at;
  const [f, setF] = useState({
    name: p.name || data.myName || "", birth: p.birth || (ex ? "1990-05-12" : ""), street: p.street || (ex ? "Altstadt 10" : ""), zip: p.zip || data.me?.zip || (ex ? "84028" : ""), city: p.city || data.me?.city || (ex ? "Landshut" : ""),
    firm: p.firm || "", insurer: p.insurer || (ex ? "Beispiel Versicherung" : ""), taxNumber: ex ? "123/456/78901" : "", taxId: ex ? "86095742719" : "", vatId: p.vatId || "",
  });
  const [country, setCountry] = useState<PassCountry>(p.country || "DE");
  const [form, setForm] = useState<PassForm>(p.form || "einzel");
  const [agreed, setAgreed] = useState<string[]>(p.ok ? PASS_POINTS.map((x) => x.key) : []);
  const [doc, setDoc] = useState<{ name: string; url: string } | null>(null);
  const [note, setNote] = useState("");
  const pick = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const names = new Intl.DisplayNames([locale], { type: "region" });
  const ph = (key: string, end?: string) => (end ? `${t(key)}, ${t("mk.ps.saved", { n: end })}` : t(key));
  const field = (k: keyof typeof f, label: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input value={f[k]} onChange={set(k)} placeholder={label} aria-label={label} maxLength={120} {...more} />;

  async function take(file?: File) {
    if (!file) return;
    setNote("");
    const url = file.type === "application/pdf" ? (file.size <= 3e6 ? await readFile(file).catch(() => null) : null) : await downscale(file, 1800, 0.82).catch(() => null);
    if (url) setDoc({ name: file.name, url }); else setNote(t("mk.ps.docSub"));
  }
  return (
    <div className="mk-form mk-pass">
      <h2>{t(p.ok ? "mk.ps.change" : "mk.ps.title")}</h2>
      <p className="mk-lead">{t(demo ? "mk.ps.demo" : p.at && !p.ok ? "mk.ps.renew" : "mk.ps.sub")}</p>

      <h3>{t("mk.ps.who")}</h3>
      {field("name", t("mk.ps.name"), { autoComplete: "name" })}
      <label className="mk-label">{t("mk.ps.birth")}{field("birth", t("mk.ps.birth"), { type: "date", autoComplete: "bday" })}</label>
      {field("street", t("mk.ps.street"), { autoComplete: "street-address" })}
      <div className="mk-pair">{field("zip", t("mk.ps.zip"), { autoComplete: "postal-code", inputMode: "numeric" })}{field("city", t("mk.ps.city"), { autoComplete: "address-level2" })}</div>
      <div className="mk-chips is-fill" role="radiogroup">{PASS_COUNTRIES.map((c) => <button key={c} type="button" role="radio" aria-checked={country === c} aria-pressed={country === c} onClick={() => setCountry(c)}>{names.of(c)}</button>)}</div>

      <h3>{t("mk.ps.biz")}</h3>
      <div className="mk-chips is-fill" role="radiogroup">{PASS_FORMS.map((x) => <button key={x} type="button" role="radio" aria-checked={form === x} aria-pressed={form === x} onClick={() => setForm(x)}>{t(`mk.ps.f.${x}`)}</button>)}</div>
      {field("firm", t(form === "einzel" ? "mk.ps.firmOpt" : "mk.ps.firm"), { autoComplete: "organization" })}
      <button type="button" className={`mk-file ${doc || p.doc ? "is-in" : ""}`} onClick={() => pick.current?.click()}><span>{t("mk.ps.doc")}<small>{doc?.name || p.doc || t("mk.ps.docSub")}</small></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{doc || p.doc ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <path d="M12 5v14M5 12h14" />}</svg></button>
      <input ref={pick} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
      {field("insurer", t("mk.ps.insurer"))}

      <h3>{t("mk.ps.tax")}</h3>
      {field("taxNumber", ph(country === "CH" ? "mk.ps.uid" : "mk.ps.taxNumber", p.taxEnd), { autoComplete: "off" })}
      {country === "DE" && form !== "gmbh" && field("taxId", ph("mk.ps.taxId", p.idEnd), { inputMode: "numeric", autoComplete: "off" })}
      {field("vatId", t("mk.ps.vat"), { autoComplete: "off" })}
      {country === "DE" && <p className="mk-sub">{t("mk.ps.where")}</p>}

      <h3>{t("mk.ps.agree")}</h3>
      <ul className="mk-ticks">{PASS_POINTS.map((x) => <li key={x.key}><button type="button" role="checkbox" aria-checked={agreed.includes(x.key)} onClick={() => setAgreed((a) => (a.includes(x.key) ? a.filter((y) => y !== x.key) : [...a, x.key]))}>{t(`mk.ps.p.${x.key}`)}</button></li>)}</ul>

      {(err || note) && <p className="sd-err" role="alert">{err || note}</p>}
      <button type="button" className="mk-go" disabled={busy || agreed.length < PASS_POINTS.length} onClick={async () => { const d = await call({ action: "pass", ...f, country, form, agreed, ...(doc ? { docUrl: doc.url, docName: doc.name } : {}) }); if (d) onDone(d); }}>{t("mk.ps.go")}</button>
    </div>
  );
}
