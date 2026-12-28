/** Push auf diesem Gerät einschalten (nur Browser): Erlaubnis holen, Gerät anmelden, an /api/push schicken. */
function keyBytes(base64: string): Uint8Array {
  const raw = atob((base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export const pushMoeglich = () => typeof Notification !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;

/** Direkt aus dem Tippen heraus aufrufen: iPhones fragen nur dann nach der Erlaubnis. */
export async function pushEinschalten(publicKey: string): Promise<{ stand: "an" | "verboten" | "fehler"; permission: NotificationPermission; devices: number }> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { stand: "verboten", permission, devices: 0 };
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource });
  const res = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "subscribe", subscription: sub.toJSON() }) });
  const d = await res.json().catch(() => null);
  return { stand: res.ok ? "an" : "fehler", permission, devices: d?.devices || 0 };
}
