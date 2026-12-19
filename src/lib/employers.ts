/**
 * Mehrere Arbeitgeber je Person (Stefan, 15.12.2026).
 *
 * Ein Konto, beliebig viele Arbeitsplätze. Oben am Konto (companyId, role,
 * memberRole …) steht immer der GERADE GEWÄHLTE Arbeitsplatz, so gilt die ganze
 * Rechte-Prüfung unverändert weiter. Die übrigen liegen als `memberships`
 * daneben. `switchEmployer` tauscht beide.
 *
 * Trennung: Einsätze und Schichten tragen `companyId`. Eine Firma sieht über
 * `scopeTo` nur, was bei ihr gearbeitet wurde, nie Zeiten oder Orte eines
 * anderen Arbeitgebers. Die Person selbst sieht alles zusammen, mit dem Namen
 * des Arbeitgebers dabei. Alte Daten ohne companyId gehören zum ersten
 * Arbeitgeber (`homeCompanyId`).
 *
 * Wird ein Konto aus Sicht einer anderen Firma gelesen, trägt es `asCompany`;
 * `saveUser` (lib/auth) schreibt Änderungen dann in die richtige Mitgliedschaft.
 */
import type { StoredUser, Workplace } from "./types";

/** Felder, die je Arbeitgeber verschieden sind. */
export const WORKPLACE_FIELDS = ["role", "memberRole", "vacationDays", "vacationCarry", "qualifications", "payroll", "startDate", "weeklyHours"] as const;

export const MAX_EMPLOYERS = 8;

function pickFields(u: StoredUser): Omit<Workplace, "companyId" | "joinedAt" | "own"> {
  const out: Record<string, unknown> = {};
  for (const k of WORKPLACE_FIELDS) if (u[k] !== undefined) out[k] = u[k];
  return out as Omit<Workplace, "companyId" | "joinedAt" | "own">;
}

function applyFields(u: StoredUser, w: Workplace | null): StoredUser {
  const next = { ...u } as Record<string, unknown>;
  for (const k of WORKPLACE_FIELDS) {
    if (w && w[k] !== undefined) next[k] = w[k];
    else if (k !== "role") delete next[k];
  }
  if (!w) next.role = "solo";
  return next as StoredUser;
}

/** Vor einem Beitritt: den jetzigen Arbeitsplatz zur Seite legen. `activeId` = Firma laut companyOfUser. */
export function stashActive(u: StoredUser, activeId: string | null, own: boolean): StoredUser {
  if (!activeId) return u;
  const rest = (u.memberships || []).filter((m) => m.companyId !== activeId);
  return {
    ...u,
    homeCompanyId: u.homeCompanyId || activeId,
    memberships: [...rest, { ...pickFields(u), companyId: activeId, own: own || undefined, joinedAt: u.workplaceSince || u.startDate || new Date().toISOString() }].slice(-MAX_EMPLOYERS),
  };
}

/** Neuer Arbeitsplatz wird der gewählte; eine alte Mitgliedschaft dort entfällt. */
export function enterWorkplace(u: StoredUser, companyId: string): StoredUser {
  const fresh = applyFields(u, null);
  return { ...fresh, companyId, workplaceSince: new Date().toISOString(), memberships: (u.memberships || []).filter((m) => m.companyId !== companyId) };
}

/** Anderen Arbeitsplatz wählen. null = dort gibt es keine Mitgliedschaft. */
export function switchEmployer(u: StoredUser, activeId: string | null, activeOwn: boolean, targetId: string): StoredUser | null {
  if (targetId === activeId) return u;
  const target = (u.memberships || []).find((m) => m.companyId === targetId);
  if (!target) return null;
  const stashed = stashActive(u, activeId, activeOwn);
  const next = applyFields(stashed, target);
  return {
    ...next,
    companyId: target.own ? undefined : target.companyId,
    workplaceSince: target.joinedAt,
    memberships: (stashed.memberships || []).filter((m) => m.companyId !== targetId),
  };
}

/**
 * Vom Mitarbeiter zum Inhaber (Stefan, 16.12.2026). `keep`: die bisherige Stelle
 * bleibt als weiterer Arbeitgeber, nichts geht verloren. Sonst endet sie hier.
 * Alte Zeiten bleiben in beiden Fällen bei der alten Firma (homeCompanyId).
 */
export function becomeOwner(u: StoredUser, activeId: string | null, keep: boolean): StoredUser {
  const base = activeId ? (keep ? stashActive(u, activeId, false) : { ...u, homeCompanyId: u.homeCompanyId || activeId, memberships: (u.memberships || []).filter((m) => m.companyId !== activeId) }) : u;
  return { ...applyFields(base, null), role: "lead", companyId: undefined, freelance: undefined, workplaceSince: new Date().toISOString() };
}

/** Konto aus Sicht einer Firma: gewählt oder als weitere Mitgliedschaft. null = gehört nicht dazu. */
export function viewAs(u: StoredUser, companyId: string): StoredUser | null {
  if (u.companyId === companyId) return u;
  const m = (u.memberships || []).find((x) => x.companyId === companyId && !x.own);
  if (!m) return null;
  return { ...applyFields(u, m), companyId, asCompany: companyId };
}

/** Änderungen aus Sicht einer anderen Firma in die Mitgliedschaft zurückführen (für saveUser). */
export function mergeView(stored: StoredUser, view: StoredUser): StoredUser {
  const at = view.asCompany!;
  const next: Record<string, unknown> = { ...view };
  delete next.asCompany;
  for (const k of [...WORKPLACE_FIELDS, "companyId", "memberships", "homeCompanyId", "workplaceSince"] as const) {
    if (stored[k] === undefined) delete next[k];
    else next[k] = stored[k];
  }
  const old = (stored.memberships || []).find((m) => m.companyId === at);
  const others = (stored.memberships || []).filter((m) => m.companyId !== at);
  next.memberships = view.companyId === at && old ? [...others, { ...pickFields(view), companyId: at, joinedAt: old.joinedAt }] : others;
  return next as StoredUser;
}

/** Nach einem Austritt ohne gewählte Firma: der nächste Arbeitgeber rückt nach. */
export function fillActive(u: StoredUser): StoredUser {
  if (u.companyId || u.role === "lead" || !u.memberships?.length) return u;
  return switchEmployer(u, null, false, u.memberships[0].companyId) || u;
}

/** Nur die Daten, die zu dieser Firma gehören. */
export function scopeTo<T extends { companyId?: string }>(companyId: string, person: Pick<StoredUser, "homeCompanyId">, items: T[]): T[] {
  const home = person.homeCompanyId;
  if (!home) return items;
  return items.filter((i) => (i.companyId || home) === companyId);
}

/* Erster Arbeitgeber je Konto, gemerkt beim Lesen (findUser, companyMembers):
   So braucht die Firmen-Sicht keinen zusätzlichen Abruf je Person. */
const homes = new Map<string, string | null>();
export function rememberHome(u: StoredUser | null): void {
  if (!u?.email) return;
  if (homes.size > 5000) homes.clear();
  homes.set(u.email.toLowerCase(), u.homeCompanyId || null);
}
export function homeOf(email: string): string | null | undefined {
  return homes.get(email.toLowerCase());
}
