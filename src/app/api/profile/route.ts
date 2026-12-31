import { rateOn } from "@/lib/wage-terms";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { createSessionToken, findUser, saveUser, sessionCookieHeader } from "@/lib/auth";
import { cleanMake, pngOf } from "@/lib/avatar/make";
import { companyOfUser } from "@/lib/company";
import { mergeHome } from "@/lib/home-layout";
import { dropAvatars, storePhoto } from "@/lib/photos";
import { NAME_FIX_MIN, nameOpensAt } from "@/lib/name-wait";
import { currentUser } from "@/lib/session";
import { updateJson } from "@/lib/store";
import { CARD_LOOKS, type StoredUser } from "@/lib/types";

/**
 * Profil (Bündel 10, Einstellungen): Name und Foto selbst pflegen,
 * seit 15.12.2026 auch Telefon, Anschrift und Notfall-Kontakt. Was die
 * Leitung festlegt (Eintritt, Stunden, Urlaub, Lohn), ist hier nur zu
 * lesen; wer selbst die Firma führt, ändert Eintritt und Stunden selbst.
 * Anschrift und Notfall-Kontakt gibt nur diese Route heraus.
 * Das Foto läuft über die zentrale Foto-Ablage (lib/photos); nach
 * einer Namensänderung wird die Session mit dem neuen Namen frisch
 * ausgestellt, damit die App ihn sofort zeigt.
 */

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

const PHONE_RE = /^[+0-9][0-9 ()/.-]{4,24}$/;
/** Freie Textfelder, die die Person selbst pflegt. Leer = löschen. */
const OWN = [
  ["phone", "Telefon", 30],
  ["street", "Straße", 120],
  ["zip", "PLZ", 10],
  ["city", "Ort", 80],
  ["emergencyName", "Notfall-Kontakt", 80],
  ["emergencyPhone", "Notfall-Telefon", 30],
  ["about", "Satz über dich", 140],
] as const;

function profileOf(me: StoredUser) {
  return {
    name: me.name,
    /** Gesetzt, solange der Name nicht änderbar ist: ab wann es wieder geht. */
    nameOpensAt: nameOpensAt(me.nameChangedAt),
    email: me.email,
    avatarUrl: me.avatarUrl,
    avatarMake: me.avatarMake || null,
    phone: me.phone || "",
    street: me.street || "",
    zip: me.zip || "",
    city: me.city || "",
    emergencyName: me.emergencyName || "",
    emergencyPhone: me.emergencyPhone || "",
    about: me.about || "",
    cardLook: me.cardLook || "",
    home: me.home || null,
    startDate: me.startDate || null,
    weeklyHours: me.weeklyHours ?? null,
    vacationDays: me.vacationDays ?? null,
    qualifications: me.qualifications || [],
    hourlyRate: rateOn(me.payroll) ?? null,
  };
}

export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  return NextResponse.json({
    me: {
      ...profileOf(me),
      role: me.role,
      memberRole: me.memberRole || "worker",
      loginId: me.loginId,
      liveLocationOptIn: Boolean(me.liveLocationOptIn),
    },
    company: company ? { id: company.id, name: company.name } : null,
  });
}

