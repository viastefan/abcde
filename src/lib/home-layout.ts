/**
 * „Heute" selbst zusammenstellen (E3, Stefan, 28.12.2026, 17:37: „alles anpinnbar und verschiebbar bei Heute").
 * Je Konto und je Sicht (Leitung, Kraft) gemerkt: Reihenfolge, oben angepinnt, ausgeblendet. Es sind nur Kürzel der Abschnitte, keine
 * Daten. Kennt eine App ein Kürzel nicht, übergeht sie es; fehlt eines, steht es an seiner üblichen Stelle.
 */
export type HomeLayout = { order: string[]; pinned: string[]; hidden: string[]; /** Wann geändert (ISO). Die jüngste Fassung gilt. */ at: string };
export const HOME_VIEWS = ["leitung", "kraft"] as const;
export type HomeView = (typeof HOME_VIEWS)[number];
export type HomeLayouts = Partial<Record<HomeView, HomeLayout>>;

const ID = /^[a-z]{2,16}$/;
const ids = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && ID.test(x)))].slice(0, 24) : []);

/** Übernimmt, was neuer ist als das Gespeicherte. `null`: nichts zu ändern. */
export function mergeHome(before: HomeLayouts | undefined, body: unknown, now = Date.now()): HomeLayouts | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const next: HomeLayouts = { ...before };
  let changed = false;
  for (const view of HOME_VIEWS) {
    const raw = (body as Record<string, unknown>)[view];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const r = raw as Record<string, unknown>;
    const said = typeof r.at === "string" ? Date.parse(r.at) : NaN;
    // Eine vorgehende Uhr am Handy darf spätere Änderungen von anderen Geräten nicht aussperren.
    const at = new Date(Number.isFinite(said) ? Math.min(said, now) : now).toISOString();
    const old = before?.[view];
    if (old && old.at > at) continue;
    const hidden = ids(r.hidden);
    next[view] = { order: ids(r.order), pinned: ids(r.pinned).filter((x) => !hidden.includes(x)), hidden, at };
    changed = true;
  }
  return changed ? next : null;
}
