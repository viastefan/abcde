import { NextResponse } from "next/server";
import { findUser } from "./auth";
import { companyOfUser } from "./company";
import { recordProtocol } from "./protocol";
import { currentUser } from "./session";

/**
 * Schreibt eine gelungene Änderung in die Protokoll-Kette der Firma
 * (Stefan, 15.12.2026: „alles soll dokumentiert sein"). Für Wege, die nicht
 * selbst protokollieren. `say` macht aus Anfrage und Antwort einen Satz;
 * null = nichts zu notieren. Ein Fehler hier hält die Aktion nie auf.
 */
type Handler = (req: Request) => Promise<Response>;
export function logged(area: string, run: (req: Request) => Promise<Response | undefined>, say: (b: Record<string, unknown>, d: Record<string, unknown>) => string | null): Handler {
  return async (req) => {
    const copy = req.clone();
    const res = (await run(req)) || NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
    if (!res.ok) return res;
    try {
      const body = ((await copy.json().catch(() => null)) || {}) as Record<string, unknown>;
      const data = ((await res.clone().json().catch(() => null)) || {}) as Record<string, unknown>;
      const summary = say(body, data);
      const session = summary ? await currentUser() : null;
      const me = session ? await findUser(session.email) : null;
      const company = me ? await companyOfUser(me) : null;
      if (summary && me && company) await recordProtocol(company.id, { kind: "log", actorEmail: me.email, actorName: me.name, summary: summary.slice(0, 240), refType: area });
    } catch {
      /* Protokoll ist Zusatz, die Aktion ist schon gelungen. */
    }
    return res;
  };
}
/** Kurzer Text aus einem Feld, sonst leer. */
export const txt = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 80) : "");
/** „: Name", wenn es einen gibt. */
export const von = (...v: unknown[]) => { const t = v.map(txt).find(Boolean); return t ? `: ${t}` : ""; };
