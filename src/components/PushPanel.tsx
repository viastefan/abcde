"use client";

/**
 * Benachrichtigungen (Web-Push): Erlaubnis-Ablauf + Einstellungen.
 * Ablauf: Status laden → „Push aktivieren" fragt die Browser-
 * Berechtigung an, legt die Subscription am Service Worker an und
 * schickt sie an /api/push. Darunter: Master-Schalter, Schalter je
 * Ereignistyp, Ruhezeiten und ein Test-Push. Ehrlich, wo Grenzen
 * sind: verweigerte Berechtigung (Browser-Einstellung), iPhone
 * braucht die installierte App (Home-Bildschirm).
 */
import { MARKET_ON } from "@/lib/market-switch";
import { useCallback, useEffect, useState } from "react";
import type { NotificationKind } from "@/lib/types";
import { TimeInput } from "./TimeField";

type Prefs = {
  enabled: boolean;
  kinds: Partial<Record<NotificationKind, boolean>>;
  quietFrom?: string;
  quietTo?: string;
};

type Row = { kind: NotificationKind; label: string; lead?: boolean; me?: boolean };
/** `lead`: nur für die Leitung sinnvoll, `me`: nur für Mitarbeitende. */
const KIND_GROUPS: { title: string; icon: string; kinds: Row[] }[] = [
  {
    title: "Dienst",
    icon: "uhr",
    kinds: [
      { kind: "shift.start", label: "Jemand hat den Dienst begonnen", lead: true },
      { kind: "shift.done", label: "Dienst beendet" },
      { kind: "task.done", label: "Aufgabe abgegeben", lead: true },
      { kind: "task.review", label: "Aufgabe abgenommen oder zurück", me: true },
      { kind: "shift.reminder", label: "Erinnerung vor der Schicht", me: true },
      { kind: "geo.flag", label: "Start nicht am Einsatzort", lead: true },
      { kind: "wage.paid", label: "Lohn ist da", me: true },
      { kind: "agreement", label: "Vertrag zum Unterschreiben" },
      { kind: "wage.change", label: "Änderung am Vertrag" },
      { kind: "time.decision", label: "Zeiten freigegeben", me: true },
    ],
  },
  {
    title: "Plan",
    icon: "kalender",
    kinds: [
      { kind: "assignment", label: "Neuer oder geänderter Einsatz" },
      { kind: "plan.release", label: "Neuer Plan ist da", me: true },
      { kind: "plan.response", label: "Antwort auf den Plan", lead: true },
      { kind: "cover.assigned", label: "Vertretung übernommen" },
      { kind: "swap.request", label: "Tausch angefragt" },
      { kind: "swap.decision", label: "Tausch entschieden", me: true },
      { kind: "shift.request", label: "Absage oder Verschieben angefragt", lead: true },
      { kind: "shift.decision", label: "Absage oder Verschieben entschieden", me: true },
    ],
  },
  {
    title: "Anträge",
    icon: "sanduhr",
    kinds: [
      { kind: "absence.request", label: "Urlaub oder krank gemeldet", lead: true },
      { kind: "absence.decision", label: "Urlaub entschieden", me: true },
      { kind: "correction.request", label: "Zeit nachgetragen", lead: true },
      { kind: "correction.decision", label: "Nachtrag entschieden", me: true },
      { kind: "location.request", label: "Standort angefragt" },
      { kind: "location.decision", label: "Standort entschieden", me: true },
    ],
  },
  {
    title: "Betrieb",
    icon: "objekte",
    kinds: [
      { kind: "report", label: "Neue Berichte", lead: true },
      { kind: "inspection", label: "Kontrollen und Rundgänge" },
      { kind: "handover.note", label: "Übergabe am Objekt" },
      { kind: "material.request", label: "Material bestellt", lead: true },
      { kind: "material.status", label: "Bestellung unterwegs", me: true },
      { kind: "incident.new", label: "Unfall gemeldet", lead: true },
      { kind: "incident.status", label: "Stand deiner Unfallmeldung", me: true },
      { kind: "form.submitted", label: "Formular eingereicht", lead: true },
      { kind: "room.done", label: "Wichtiger Raum erledigt", lead: true },
      { kind: "service.due", label: "Fenster oder Grundreinigung fällig", lead: true },
      { kind: "device.due", label: "Wartung fällig", lead: true },
      { kind: "contract.deadline", label: "Kündigungsfrist naht", lead: true },
    ],
  },
  {
    title: "Marktplatz",
    icon: "geld",
    kinds: [
      { kind: "market.new", label: "Neuer Auftrag in deiner Nähe" },
      { kind: "market.booked", label: "Jemand nimmt an oder fragt an" },
      { kind: "market.decision", label: "Zusage oder Absage" },
      { kind: "market.message", label: "Nachricht zum Auftrag" },
    ],
  },
  {
    title: "Team",
    icon: "chat",
    kinds: [
      { kind: "chat.message", label: "Chat" },
      { kind: "chat.report", label: "Gemeldete Nachrichten" },
      { kind: "invite", label: "Einladungen und neue Leute" },
      { kind: "game.reward", label: "Punkte und Prämien", me: true },
    ],
  },
];

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function Toggle({ on, label, disabled, onClick }: { on: boolean; label: string; disabled?: boolean; onClick: () => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick} className={`pu-tog ${on ? "is-on" : ""}`}><i /></button>;
}

