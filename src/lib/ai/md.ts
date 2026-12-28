/**
 * Nellos Antworten lesbar machen (Stefan, 28.12.2026, 13:21): Das Sprachmodell schreibt Fettdruck, Listen und kleine Tabellen als Markdown.
 * Hier wird daraus eine kurze Liste von Blöcken, ohne HTML und ohne Bibliothek. Gleich gebaut auf dem iPhone (`NelloText.swift`) und auf
 * Android (`NelloText.kt`). Prüfen: `npx tsx scripts/md-check.ts`.
 */
export type Run = { text: string; bold?: boolean; code?: boolean; href?: string };
export type Block =
  | { kind: "p" | "h"; runs: Run[] }
  | { kind: "li"; mark: string; depth: number; runs: Run[] }
  | { kind: "table"; head: Run[][]; rows: Run[][][] };

const INLINE = /\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(?<![*\w])\*([^*\s][^*]*?)\*(?![*\w])/g;

export function runs(s: string): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const m of s.matchAll(INLINE)) {
    if (m.index > at) out.push({ text: s.slice(at, m.index) });
    if (m[1] || m[2]) out.push({ text: m[1] || m[2], bold: true });
    else if (m[3]) out.push({ text: m[3], code: true });
    else if (m[4]) out.push({ text: m[4], href: m[5] });
    else out.push({ text: m[6] });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ text: s.slice(at) });
  return out;
}

const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => runs(c.trim()));

export function blocks(text: string): Block[] {
  const out: Block[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let open = false; // läuft gerade ein Absatz?
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    if (!l.trim() || /^\s*([-*_])\1{2,}\s*$/.test(l) || /^\s*```/.test(l)) { open = false; continue; }
    if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] || "") && (lines[i + 1] || "").includes("-")) {
      const rows: Run[][][] = [];
      let k = i + 2;
      for (; k < lines.length && /^\s*\|.*\|\s*$/.test(lines[k]); k += 1) rows.push(cells(lines[k]));
      out.push({ kind: "table", head: cells(l), rows });
      i = k - 1; open = false; continue;
    }
    const h = /^\s*#{1,6}\s+(.+?)\s*#*$/.exec(l);
    if (h) { out.push({ kind: "h", runs: runs(h[1]) }); open = false; continue; }
    const li = /^(\s*)(?:([-*•])|(\d{1,3})[.)](?!\s+(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\b))\s+(.+)$/.exec(l);
    if (li) { out.push({ kind: "li", mark: li[3] ? `${li[3]}.` : "", depth: li[1].length >= 2 ? 1 : 0, runs: runs(li[4]) }); open = false; continue; }
    const last = out[out.length - 1];
    if (open && last?.kind === "p") last.runs.push({ text: "\n" }, ...runs(l.trim()));
    else out.push({ kind: "p", runs: runs(l.trim()) });
    open = true;
  }
  return out;
}

const flat = (r: Run[]) => r.map((x) => x.text).join("");
/** Die Antwort als reiner Text: zum Kopieren und Vorlesen. */
export const plainText = (text: string) =>
  blocks(text)
    .map((b) => (b.kind === "table" ? [b.head, ...b.rows].map((r) => r.map(flat).join(", ")).join("\n") : b.kind === "li" ? `${b.depth ? "   " : ""}${b.mark || "•"} ${flat(b.runs)}` : flat(b.runs)))
    .join("\n");
