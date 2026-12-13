/**
 * Mit Code beitreten (Stefan, 13.12.2026, 19:35 Uhr): Wer auf der
 * Website einen Einladungs-Code eingibt (oder „Mit Code beitreten"
 * wählt), landet nach dem Anmelden direkt in der Code-Eingabe — mit
 * dem Code schon eingetragen. Gemerkt bis zum Beitritt (max. 1 Tag).
 */
const KEY = "schifta:join-code";

export function rememberJoin(code: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code: code.trim().toUpperCase(), at: Date.now() }));
  } catch {}
}

export function pendingJoin(): { code: string } | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as { code: string; at: number };
    if (Date.now() - d.at > 864e5) {
      localStorage.removeItem(KEY);
      return null;
    }
    return { code: d.code || "" };
  } catch {
    return null;
  }
}

export function clearJoin() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
