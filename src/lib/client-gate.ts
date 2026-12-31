/**
 * Auftraggeber (Kunde) einer Firma: eigene Ansicht mit seinen Objekten, Kontrollen und den
 * für Kunden freigegebenen Dokumenten. Alles, was zum Team gehört (Chat, Schichten, Plan,
 * Anträge, fremde Objekte, Kollegen), sperrt der Server und nicht nur die Oberfläche
 * (Konten-Prüfung, 22.12.2026). Seit 30.12.2026 darf er der Leitung direkt schreiben (lib/chat-people, `clients: true`)
 * und Nello lesend fragen (lib/ai/client-ask). Neue Team-Routen rufen `clientStop`, neue Antworten mit
 * Objekten filtern mit `ownSites`.
 */
import { NextResponse } from "next/server";
import type { Company, StoredUser } from "./types";

type Who = Pick<StoredUser, "email" | "memberRole"> | null | undefined;
type Firm = Pick<Company, "ownerEmail"> | null | undefined;

const low = (s: string | undefined) => (s || "").trim().toLowerCase();

/** Ist dieses Konto in dieser Firma Auftraggeber? Die Inhaberin ist es nie. */
export function isClientOf(me: Who, company: Firm): boolean {
  return Boolean(me && company) && me!.memberRole === "client" && low(company!.ownerEmail) !== low(me!.email);
}

/** 403 für Auftraggeber, sonst null. */
export function clientStop(me: Who, company: Firm): NextResponse | null {
  return isClientOf(me, company)
    ? NextResponse.json({ error: "Das gehört zum Team. Als Auftraggeber siehst du deine Objekte und Kontrollen." }, { status: 403 })
    : null;
}

/** Nur die Objekte, die diesem Auftraggeber zugeordnet sind. */
export function ownSites<T extends { clientEmail?: string }>(me: { email: string }, sites: T[] | undefined): T[] {
  const mine = low(me.email);
  return (sites || []).filter((s) => low(s.clientEmail) === mine);
}
