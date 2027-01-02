import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { levelOf } from "@/lib/notify-level";
import { boxOf, countBoxes, listNotifications, notificationPath } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { updateJson } from "@/lib/store";
import type { AppNotification, NotificationBox } from "@/lib/types";

/**
 * Nachrichten des eingeloggten Nutzers (Stefan, 13.12.2026).
 *
 * Nichts wird endgültig gelöscht. Jede Nachricht liegt in genau einer
 * Ablage: Eingang, Archiv oder Gelöscht (Papierkorb) — alle jederzeit
 * abrufbar, auf jedem Gerät gleich, weil der Stand auf dem Server liegt.
 *
 * GET ?box=inbox|archive|trash|all (Standard inbox) &limit=N
 *   → { notifications, unread, counts }   unread zählt nur den Eingang.
 *
 * PATCH { action, id? | ids? }
 *   read · unread · readAll   — gelesen-Status
 *   seen                      — oben weggeklickt: gilt als gelesen, bleibt im Eingang
 *   archive · unarchive       — ins Archiv / zurück in den Eingang
 *   delete · restore          — in den Papierkorb / zurück an den alten Ort
 *   important · normal        — selbst als wichtig markiert / Marke entfernt; `level` steht an jeder Nachricht
 *   archiveRead               — alle gelesenen aus dem Eingang ins Archiv
 *   deleteAll                 — alles aus dem Eingang in den Papierkorb (Stefan, 02.01.2027: „alle löschen"); `box: "archive"` leert das Archiv
 *   restoreAll                — alles aus dem Papierkorb zurück an den alten Ort
 */
const BOXES: (NotificationBox | "all")[] = ["inbox", "archive", "trash", "all"];
const ACTIONS = ["read", "unread", "seen", "archive", "unarchive", "delete", "restore", "important", "normal"] as const;
type Action = (typeof ACTIONS)[number];

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const url = new URL(req.url);
  const boxParam = url.searchParams.get("box") || "inbox";
  const box = (BOXES as string[]).includes(boxParam) ? (boxParam as NotificationBox | "all") : "inbox";
  const limitRaw = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(500, Math.floor(limitRaw)) : 200;

  let all = await listNotifications(user.email, { box: "all", limit: 5000 });
  // Die Begrüßung („Lege deine Firma und das erste Objekt an") wandert ins Archiv, sobald es ein Objekt gibt
  // (Stefan, 28.12.2026, 23:38). Gelöscht wird nichts; die Firma wird nur gelesen, solange die Begrüßung noch im Eingang liegt.
  const hello = all.filter((n) => n.ref?.type === "welcome" && boxOf(n) === "inbox");
  if (hello.length) {
    const me = await findUser(user.email);
    const company = me ? await companyOfUser(me) : null;
    if (company?.sites?.length) {
      const now = new Date().toISOString();
      for (const n of hello) await updateJson<AppNotification>(notificationPath(user.email, n.id), (cur) => (cur ? apply(cur, "archive", now) : undefined));
      all = all.map((n) => (hello.some((h) => h.id === n.id) ? apply(n, "archive", now) || n : n));
    }
  }
  const counts = countBoxes(all);
  const notifications = (box === "all" ? all : all.filter((n) => boxOf(n) === box)).slice(0, limit).map((n) => ({ ...n, level: levelOf(n), replyTo: replyTarget(n) }));
  return NextResponse.json({
    notifications,
    unread: counts.unread,
    counts,
    mailConfigured: Boolean(process.env.RESEND_API_KEY),
    pushConfigured: Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
  });
}

/** An wen eine Antwort geht: ins Gespräch, an die auslösende Person, sonst an die Person, um die es geht. */
function replyTarget(n: AppNotification): string | undefined {
  // Auf Nachrichten von Stundello (team.reply) antwortet man an uns, nicht im Team-Chat (InboxView).
  // Der Marktplatz hat seine eigenen Gespräche, KI-Freigaben und Wünsche haben kein Gegenüber im Team.
  if (/^(market|ki|wish|game|team)/.test(n.kind)) return undefined;
  const target = n.ref?.type === "chat" ? n.ref.email : n.from || (n.ref && ["shift", "task", "join"].includes(n.ref.type) ? n.ref.email : "");
  return target && target.toLowerCase() !== n.userEmail ? target : undefined;
}

