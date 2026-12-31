"use client";

/**
 * Projekt + Objekt anlegen ODER pflegen — EIN grosses Drag-Sheet
 * (Stefan, 11.12.2026, 23:48 Uhr), seit 12.12.2026 (11:15 Uhr) als
 * EIGENE Komponente, die von überall öffnen kann: aus der
 * Admin-Ansicht, aus dem Projekt-Wechsler der Kopfzeile und aus dem
 * Erstellen-Menü (Plus im Header / in der Sidebar). Öffnen per
 * window-Event „schifta:create-project" (GlobalProjectCreateSheet
 * unten) oder direkt als Komponente. Speichern = POST /api/company
 * site.add bzw. site.update (Bearbeiten aus der Admin-Liste) —
 * danach feuert „schifta:sites-changed", damit Wechsler, Kopfzeile
 * und Listen den Ort sofort zeigen.
 *
 * STANDORT VOLLSTÄNDIG (Stefan, 12.12.2026, 14:15 Uhr, „ganz
 * wichtig"): Der Admin trägt ALLE Daten des Objekts ein — Straße +
 * Hausnummer, PLZ, Ort und Koordinaten sind PFLICHT, damit zu jedem
 * Projekt ein genauer Standort hinterlegt ist (Mitarbeiter sehen
 * ihn im Dashboard inkl. Navigation). Die Ortssuche füllt PLZ/Ort +
 * Koordinaten, die Straße wird von Hand ergänzt.
 */
import { useEffect, useState } from "react";
import { savedSiteLook } from "@/lib/site-look";
import SiteLookFields, { currentSiteLook, newSiteLook, saveSiteLook, type SiteLookValue } from "./SiteLookFields";
import type { JobSite } from "@/lib/types";
import { ServicePicker } from "./OnSite";
import type { Service } from "@/lib/onsite-data";
import { useT } from "@/lib/i18n/client";
import ObjectIcon from "./ObjectIcon";
import Sheet from "./Sheet";
import AddressSearch, { type Addr } from "./AddressSearch";

export const CREATE_PROJECT_EVENT = "schifta:create-project";
export const SITES_CHANGED_EVENT = "schifta:sites-changed";

/** Ältere Objekte tragen die Adresse nur als einen String
    („Altstadt 12, 84028 Landshut") — für das Bearbeiten-Formular
    in die strukturierten Felder zerlegen, so gut es geht. */
function splitAddress(address?: string): { street: string; zip: string; city: string } {
  if (!address) return { street: "", zip: "", city: "" };
  const m = address.match(/^(.*?),\s*(\d{5})\s+(.+)$/);
  if (m) return { street: m[1].trim(), zip: m[2], city: m[3].trim() };
  const m2 = address.match(/^(\d{5})\s+(.+)$/);
  if (m2) return { street: "", zip: m2[1], city: m2[2].trim() };
  return { street: address, zip: "", city: "" };
}