export default function PushPanel({ isAdmin = false }: { isAdmin?: boolean }) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [devices, setDevices] = useState(0);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [subscribedHere, setSubscribedHere] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>({ enabled: true, kinds: {}, quietFrom: "", quietTo: "" });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/push", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const d = await res.json();
      setConfigured(Boolean(d.configured));
      setPublicKey(d.publicKey || null);
      setDevices(d.devices || 0);
      if (d.prefs) setPrefs(d.prefs);
    }
    if (typeof Notification === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPermission("unsupported");
    } else {
      setPermission(Notification.permission);
      const reg = await navigator.serviceWorker.ready.catch(() => null);
      const sub = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
      setSubscribedHere(Boolean(sub));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const savePrefs = useCallback(async (next: Prefs) => {
    setPrefs(next);
    await fetch("/api/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "prefs", prefs: next }),
    }).catch(() => null);
  }, []);

  async function activate() {
    setBusy(true);
    setNote("");
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        setNote("Ohne deine Erlaubnis bleibt Push aus. Du kannst sie im Browser jederzeit geben.");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey!) as BufferSource,
      });
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "subscribe", subscription: sub.toJSON() }),
      });
      if (res.ok) {
        const d = await res.json();
        setDevices(d.devices || 0);
        setSubscribedHere(true);
        if (!prefs.enabled) await savePrefs({ ...prefs, enabled: true });
        setNote("Push ist jetzt an.");
      } else {
        setNote("Das hat nicht geklappt, bitte noch einmal.");
      }
    } catch {
      setNote("Push konnte auf diesem Gerät nicht aktiviert werden.");
    } finally {
      setBusy(false);
    }
  }

  async function deactivateHere() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "unsubscribe", endpoint: sub.endpoint }),
        }).catch(() => null);
        await sub.unsubscribe().catch(() => null);
      }
      setSubscribedHere(false);
      await load();
      setNote("Push ist auf diesem Gerät aus.");
    } finally {
      setBusy(false);
    }
  }

  async function testPush() {
    setBusy(true);
    const res = await fetch("/api/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "test" }),
    }).catch(() => null);
    const d = res?.ok ? await res.json() : null;
    setNote(d?.sent > 0 ? "Die Probe ist unterwegs." : "Kein Gerät erreicht. Schalte Push hier einmal aus und wieder an.");
    setBusy(false);
  }

  const groups = KIND_GROUPS.filter((g) => MARKET_ON || g.title !== "Marktplatz").map((g) => ({ ...g, kinds: g.kinds.filter((k) => (isAdmin ? !k.me : !k.lead)) })).filter((g) => g.kinds.length);
  const quiet = Boolean(prefs.quietFrom && prefs.quietTo);
  const active = subscribedHere && prefs.enabled;
  const status =
    configured === false
      ? "Push ist auf dem Server noch nicht eingerichtet. Bis dahin steht alles in den Nachrichten."
      : permission === "unsupported"
        ? "Dieser Browser kann kein Push. Am iPhone geht es in der App oder über „Zum Home-Bildschirm“."
        : permission === "denied"
          ? "Im Browser gesperrt. Erlaube Stundello dort Mitteilungen, dann geht es hier weiter."
          : active
            ? devices > 1 ? `An auf diesem und ${devices - 1} weiteren ${devices === 2 ? "Gerät" : "Geräten"}.` : "An. Du bekommst alles, was unten eingeschaltet ist."
            : "Noch aus. Schalte es ein, dann kommt alles sofort aufs Gerät.";

  return (
    <div className="pu">
      <section className={`pu-hero ${active ? "is-on" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons3d/glocke.png" alt="" aria-hidden />
        <div className="min-w-0 flex-1">
          <h3>Auf diesem Gerät</h3>
          <p>{status}</p>
        </div>
        {configured !== false && permission !== "unsupported" && permission !== "denied" && (
          <Toggle on={active} label="Push auf diesem Gerät" disabled={busy || (!subscribedHere && !publicKey)} onClick={() => void (subscribedHere && prefs.enabled ? deactivateHere() : subscribedHere ? savePrefs({ ...prefs, enabled: true }) : activate())} />
        )}
      </section>
      {note && <p className="pu-note" role="status">{note}</p>}
      {active && <button type="button" className="pu-test" disabled={busy} onClick={() => void testPush()}>Probe schicken</button>}

      {groups.map((g) => (
        <section key={g.title} className="pu-group">
          <header>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/icons3d/${g.icon}.png`} alt="" aria-hidden />
            <h3>{g.title}</h3>
          </header>
          <ul>
            {g.kinds.map(({ kind, label }) => {
              const on = prefs.enabled && prefs.kinds[kind] !== false;
              return (
                <li key={kind}>
                  <span className={on ? "" : "is-off"}>{label}</span>
                  <Toggle on={on} label={label} disabled={!prefs.enabled} onClick={() => void savePrefs({ ...prefs, kinds: { ...prefs.kinds, [kind]: !(prefs.kinds[kind] !== false) } })} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section className="pu-group">
        <header>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/sanduhr.png" alt="" aria-hidden />
          <h3>Ruhezeit</h3>
        </header>
        <ul>
          <li>
            <span className={quiet ? "" : "is-off"}>Nachts still</span>
            <Toggle on={quiet} label="Ruhezeit" onClick={() => void savePrefs(quiet ? { ...prefs, quietFrom: "", quietTo: "" } : { ...prefs, quietFrom: "22:00", quietTo: "06:00" })} />
          </li>
          {quiet && (
            <li className="pu-times">
              <label>Von<TimeInput value={prefs.quietFrom || ""} onChange={(e) => void savePrefs({ ...prefs, quietFrom: e.target.value })} className="pu-time" /></label>
              <label>Bis<TimeInput value={prefs.quietTo || ""} onChange={(e) => void savePrefs({ ...prefs, quietTo: e.target.value })} className="pu-time" /></label>
            </li>
          )}
        </ul>
        <p>Was in der Ruhezeit kommt, steht danach in deinen Nachrichten.</p>
      </section>
    </div>
  );
}
