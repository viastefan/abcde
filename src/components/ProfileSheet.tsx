"use client";

/**
 * Dein Profil (Stefan, 15.12.2026): dieselben Daten und Felder wie in der
 * App (iOS ProfilePanel), am Handy als Blatt zum Hochziehen, am Desktop als
 * Karte. Jedes Feld speichert beim Verlassen, kein Speichern-Knopf.
 * Öffnen: Event „schifta:profile". In den Einstellungen liegt derselbe
 * Inhalt (ProfileContent) direkt auf der Seite.
 */
import { MARKET_ON } from "@/lib/market-switch";
import OwnCompany from "./OwnCompany";
import ProfilKarte, { CameraIcon, useCard } from "./ProfilKarte";
import { CardLookRow, useCardLook } from "./CardLook";
import PhoneInput from "./PhoneInput";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import AvatarStudio from "./AvatarStudio";
import ImageEditor from "./ImageEditor";
import Sheet from "./Sheet";
import { DateInput } from "./TimeField";

type Profile = {
  name: string; email: string; avatarUrl?: string; phone: string; street: string; zip: string; city: string;
  emergencyName: string; emergencyPhone: string; about?: string; startDate: string | null; weeklyHours: number | null;
  vacationDays: number | null; qualifications: string[]; hourlyRate: number | null; role?: string; avatarMake?: Record<string, string> | null;
};
type Employer = { id: string; name: string; logoUrl?: string; role: "owner" | "admin" | "worker" | "client"; active: boolean; contactName?: string };
type Key = "about" | "name" | "phone" | "street" | "zip" | "city" | "emergencyName" | "emergencyPhone" | "weeklyHours";

export const PROFILE_EVENT = "schifta:profile";
export const openProfile = () => window.dispatchEvent(new Event(PROFILE_EVENT));

const FaceIcon = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M8.500 14.500c.9 1.200 2.100 1.800 3.500 1.800s2.600-.6 3.500-1.800M9 9.700v.1M15 9.700v.1" /></svg>;

export default function ProfileHost() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(PROFILE_EVENT, on);
    return () => window.removeEventListener(PROFILE_EVENT, on);
  }, []);
  return (
    <Sheet open={open} onClose={() => setOpen(false)} label={t("pf.title")} title={t("pf.title")} tone="paper">
      {open && <ProfileContent />}
    </Sheet>
  );
}