export default function ProjectCreateSheet({
  open,
  onClose,
  onCreated,
  site,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
  /** Gesetzt = Bearbeiten-Modus für dieses bestehende Objekt. */
  site?: JobSite | null;
}) {
  const editing = Boolean(site);
  const [name, setName] = useState("");
  const { t } = useT();
  const [search, setSearch] = useState("");
  const [street, setStreet] = useState("");
  const [zip, setZip] = useState("");
  const [city, setCity] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState("200");
  const [note, setNote] = useState("");
  const [services, setServices] = useState<Service[]>([]);
  const [busy, setBusy] = useState(false);
  // Runde 1 „Projekt als Master" (Stefan, 14.12.2026): Titelbild (Foto oder
  // automatisch Straßenansicht) und Einladungen direkt beim Anlegen.
  const [look, setLook] = useState<SiteLookValue>(newSiteLook);
  const [savedImage, setSavedImage] = useState<string | undefined>();
  const [made, setMade] = useState(false);
  type Role = "worker" | "admin" | "client";
  type Person = { email: string; role: Role };
  type Result = { email: string; role: Role; ok: boolean; sent: boolean; path?: string; error?: string };
  const [people, setPeople] = useState<Person[]>([]);
  const [mailIn, setMailIn] = useState("");
  const [role, setRole] = useState<Role>("worker");
  const [hint, setHint] = useState<{ bad: string; fix: string } | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [demo, setDemo] = useState(false);
  const [copied, setCopied] = useState("");
  const [bias, setBias] = useState<{ lat: number; lng: number } | null>(null);
  /** Punkt am Objekt selbst gesetzt („Mein Standort verwenden"): gilt als genau. Eine gewählte Adresse hebt das wieder auf. */
  const [pinned, setPinned] = useState(false);

  // Beim Öffnen vorbefüllen (Bearbeiten) bzw. leeren (Anlegen).
  useEffect(() => {
    if (!open) return;
    if (site) {
      const parts = {
        street: site.street ?? splitAddress(site.address).street,
        zip: site.zip ?? splitAddress(site.address).zip,
        city: site.city ?? splitAddress(site.address).city,
      };
      setName(site.name);
      setStreet(parts.street);
      setZip(parts.zip);
      setCity(parts.city);
      setLat(String(site.lat));
      setLng(String(site.lng));
      setRadius(String(site.radiusM || 200));
    } else {
      setName("");
      setStreet("");
      setZip("");
      setCity("");
      setLat("");
      setLng("");
      setRadius("200");
    }
    setMade(false);
    setSavedImage(undefined);
    setLook(newSiteLook());
    if (site) void savedSiteLook(site.name).then((raw) => { setLook(currentSiteLook(site.name, raw)); setSavedImage(raw?.imageUrl); });
    setPeople([]);
    setMailIn("");
    setRole("worker");
    setHint(null);
    setResults(null);
    setCopied("");
    setNote("");
  }, [open, site]);

  // Rolle des Admins (nur der Inhaber vergibt Admin-Zugang).
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void fetch("/api/company", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        setIsOwner(Boolean(d.isOwner));
      })
      .catch(() => undefined);
    // Suche in der Nähe: nur, wenn der Standort schon freigegeben ist (keine neue Abfrage).
    try {
      void navigator.permissions?.query({ name: "geolocation" as PermissionName }).then((st) => {
        if (st.state !== "granted" || !alive) return;
        navigator.geolocation.getCurrentPosition(
          (pos) => alive && setBias({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          () => undefined,
          { maximumAge: 600000, timeout: 4000 },
        );
      });
    } catch {
      /* ältere Browser: ohne Nähe-Suche */
    }
    return () => {
      alive = false;
    };
  }, [open]);

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      setNote("Kein Standort verfügbar.");
      return;
    }
    setNote("Ich suche deinen Standort …");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const la = pos.coords.latitude.toFixed(6), lo = pos.coords.longitude.toFixed(6);
        setLat(la);
        setLng(lo);
        setPinned(true);
        setNote("Standort übernommen. Der Punkt liegt genau hier.");
        // Ein Tipp füllt alles aus (Stefan, 28.12.2026): die Adresse zum Punkt holen wir selbst.
        void fetch(`/api/places?rev=1&lat=${la}&lng=${lo}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { here?: Addr | null } | null) => {
            const a = d?.here;
            if (!a) return;
            if (a.street) setStreet(a.street);
            if (a.zip) setZip(a.zip);
            if (a.city) setCity(a.city);
            setName((n) => n.trim() || a.name || "");
          })
          .catch(() => undefined);
      },
      () => setNote("Standort nicht freigegeben. Erlaube ihn im Browser oder tippe die Adresse."),
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 },
    );
  }

  // Mit gesetztem Punkt („Mein Standort verwenden") reicht der Name: die Adresse ist dann Beigabe, kein Muss.
  const placed = pinned ? Boolean(lat.trim() && lng.trim()) : Boolean(street.trim() && zip.trim() && city.trim() && lat.trim() && lng.trim());
  const complete = name.trim() && placed && (editing || services.length > 0);

  async function save() {
    if (!complete) return;
    setBusy(true);
    setNote("");
    // Zweiter Versuch nach einem Fehler bei Bild oder Anhang: das Objekt gibt es schon.
    const res = made ? new Response("{}") : await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: editing ? "site.update" : "site.add",
        ...(editing ? { siteId: site!.id } : {}),
        name,
        street: street.trim(),
        zip: zip.trim(),
        city: city.trim(),
        lat,
        lng,
        pinned,
        radiusM: Number(radius) || 200,
      }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) setBusy(false);
    if (res?.ok) {
      // Bild, Zeichen, Farbe und Anhänge. Geht davon etwas schief, bleibt das Fenster offen und sagt, was.
      try {
        await saveSiteLook(name.trim(), look, `${street.trim()}, ${zip.trim()} ${city.trim()}`, (id) => setLook((v) => ({ ...v, files: v.files.filter((x) => x.id !== id) })));
      } catch (e) {
        window.dispatchEvent(new Event(SITES_CHANGED_EVENT));
        onCreated?.();
        setBusy(false);
        setMade(true);
        setNote(`Das Objekt ist gespeichert. ${e instanceof Error ? e.message : ""}`);
        return;
      }
      setBusy(false);
      if (!editing) {
        await fetch("/api/onsite", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ site: name.trim(), services }) }).catch(() => null);
        const out: Result[] = [];
        for (const p of people) {
          const r = await fetch("/api/company", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "invite", email: p.email, role: p.role, site: name.trim() }),
          }).catch(() => null);
          const d = r ? await r.json().catch(() => ({})) : {};
          if (r?.ok) {
            if (d.demo) setDemo(true);
            out.push({ email: p.email, role: p.role, ok: true, sent: Boolean(d.mailSent), path: d.invitePath });
          } else {
            out.push({ email: p.email, role: p.role, ok: false, sent: false, error: (d as { error?: string }).error || "Einladung fehlgeschlagen." });
          }
        }
        {
          window.dispatchEvent(new Event(SITES_CHANGED_EVENT));
          onCreated?.();
          setResults(out);
          return;
        }
      }
      window.dispatchEvent(new Event(SITES_CHANGED_EVENT));
      onCreated?.();
      onClose();
    } else {
      setNote((data as { error?: string }).error || "Speichern fehlgeschlagen.");
    }
  }

  const missing = [
    !name.trim() && "Name",
    !pinned && !street.trim() && "Straße",
    !pinned && !zip.trim() && "PLZ",
    !pinned && !city.trim() && "Ort",
    !(lat.trim() && lng.trim()) && "Standort",
    !editing && !services.length && "Reinigungsart",
  ].filter(Boolean) as string[];
  const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  /** Häufige Tippfehler erkennen („gmail.con", „gmial.com") und die korrigierte Adresse vorschlagen. */
  function typoFix(mail: string): string | null {
    const [local, domain = ""] = mail.split("@");
    const map: Record<string, string> = {
      "gmail.con": "gmail.com", "gmail.co": "gmail.com", "gmial.com": "gmail.com", "gmal.com": "gmail.com", "gamil.com": "gmail.com", "gmai.com": "gmail.com", "gmail.de": "gmail.com",
      "gmx.con": "gmx.de", "web.con": "web.de", "web.dee": "web.de", "outlook.con": "outlook.com", "hotmail.con": "hotmail.com", "yahoo.con": "yahoo.com", "icloud.con": "icloud.com",
    };
    const fix = map[domain];
    return fix ? `${local}@${fix}` : domain.endsWith(".con") ? `${local}@${domain.slice(0, -1)}m` : null;
  }
  /** Eine oder mehrere Adressen (Komma, Leerzeichen, Zeilenumbruch) in die Liste aufnehmen. */
  function addPeople(raw?: string, force = false) {
    const parts = (raw ?? mailIn).split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!parts.length) return;
    const next = [...people];
    let bad = "";
    for (const m of parts) {
      if (!EMAIL_OK.test(m)) { bad = m; continue; }
      const fix = force ? null : typoFix(m);
      if (fix) { setHint({ bad: m, fix }); setMailIn(m); return; }
      if (!next.some((p) => p.email === m)) next.push({ email: m, role: !isOwner && role === "admin" ? "worker" : role });
    }
    setPeople(next);
    setHint(null);
    setMailIn(bad);
    if (bad) setNote(`„${bad}" ist keine gültige E-Mail-Adresse.`);
    else setNote("");
  }
  const ROLE_LABEL: Record<Role, string> = { worker: "Mitarbeiter", admin: "Admin", client: "Auftraggeber" };
  const ROLES: Role[] = isOwner ? ["worker", "admin", "client"] : ["worker", "client"];
  function cycleRole(email: string) {
    setPeople(people.map((p) => (p.email === email ? { ...p, role: ROLES[(ROLES.indexOf(p.role) + 1) % ROLES.length] } : p)));
  }
  async function shareLink(path: string) {
    const url = `${window.location.origin}${path}`;
    try {
      if (navigator.share) await navigator.share({ title: "Einladung zu Stundello", url });
      else { await navigator.clipboard.writeText(url); setCopied(path); }
    } catch { /* abgebrochen */ }
  }

  return (
    <Sheet open={open} onClose={onClose} label={editing ? "Objekt bearbeiten" : "Objekt anlegen"} size="lg">
      <div className="pcs">
        {results ? (
          <div className="pcs-done">
            <div className="pcs-added" aria-hidden><ObjectIcon name={name.trim()} size={116} /><i><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5.5 12.6 4.3 4.3 8.700-9.400" /></svg></i></div>
            <h3 className="pcs-h">
              {t("fs.added", { name: name.trim() })}{" "}
              <span className="pcs-h2">
                {!results.length ? t("fs.sub") : results.every((r) => r.ok && r.sent)
                  ? "Alle Einladungen sind per Mail raus."
                  : demo
                    ? "Im Demo-Konto gehen keine echten Mails raus."
                    : "Bei manchen ging die Mail nicht raus, teile den Link direkt."}
              </span>
            </h3>
            {results.length > 0 && <ul className="pcs-res">
              {results.map((r) => (
                <li key={r.email} className={r.ok ? (r.sent ? "is-ok" : "is-link") : "is-err"}>
                  <span className="pcs-av" aria-hidden>{r.email.slice(0, 1).toUpperCase()}</span>
                  <span className="pcs-res-t">
                    <strong>{r.email}</strong>
                    <em>
                      {ROLE_LABEL[r.role]} ·{" "}
                      {!r.ok ? r.error : r.sent ? "Mail verschickt" : demo ? "Demo: keine Mail" : "Mail nicht verschickt"}
                    </em>
                  </span>
                  {r.ok && !r.sent && r.path && (
                    <button type="button" className="pcs-res-b" onClick={() => void shareLink(r.path!)}>
                      {copied === r.path ? "Kopiert" : "Link teilen"}
                    </button>
                  )}
                  {r.ok && r.sent && (
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="pcs-res-ok"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                  )}
                </li>
              ))}
            </ul>}
            <button type="button" className="pcs-save" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent("schifta:go", { detail: { tab: "home" } })); }}>{t("fs.today")}</button>
            <button type="button" className="pcs-next" onClick={() => { onClose(); window.setTimeout(() => window.dispatchEvent(new CustomEvent("schifta:create", { detail: "shift" })), 320); }}>{t("fs.plan")}</button>
          </div>
        ) : (
        <>
        <h3 className="pcs-h">
          {editing ? "Objekt bearbeiten" : "Objekt anlegen"}
        </h3>

        <SiteLookFields name={name} value={look} savedImage={savedImage} onChange={setLook} />

        <AddressSearch
          value={name}
          onChange={setName}
          bias={bias}
          showPlaces={false}
          minChars={3}
          wrapCls="relative pcs-namewrap"
          placeholder="Name des Objekts oder Adresse"
          className="pcs-name"
          ariaLabel="Name des Projekts"
          onPickAddress={(a: Addr) => {
            setName(a.name || a.street || a.label.split(",")[0]);
            setStreet(a.street || "");
            if (a.zip) setZip(a.zip);
            if (a.city) setCity(a.city);
            setLat(String(a.lat));
            setLng(String(a.lng));
            setPinned(false);
            setNote("");
          }}
        />

        <div className="pcs-group">
          <AddressSearch
            value={street}
            onChange={setStreet}
            context={[zip, city].filter(Boolean).join(" ")}
            bias={bias}
            placeholder="Straße und Hausnummer"
            className="pcs-in"
            ariaLabel="Straße und Hausnummer des Einsatzorts"
            autoComplete="street-address"
            minChars={3}
            onPickAddress={(a: Addr) => {
              if (a.street) setStreet(a.street);
              if (a.zip) setZip(a.zip);
              if (a.city) setCity(a.city);
              setLat(String(a.lat));
              setLng(String(a.lng));
              setPinned(false);
              setNote("");
            }}
            onPickPlace={(p) => {
              setZip(p.zip);
              setCity(p.place);
              setLat(String(p.lat));
              setLng(String(p.lng));
              setPinned(false);
            }}
          />
          <div className="pcs-row pcs-split">
            <input
              value={zip}
              onChange={(e) => setZip(e.target.value)}
              placeholder="PLZ"
              inputMode="numeric"
              className="pcs-in"
              aria-label="Postleitzahl des Einsatzorts"
              autoComplete="postal-code"
            />
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ort"
              className="pcs-in"
              aria-label="Ort des Einsatzorts"
              autoComplete="address-level2"
            />
          </div>
        </div>

        <button type="button" onClick={useMyLocation} className={`pcs-loc ${pinned ? "is-set" : ""}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {pinned ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : (<><path d="M12 21s-7-6.2-7-11.2A7 7 0 0 1 19 9.8C19 14.8 12 21 12 21Z" /><circle cx="12" cy="10" r="2.5" /></>)}
          </svg>
          <span className="pcs-loc-t">{pinned ? "Punkt liegt an deinem Standort" : "Ich stehe am Objekt: alles ausfüllen"}</span>
          {pinned && <span className="pcs-loc-s">Neu setzen</span>}
        </button>

        {!editing && (
          <>
            <h4 className="pcs-sub">Mitwirkende</h4>
            <div className="pcs-who">
              <div className="pcs-whoin">
                <input
                  value={mailIn}
                  onChange={(e) => { setMailIn(e.target.value); if (hint) setHint(null); }}
                  onPaste={(e) => {
                    const t = e.clipboardData.getData("text");
                    if (/[\s,;]/.test(t.trim())) { e.preventDefault(); addPeople(t); }
                  }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addPeople(); } }}
                  placeholder="E-Mail-Adresse"
                  inputMode="email"
                  type="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="pcs-in"
                  aria-label="E-Mail-Adresse der Person"
                  autoComplete="off"
                />
                <button type="button" className="pcs-add" disabled={!mailIn.trim()} onClick={() => addPeople()}>Hinzufügen</button>
              </div>
              {hint && (
                <div className="pcs-hint">
                  <span>Meintest du <strong>{hint.fix}</strong>?</span>
                  <button type="button" onClick={() => addPeople(hint.fix, true)}>Ja, übernehmen</button>
                  <button type="button" className="is-soft" onClick={() => addPeople(hint.bad, true)}>So lassen</button>
                </div>
              )}
              <div className="pcs-seg" role="radiogroup" aria-label="Rolle der Person">
                {ROLES.map((r) => (
                  <button key={r} type="button" role="radio" aria-checked={role === r} className={role === r ? "is-on" : ""} onClick={() => setRole(r)}>
                    {ROLE_LABEL[r]}
                  </button>
                ))}
              </div>
              {people.length > 0 && (
                <ul className="pcs-chips">
                  {people.map((p) => (
                    <li key={p.email}>
                      <span className="pcs-av" aria-hidden>{p.email.slice(0, 1).toUpperCase()}</span>
                      <span className="pcs-chip-t">
                        <strong>{p.email}</strong>
                        <button type="button" onClick={() => cycleRole(p.email)} aria-label={`Rolle von ${p.email} ändern`}>{ROLE_LABEL[p.role]} · ändern</button>
                      </span>
                      <button type="button" className="pcs-x" onClick={() => setPeople(people.filter((x) => x.email !== p.email))} aria-label={`${p.email} entfernen`}>×</button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="pcs-whonote">
                {people.length > 0
                  ? "Die Einladung geht raus, sobald du das Projekt speicherst."
                  : isOwner
                    ? "Mitarbeiter bekommen ein Mitarbeiter-Konto, Admins führen das Objekt gleichberechtigt mit."
                    : "Mitarbeiter bekommen ein Mitarbeiter-Konto, Auftraggeber sehen ihre Objekte."}
              </p>
            </div>
          </>
        )}

        {!editing && (
          <div className="mt-5">
            <p className="rg-l">Welche Reinigung macht ihr hier?</p>
            <ServicePicker value={services} onChange={setServices} />
          </div>
        )}

        <details className="pcs-adv">
          <summary>Koordinaten und Radius</summary>
          <div className="pcs-adv-grid">
            <input value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Breitengrad" inputMode="decimal" className="pcs-in pcs-box" aria-label="Breitengrad" />
            <input value={lng} onChange={(e) => setLng(e.target.value)} placeholder="Längengrad" inputMode="decimal" className="pcs-in pcs-box" aria-label="Längengrad" />
            <input value={radius} onChange={(e) => setRadius(e.target.value)} placeholder="Radius in m" inputMode="numeric" className="pcs-in pcs-box" aria-label="Radius in Metern" />
          </div>
        </details>

        <button onClick={() => void save()} disabled={busy || !complete} className="pcs-save">
          {busy ? "Speichert …" : editing ? "Änderungen speichern" : "Projekt speichern"}
        </button>
        {!complete && <p className="pcs-note">Es fehlt noch: {missing.join(", ")}.</p>}
        {note && <p className="pcs-note">{note}</p>}
        </>
        )}
      </div>
    </Sheet>
  );
}

/** Globale Instanz: lauscht auf CREATE_PROJECT_EVENT und öffnet das
    Sheet — so kann jeder Punkt der App (Wechsler, Plus-Menü) das
    Anlegen auslösen, ohne Props zu vererben. Einmal in der AppShell
    eingehängt. */
export function GlobalProjectCreateSheet() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(CREATE_PROJECT_EVENT, on);
    return () => window.removeEventListener(CREATE_PROJECT_EVENT, on);
  }, []);
  return <ProjectCreateSheet open={open} onClose={() => setOpen(false)} />;
}
