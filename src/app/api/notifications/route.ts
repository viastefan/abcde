import { NextResponse } from "next/server";
import { listNotifications, notificationPath } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { deleteJson, putJson } from "@/lib/store";

/**
 * In-App-Benachrichtigungen des eingeloggten Nutzers: Liste (neueste
 * zuerst) + Zahl der ungelesenen + ehrlicher Kanal-Status.
 * Mail geht nur raus, wenn ein Schlüssel gesetzt ist; Push ist nicht
 * eingerichtet — das Center hier ist der Kanal.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const notifications = await listNotifications(user.email);
  return NextResponse.json({
    notifications,
    unread: notifications.filter((n) => !n.readAt).length,
    mailConfigured: Boolean(process.env.RESEND_API_KEY),
    pushConfigured: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
  });
}

/** Aktionen: read (eine) · readAll (alle eigenen). */
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const now = new Date().toISOString();
  const all = await listNotifications(user.email, 500);

  if (action === "readAll") {
    for (const n of all) {
      if (!n.readAt) await putJson(notificationPath(user.email, n.id), { ...n, readAt: now });
    }
    return NextResponse.json({ ok: true, unread: 0 });
  }
  if (action === "dismiss") {
    // Wegklicken (Stefan, 19:35 Uhr): Die Benachrichtigung wird
    // endgültig entfernt — oben am Bildschirm wie in der Inbox.
    const id = String(body.id || "");
    const note = all.find((n) => n.id === id);
    if (!note) return NextResponse.json({ error: "Benachrichtigung nicht gefunden." }, { status: 404 });
    await deleteJson(notificationPath(user.email, note.id));
    const unread = all.filter((n) => !n.readAt && n.id !== id).length;
    return NextResponse.json({ ok: true, unread });
  }
  if (action === "read") {
    const id = String(body.id || "");
    const note = all.find((n) => n.id === id);
    if (!note) return NextResponse.json({ error: "Benachrichtigung nicht gefunden." }, { status: 404 });
    if (!note.readAt) await putJson(notificationPath(user.email, note.id), { ...note, readAt: now });
    const unread = all.filter((n) => !n.readAt && n.id !== id).length;
    return NextResponse.json({ ok: true, unread });
  }
  return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
}