/** { name?, avatar? (Data-URL), avatarMake? (Merkmale aus lib/avatar/make), phone?, street?, … } — fehlende Werte ändern nichts. */
export async function PATCH(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const changed: string[] = [];

  const name = cleanText(body.name, 80);
  if (typeof body.name === "string" && !name) return NextResponse.json({ error: "Ohne Namen geht es nicht. Trag bitte deinen Namen ein.", field: "name" }, { status: 400 });
  if (name && name !== me.name) {
    const free = nameOpensAt(me.nameChangedAt);
    if (free) {
      const day = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "numeric", month: "long" }).format(new Date(free));
      return NextResponse.json({ error: `Deinen Namen kannst du ab ${day} wieder ändern.`, field: "name", nameOpensAt: free }, { status: 409 });
    }
    // Die zehn Minuten für Tippfehler zählen ab der ersten Änderung, sonst ließe sich die Frist beliebig schieben.
    const at = new Date(me.nameChangedAt || 0).getTime();
    if (!(Date.now() < at + NAME_FIX_MIN * 60_000)) me.nameChangedAt = new Date().toISOString();
    me.name = name;
    changed.push("Name");
  }
  if (typeof body.liveLocationOptIn === "boolean" && body.liveLocationOptIn !== Boolean(me.liveLocationOptIn)) {
    me.liveLocationOptIn = body.liveLocationOptIn;
    changed.push("Live-Standort");
  }
  for (const [key, label, max] of OWN) {
    if (typeof body[key] !== "string") continue;
    const value = cleanText(body[key], max);
    if (value === (me[key] || undefined)) continue;
    if (value && key.toLowerCase().endsWith("phone") && !PHONE_RE.test(value)) {
      return NextResponse.json({ error: "Diese Telefonnummer sieht nicht richtig aus.", field: key }, { status: 400 });
    }
    if (value && key === "zip" && !/^[0-9A-Za-z -]{3,10}$/.test(value)) {
      return NextResponse.json({ error: "Diese Postleitzahl sieht nicht richtig aus.", field: key }, { status: 400 });
    }
    me[key] = value;
    changed.push(label);
  }
  // Vertragliches ändert nur, wer die Firma selbst führt.
  if (me.role === "lead") {
    if (body.startDate === null || (typeof body.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate))) {
      const next = body.startDate || undefined;
      if (next !== me.startDate) {
        me.startDate = next;
        changed.push("Eintritt");
      }
    }
    if (body.weeklyHours === null || (typeof body.weeklyHours === "number" && body.weeklyHours >= 0 && body.weeklyHours <= 80)) {
      const next = body.weeklyHours ?? undefined;
      if (next !== me.weeklyHours) {
        me.weeklyHours = next;
        changed.push("Wochenstunden");
      }
    }
  }
  if (body.avatar !== undefined) {
    // Festag-Muster: avatar: null entfernt das Bild (Initialen-Avatar).
    if (body.avatar === null) {
      me.avatarUrl = undefined;
      me.avatarDrawn = undefined;
      changed.push("Foto entfernt");
    } else {
      const url = await storePhoto(
        `tmax/users/${encodeURIComponent(me.email.toLowerCase())}/avatar`,
        body.avatar,
      );
      if (!url) {
        return NextResponse.json({ error: "Dieses Bild geht nicht (JPG/PNG/WebP, max. 2 MB)." }, { status: 400 });
      }
      me.avatarUrl = url;
      me.avatarDrawn = undefined;
      changed.push("Foto");
    }
  }
  // Selbst gestalteter Avatar: die Merkmale bleiben gespeichert, damit man später daran weiterbauen kann. Als Bild liegt er dort, wo
  // sonst das Foto liegt, darum zeigen ihn alle Seiten ohne Sonderfall.
  if (body.avatarMake && typeof body.avatarMake === "object") {
    const make = cleanMake(body.avatarMake);
    const url = await storePhoto(`tmax/users/${encodeURIComponent(me.email.toLowerCase())}/avatar`, `data:image/png;base64,${(await pngOf(make, 512)).toString("base64")}`);
    if (!url) return NextResponse.json({ error: "Der Avatar ließ sich nicht speichern. Bitte versuch es noch einmal." }, { status: 500 });
    me.avatarUrl = url;
    me.avatarMake = make;
    me.avatarDrawn = true;
    changed.push("Avatar");
  }
  // Kartenfarbe: nur die bekannten Werte; ein bloßer Farbwechsel braucht keinen Eintrag im Protokoll.
  const look = CARD_LOOKS.find((l) => l === body.cardLook);
  const newLook = Boolean(look && look !== me.cardLook);
  if (look) me.cardLook = look;
  // Ordnung von „Heute": nur Kürzel, ebenfalls ohne Eintrag im Protokoll.
  const home = mergeHome(me.home, body.home);
  if (home) me.home = home;
  if (!changed.length) {
    if (newLook || home) await saveUser(me);
    return NextResponse.json({ me: profileOf(me) });
  }
  await saveUser(me);
  // Das alte Bild liegt nicht weiter herum (31.12.2026). Erst nach dem Speichern: scheitert es, steht das alte noch da.
  if (body.avatar !== undefined || body.avatarMake) {
    await dropAvatars(me.email, me.avatarUrl).catch((e) => console.error("[profil] altes Bild", e));
    await updateJson<{ avatarUrl?: string }>(`tmax/market/people/${encodeURIComponent(me.email.toLowerCase())}.json`, (p) => (p ? { ...p, avatarUrl: me.avatarUrl } : undefined)).catch(() => undefined);
  }
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "profile.update",
    summary: `Profil geändert: ${changed.join(" + ")}`,
  });
  // Session mit frischem Namen neu ausstellen (Cookie im Response).
  const token = createSessionToken({ id: me.id, email: me.email, name: me.name, role: me.role, epoch: me.sessionEpoch || 0, demo: session.demo, sid: session.sid });
  return NextResponse.json(
    { me: profileOf(me) },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