export function ProfileContent() {
  const { t, locale } = useT();
  const [me, setMe] = useState<Profile | null>(null);
  const [draft, setDraft] = useState<Record<Key, string>>({ about: "", name: "", phone: "", street: "", zip: "", city: "", emergencyName: "", emergencyPhone: "", weeklyHours: "" });
  const [note, setNote] = useState<{ key: string; text?: string } | null>(null);
  const [employers, setEmployers] = useState<Employer[]>([]);
  const [switching, setSwitching] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [studio, setStudio] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const take = useCallback((p: Profile) => {
    setMe((old) => ({ ...(old || {}), ...p }));
    setDraft({ about: p.about || "", name: p.name, phone: p.phone, street: p.street, zip: p.zip, city: p.city, emergencyName: p.emergencyName, emergencyPhone: p.emergencyPhone, weeklyHours: p.weeklyHours === null ? "" : String(p.weeklyHours).replace(".", ",") });
  }, []);

  useEffect(() => {
    void fetch("/api/profile", { cache: "no-store" }).then((r) => r.json()).then((d) => d?.me && take(d.me)).catch(() => undefined);
    void fetch("/api/employers", { cache: "no-store" }).then((r) => r.json()).then((d) => setEmployers(d?.employers || [])).catch(() => undefined);
  }, [take]);

  async function patch(key: string, body: Record<string, unknown>) {
    const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = await res?.json().catch(() => null);
    if (!res?.ok) {
      setNote({ key, text: d?.error || t("sd.failed") });
      return false;
    }
    if (d?.me) setMe((old) => ({ ...(old || {}), ...d.me }));
    setNote({ key });
    window.setTimeout(() => setNote((n) => (n?.key === key && !n.text ? null : n)), 1800);
    window.dispatchEvent(new CustomEvent("schifta:profile-changed"));
    return true;
  }

  function leave(key: Key, now = draft[key]) {
    if (!me) return;
    const value = now.trim();
    if (key === "weeklyHours") {
      const n = value ? Number(value.replace(",", ".")) : null;
      if (n !== null && !Number.isFinite(n)) return setNote({ key, text: t("pf.badNumber") });
      if (n !== me.weeklyHours) void patch(key, { weeklyHours: n });
      return;
    }
    if (value === (me[key] || "")) return;
    if (key === "name" && !value) return setDraft((d) => ({ ...d, name: me.name }));
    void patch(key, { [key]: value });
  }

  async function upload(dataUrl: string) {
    setPhotoBusy(true);
    await patch("avatar", { avatar: dataUrl });
    setPhotoBusy(false);
  }

  async function choose(id: string) {
    setSwitching(id);
    const res = await fetch("/api/employers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (res?.ok) window.location.reload();
    else setSwitching("");
  }

  async function join() {
    if (!code?.trim()) return;
    setSwitching("join");
    const res = await fetch("/api/company", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "join", code: code.trim() }) }).catch(() => null);
    if (res?.ok) return window.location.reload();
    const d = await res?.json().catch(() => null);
    setSwitching("");
    setNote({ key: "join", text: d?.error || t("sd.failed") });
  }

  const phone = (key: "phone" | "emergencyPhone") => (
    <div className="pf-field">
      <span>
        {t("pf.phone")}
        {note?.key === key && !note.text && <em role="status">{t("sd.saved")}</em>}
      </span>
      <PhoneInput value={draft[key]} label={t("pf.phone")} placeholder="163 1234567" disabled={!me} autoComplete={key === "phone" ? "tel" : "off"} onChange={(v) => setDraft((d) => ({ ...d, [key]: v }))} onDone={(v) => leave(key, v)} />
      {note?.key === key && note.text && <i role="alert">{note.text}</i>}
    </div>
  );

  const field = (key: Key, label: string, placeholder: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="pf-field">
      <span>
        {label}
        {note?.key === key && !note.text && <em role="status">{t("sd.saved")}</em>}
      </span>
      <input value={draft[key]} placeholder={placeholder} disabled={!me} onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))} onBlur={() => leave(key)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} {...extra} />
      {note?.key === key && note.text && <i role="alert">{note.text}</i>}
    </label>
  );
  const fixed = (label: string, value: string) => (
    <p className="pf-fixed"><span>{label}</span><b>{value}</b></p>
  );
  // Neu laden, sobald sich etwas auf der Karte ändert (vorher zählte nur die Länge der Bildadresse, ein neues Bild gleicher Länge blieb alt).
  const card = useCard("", [...`${me?.avatarUrl || ""}|${me?.name || ""}|${me?.about || ""}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7));
  const lead = me?.role === "lead";
  const [look, setLook] = useCardLook(card?.name || me?.name || "");
  const skills = (me?.qualifications || []).join(", ");
  const work = lead || me?.startDate || me?.weeklyHours != null || me?.vacationDays != null || me?.hourlyRate != null || skills;

  return (
    <div className={`pf ${me ? "" : "is-loading"}`}>
      <ProfilKarte card={card} name={me?.name} avatarUrl={me?.avatarUrl} look={look}>
        <button type="button" onClick={() => picker.current?.click()} disabled={photoBusy}><CameraIcon />{t("av.photo")}</button>
        <button type="button" onClick={() => setStudio(true)} disabled={photoBusy}><FaceIcon />{t("av.open")}</button>
        {MARKET_ON && <button type="button" onClick={() => { try { sessionStorage.setItem("schifta:market-card", "1"); } catch { /* ignorieren */ } window.dispatchEvent(new Event("schifta:close-settings")); window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "market" } })); window.dispatchEvent(new Event("schifta:market-card")); }}>{t("section.market")}</button>}
      </ProfilKarte>
      <CardLookRow look={look} onChoose={setLook} />
      <input ref={picker} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.currentTarget.value = ""; if (f?.type.startsWith("image/")) setFile(f); }} />
      <section>
        <h3>{t("pk.mine")}</h3>
        {field("name", t("pf.name"), t("pf.name"), { autoComplete: "name" })}
        {field("about", t("pk.about"), t("pk.aboutPh"), { maxLength: 140 })}
        <p className="pf-hint">{t("pk.preview")}</p>
        {note?.key === "avatar" && (note.text ? <i className="pf-err" role="alert">{note.text}</i> : <p className="pf-hint" role="status">{t("sd.saved")}</p>)}
      </section>
      <AvatarStudio open={studio} start={me?.avatarMake} busy={photoBusy} onClose={() => setStudio(false)} onDone={async (m) => { setPhotoBusy(true); const ok = await patch("avatar", { avatarMake: m }); setPhotoBusy(false); if (ok) setStudio(false); }} />
      <ImageEditor open={file !== null} file={file} title={t("st.cropAvatar")} onClose={() => setFile(null)} onDone={(u) => { setFile(null); void upload(u); }} />

      <section>
        <h3>{t("pf.contact")}</h3>
        {phone("phone")}
        {fixed(t("pf.mail"), me?.email || "")}
      </section>
      <section>
        <h3>{t("pf.address")}</h3>
        {field("street", t("pf.street"), t("pf.streetPh"), { autoComplete: "street-address" })}
        <div className="pf-two">
          {field("zip", t("pf.zip"), "84359", { inputMode: "numeric", autoComplete: "postal-code" })}
          {field("city", t("pf.city"), t("pf.city"), { autoComplete: "address-level2" })}
        </div>
      </section>
      <section>
        <h3>{t("pf.emergency")}</h3>
        {field("emergencyName", t("pf.emergencyWho"), t("pf.emergencyPh"))}
        {phone("emergencyPhone")}
      </section>

      {work && (
        <section>
          <h3>{t("pf.work")}</h3>
          {lead ? (
            <>
              <label className="pf-field">
                <span>{t("pf.since")}{note?.key === "startDate" && !note.text && <em role="status">{t("sd.saved")}</em>}</span>
                <DateInput value={me?.startDate || ""} onChange={(e) => void patch("startDate", { startDate: e.target.value || null })} placeholder={t("pf.pickDate")} />
              </label>
              {field("weeklyHours", t("pf.hours"), "38,5", { inputMode: "decimal" })}
            </>
          ) : (
            <>
              {me?.startDate && fixed(t("pf.since"), new Date(`${me.startDate}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }))}
              {me?.weeklyHours != null && fixed(t("pf.hours"), me.weeklyHours.toLocaleString(locale))}
              {me?.vacationDays != null && fixed(t("pf.vacation"), String(me.vacationDays))}
              {me?.hourlyRate != null && fixed(t("pf.rate"), me.hourlyRate.toLocaleString(locale, { style: "currency", currency: "EUR" }))}
              {skills && fixed(t("pf.skills"), skills)}
              <p className="pf-hint">{t("pf.byLead")}</p>
            </>
          )}
        </section>
      )}

      <section>
        <h3>{t(employers.length > 1 ? "pf.employers" : "sd.employer")}</h3>
        {employers.map((e) => (
          <button key={e.id} type="button" className={`pf-emp ${e.active ? "is-on" : ""}`} disabled={e.active || Boolean(switching)} onClick={() => void choose(e.id)}>
            {e.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={e.logoUrl} alt="" />
            ) : (
              <span aria-hidden>{e.name.slice(0, 1).toUpperCase()}</span>
            )}
            <span className="min-w-0 flex-1"><b>{e.name}</b>{t(`pf.role.${e.role}`)}{e.role !== "owner" && e.contactName ? `, ${e.contactName}` : ""}</span>
            {employers.length > 1 && <em>{switching === e.id ? "…" : e.active ? t("pf.active") : t("pf.switch")}</em>}
          </button>
        ))}
        {code === null ? (
          <button type="button" className="sd-sec" onClick={() => setCode("")}>{t(employers.length ? "pf.addEmployer" : "pf.joinEmployer")}</button>
        ) : (
          <form className="pf-join" onSubmit={(ev) => { ev.preventDefault(); void join(); }}>
            {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
            <input autoFocus value={code} onChange={(ev) => setCode(ev.target.value)} placeholder={t("pf.codePh")} aria-label={t("pf.codePh")} autoCapitalize="characters" autoComplete="off" />
            <button type="submit" disabled={!code.trim() || switching === "join"}>{t("pf.join")}</button>
          </form>
        )}
        {employers.length > 0 && !employers.some((e) => e.role === "owner") && <OwnCompany />}
        {note?.key === "join" && <i className="pf-err" role="alert">{note.text}</i>}
        <p className="pf-hint">{t("pf.employersHint")}</p>
      </section>
    </div>
  );
}