function apply(n: AppNotification, action: Action, now: string): AppNotification | undefined {
  switch (action) {
    case "read":
    case "seen":
      return n.readAt ? undefined : { ...n, readAt: now };
    case "unread":
      return n.readAt ? { ...n, readAt: undefined } : undefined;
    case "archive":
      return n.archivedAt && !n.deletedAt ? undefined : { ...n, archivedAt: now, deletedAt: undefined, readAt: n.readAt || now };
    case "unarchive":
      return n.archivedAt || n.deletedAt ? { ...n, archivedAt: undefined, deletedAt: undefined } : undefined;
    case "delete":
      return n.deletedAt ? undefined : { ...n, deletedAt: now, readAt: n.readAt || now };
    case "important":
      return { ...n, important: true };
    case "normal":
      return { ...n, important: false };
    case "restore":
      // Zurück an den Ort vor dem Löschen (Archiv bleibt Archiv).
      return n.deletedAt ? { ...n, deletedAt: undefined } : undefined;
  }
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Das hat nicht geklappt. Bitte versuche es noch einmal." }, { status: 400 });
  const raw = String(body.action || "");
  // Alte Clients schicken noch „dismiss" (oben weggeklickt): heute = gesehen.
  const action = raw === "dismiss" ? "seen" : raw;
  const now = new Date().toISOString();

  if (action === "readAll" || action === "archiveRead") {
    const inbox = await listNotifications(user.email, { box: "inbox", limit: 5000 });
    const targets = action === "readAll" ? inbox.filter((n) => !n.readAt) : inbox.filter((n) => n.readAt);
    for (const n of targets) {
      await updateJson<AppNotification>(notificationPath(user.email, n.id), (cur) =>
        cur ? apply(cur, action === "readAll" ? "read" : "archive", now) : undefined,
      );
    }
    return respond(user.email, { changed: targets.length });
  }

  if (action === "deleteAll" || action === "restoreAll") {
    // Gelöscht heißt Papierkorb: dort bleibt alles abrufbar und lässt sich zurückholen. Offene Anträge bleiben offen.
    const from: NotificationBox = action === "restoreAll" ? "trash" : body.box === "archive" ? "archive" : "inbox";
    const targets = await listNotifications(user.email, { box: from, limit: 5000 });
    for (const n of targets) {
      await updateJson<AppNotification>(notificationPath(user.email, n.id), (cur) => (cur ? apply(cur, action === "restoreAll" ? "restore" : "delete", now) : undefined));
    }
    return respond(user.email, { changed: targets.length });
  }

  if (!(ACTIONS as readonly string[]).includes(action)) {
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  }
  const ids = (Array.isArray(body.ids) ? body.ids : [body.id])
    .map((x) => String(x ?? ""))
    .filter((x) => /^[0-9a-f-]{8,64}$/i.test(x))
    .slice(0, 200);
  if (ids.length === 0) return NextResponse.json({ error: "Keine Nachricht angegeben." }, { status: 400 });

  let found = 0;
  for (const id of ids) {
    // Der Pfad enthält die eigene E-Mail: fremde Nachrichten sind so nie erreichbar.
    const res = await updateJson<AppNotification>(notificationPath(user.email, id), (cur) =>
      cur ? apply(cur, action as Action, now) : undefined,
    );
    if (res) found += 1;
  }
  if (found === 0) return NextResponse.json({ error: "Nachricht nicht gefunden." }, { status: 404 });
  return respond(user.email, { changed: found });
}

async function respond(email: string, extra: Record<string, unknown>) {
  const all = await listNotifications(email, { box: "all", limit: 5000 });
  const counts = countBoxes(all);
  return NextResponse.json({ ok: true, unread: counts.unread, counts, ...extra });
}
