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
import { useCallback, useEffect, useState } from "react";
import type { NotificationKind } from "@/lib/types";
import { TimeInput } from "./TimeField";

type Prefs = {
  enabled: boolean;
  kinds: Partial<Record<NotificationKind, boolean>>;
  quietFrom?: string;
  quietTo?: string;
};

const KIND_GROUPS: { title: string; kinds: { kind: NotificationKind; label: string }[] }[] = [
  {
    title: "Schichten & Zeiten",
    kinds: [
      { kind: "shift.reminder", label: "Schicht-Erinnerung" },
      { kind: "assignment", label: "Neue oder geänderte Schicht" },
      { kind: "cover.assigned", label: "Vertretung übernommen" },
      { kind: "swap.request", label: "Tausch-Anfragen" },
      { kind: "swap.decision", label: "Tausch entschieden" },
      { kind: "shift.request", label: "Absage oder Verschieben angefragt" },
      { kind: "shift.decision", label: "Absage oder Verschieben entschieden" },
      { kind: "time.decision", label: "Zeiten freigegeben" },
    ],
  },
  {
    title: "Anträge & Freigaben",
    kinds: [
      { kind: "absence.request", label: "Abwesenheits-Anträge" },
      { kind: "absence.decision", label: "Abwesenheit entschieden" },
      { kind: "correction.request", label: "Zeit-Nachträge" },
      { kind: "correction.decision", label: "Nachtrag entschieden" },
      { kind: "location.request", label: "Standort-Freigabe angefragt" },
      { kind: "location.decision", label: "Standort-Freigabe entschieden" },
    ],
  },
  {
    title: "Betrieb",
    kinds: [
      { kind: "shift.done", label: "Schicht beendet" },
      { kind: "report", label: "Neue Berichte" },
      { kind: "inspection", label: "Kontrollen & Rundgänge" },
      { kind: "geo.flag", label: "Start außerhalb des Einsatzorts" },
      { kind: "material.request", label: "Materialbestellungen" },
      { kind: "material.status", label: "Material-Status" },
      { kind: "form.submitted", label: "Formulare eingereicht" },
      { kind: "device.due", label: "Geräte-Wartung fällig" },
      { kind: "invite", label: "Einladungen & neue Mitglieder" },
    ],
  },
  {
    title: "Team & Motivation",
    kinds: [
      { kind: "chat.message", label: "Chat-Nachrichten" },
      { kind: "game.reward", label: "Punkte und Prämien" },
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

const toggleCls = (on: boolean) =>
  `relative h-[30px] w-[52px] shrink-0 rounded-full transition ${on ? "bg-primary" : "bg-line"}`;
const knobCls = (on: boolean) =>
  `absolute top-[3px] h-[24px] w-[24px] rounded-full bg-white shadow transition-all ${on ? "left-[25px]" : "left-[3px]"}`;

export default function PushPanel() {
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
        setNote("Die Berechtigung wurde nicht erteilt — Push bleibt aus. Du kannst sie in den Browser-Einstellungen für Schifta erlauben.");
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
        setNote("Push ist auf diesem Gerät aktiv ✓");
      } else {
        setNote("Das Speichern der Push-Verbindung hat nicht geklappt — bitte noch einmal versuchen.");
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
    setNote(d?.sent > 0 ? "Test-Push ist unterwegs ✓" : "Kein Gerät erreicht — ist Push hier aktiviert?");
    setBusy(false);
  }

  const rowCls = "flex items-center justify-between gap-4 py-3";
  const labelCls = "text-[15px] font-semibold";

  return (
    <section className="rounded-card bg-white p-5 card-soft">
      <h3 className="text-[17px] font-bold tracking-tight">Push auf dein Gerät</h3>
      {configured === false ? (
        <p className="mt-2 text-[14.5px] font-medium leading-[1.5] text-soft">
          Push ist auf diesem Server noch nicht eingerichtet — deine Benachrichtigungen stehen
          wie bisher im App-Center und kommen per E-Mail.
        </p>
      ) : permission === "unsupported" ? (
        <p className="mt-2 text-[14.5px] font-medium leading-[1.5] text-soft">
          Dieser Browser unterstützt keine Push-Nachrichten. Auf dem iPhone geht Push, sobald
          Schifta über „Zum Home-Bildschirm" installiert ist.
        </p>
      ) : (
        <>
          <p className="mt-2 text-[14.5px] font-medium leading-[1.5] text-soft">
            {subscribedHere
              ? `Aktiv auf diesem Gerät${devices > 1 ? ` (und ${devices - 1} weiteren)` : ""}.`
              : "Noch nicht auf diesem Gerät aktiv."}
            {permission === "denied" &&
              " Die Berechtigung ist im Browser blockiert — bitte in den Browser-Einstellungen für Schifta erlauben."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {!subscribedHere ? (
              <button
                type="button"
                onClick={() => void activate()}
                disabled={busy || !publicKey}
                className="rounded-full bg-ink px-6 py-3 text-[14.5px] font-semibold text-paper transition hover:opacity-90 disabled:opacity-50"
              >
                Push aktivieren
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void testPush()}
                  disabled={busy}
                  className="rounded-full bg-ink px-6 py-3 text-[14.5px] font-semibold text-paper transition hover:opacity-90 disabled:opacity-50"
                >
                  Test-Push senden
                </button>
                <button
                  type="button"
                  onClick={() => void deactivateHere()}
                  disabled={busy}
                  className="rounded-full bg-fill px-6 py-3 text-[14.5px] font-semibold transition hover:bg-line disabled:opacity-50"
                >
                  Auf diesem Gerät aus
                </button>
              </>
            )}
          </div>
        </>
      )}
      {note && <p className="mt-3 text-[14px] font-semibold text-primary">{note}</p>}

      <div className="mt-5">
        <div className={rowCls}>
          <span className={labelCls}>Alle Push-Nachrichten</span>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.enabled}
            aria-label="Alle Push-Nachrichten"
            onClick={() => void savePrefs({ ...prefs, enabled: !prefs.enabled })}
            className={toggleCls(prefs.enabled)}
          >
            <span className={knobCls(prefs.enabled)} />
          </button>
        </div>
        {KIND_GROUPS.map((g) => (
          <div key={g.title} className="mt-2">
            <p className="pt-3 text-[14px] font-bold uppercase tracking-[0.02em] text-faint">{g.title}</p>
            {g.kinds.map(({ kind, label }) => {
              const on = prefs.enabled && prefs.kinds[kind] !== false;
              return (
                <div key={kind} className={rowCls}>
                  <span className={`${labelCls} ${prefs.enabled ? "" : "text-faint"}`}>{label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={label}
                    disabled={!prefs.enabled}
                    onClick={() =>
                      void savePrefs({ ...prefs, kinds: { ...prefs.kinds, [kind]: !(prefs.kinds[kind] !== false) } })
                    }
                    className={`${toggleCls(on)} disabled:opacity-50`}
                  >
                    <span className={knobCls(on)} />
                  </button>
                </div>
              );
            })}
          </div>
        ))}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[14px] font-semibold text-soft">Ruhezeit von</span>
            <TimeInput
              value={prefs.quietFrom || ""}
              onChange={(e) => void savePrefs({ ...prefs, quietFrom: e.target.value })}
              className="mt-1.5 w-full rounded-xl bg-fill px-3 py-2.5 text-[15px] font-semibold outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[14px] font-semibold text-soft">bis</span>
            <TimeInput
              value={prefs.quietTo || ""}
              onChange={(e) => void savePrefs({ ...prefs, quietTo: e.target.value })}
              className="mt-1.5 w-full rounded-xl bg-fill px-3 py-2.5 text-[15px] font-semibold outline-none"
            />
          </label>
        </div>
        <p className="mt-2 text-[14px] font-medium text-faint">
          In der Ruhezeit bleibt es still — die Nachrichten stehen trotzdem im App-Center.
        </p>
      </div>
    </section>
  );
}
