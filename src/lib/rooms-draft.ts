/**
 * Räume und Prioritäten aus einem Satz (Stefan, 26.12.2026, 17:14: „alles mit Nello einstellen"): „Zuerst WC, auf Kalk achten, dann
 * Küche, Flur zuletzt, Teeküche dazu" → neue Reihenfolge mit Hinweisen. Feste Regeln, damit es immer geht; ist ein Sprachmodell da,
 * liest es auch freiere Sätze (api/rooms, action „tell"). Hier wird nichts gespeichert: übernommen wird erst mit der Taste.
 */
import { kindOf, ROOM_KINDS } from "./rooms-data";

export type DraftRoom = { id?: string; name: string; focus: string; /** neu, hoch, runter, name, hinweis */ change?: "neu" | "hoch" | "runter" | "name" | "hinweis" };
export type RoomsDraft = { rooms: DraftRoom[]; removed: DraftRoom[]; changed: boolean };
type Have = { id?: string; name: string; focus?: string };

const TOP = /(?:^|\s)(?:zuerst|als erstes?|ganz (?:nach )?oben|nach (?:ganz )?oben|am wichtigsten|(?:der |die |das )?wichtigsten?|(?:fang\w*|start\w*|beginn\w*)(?=\s)|first|najpierw|сначала)(?=\s|$)/iu;
const LAST = /(?:^|\s)(?:zuletzt|als letztes?|ganz (?:nach )?unten|nach (?:ganz )?unten|am (?:schluss|ende)|unwichtig\w*|last|na końcu|в конце)(?=\s|$)/iu;
const SPOT = /(?:^|\s)(?:auf\s+)?(?:(?:priorität|prio|stufe)\s+([a-f])|auf\s+([a-f])|(?:platz|stelle|nummer)\s+(\d{1,2}))(?=\s|$)/iu;
const UP = /(?:^|\s)(?:höher|(?:eins|einen|eine stelle) (?:hoch|höher|nach oben|rauf)|wichtiger|rauf)(?=\s|$)/iu;
const DOWN = /(?:^|\s)(?:tiefer|niedriger|(?:eins|einen|eine stelle) (?:runter|tiefer|nach unten)|weniger wichtig|runter)(?=\s|$)/iu;
const GONE = /(?:^|\s)(?:weg|raus|entfern\w*|lösch\w*|streich\w*|(?:gibt es|gibts) nicht mehr|(?:brauch\w*|braucht) (?:wir |ihr |es )?nicht(?: mehr)?|remove|delete|usuń|убери|удали)(?=\s|$)/iu;
const PLUS = /(?:^|\s)(?:dazu|hinzu(?:fügen)?|ergänz\w*|anlegen|leg\w*(?=\s)|füg\w*(?=\s)|neue[rsn]?(?: raum)?|es gibt (?:auch )?noch|gibt es (?:auch )?noch|fehlt(?: noch)?|add|dodaj|добавь)(?=\s|$)/iu;
/** Rahmen eines Satzteils, trägt nichts zum Hinweis bei. */
const EDGE = /^(?:bitte|im|in|der|die|das|den|dem|des|am|an|beim|bei|zum|zur|soll|sollen|sollte|sind|ist|kommt|kommen|muss|müssen|und|dann|danach|anschließend|zunächst|mach|macht|machen|mit|jetzt|heute|morgen|auch|noch|sehr|ganz|steht|stehen|setz|setze|stell|stelle|schieb|schiebe|nimm|ein|eine|einen|einem|einer|raum|räume|räumen|alle|allen|erst|the|then|also|as|is|to|wichtig|wichtige|wichtigen|priorität|haben|hat|es|gibt|wir|ihr|will|möchte|ich|nello|hey|drankommen|dran|sein|werden|auf|von)$/iu;

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const cap = (s: string) => s.replace(/^./u, (c) => c.toUpperCase());
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const low = (s: string) => s.toLowerCase();

/** Fremde Wörter vorn und hinten weg, die Mitte bleibt, wie sie gesagt wurde. */
function rest(s: string): string {
  let w = tidy(s.replace(/^[\s:,–-]+|[\s:,–-]+$/g, "")).split(" ").filter(Boolean);
  // „auf Kalk achten" braucht sein „auf": vorn nur weg, wenn danach nichts mehr davon abhängt.
  while (w.length && EDGE.test(w[0].replace(/[:,]/g, "")) && !(/^auf$/i.test(w[0]) && w.length > 1)) w = w.slice(1);
  while (w.length && EDGE.test(w[w.length - 1].replace(/[:,]/g, ""))) w = w.slice(0, -1);
  return w.join(" ");
}

/** „Büros" → „Büro", „Behandlungsräume" → „Behandlungsraum": für mehrere neue Räume auf einmal. */
const single = (s: string) => s.replace(/räume$/iu, "raum").replace(/bäder$/iu, "bad").replace(/(flur)e$/iu, "$1").replace(/(büro|lobby|wc)s$/iu, "$1").replace(/(e)n$/iu, "$1");
const COUNT: Record<string, number> = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, two: 2, three: 3 };

type Hit = { at: number; end: number; rooms: DraftRoom[]; fresh?: string[] };
/** Welche Räume nennt dieser Satzteil? Erst der genaue Name, dann die Art („Toiletten" trifft das WC, „Behandlungsräume" beide). */
function hits(piece: string, list: DraftRoom[], open: boolean, fresh = false): Hit[] {
  const out: Hit[] = [];
  const free = (a: number, b: number) => !out.some((h) => a < h.end && b > h.at);
  for (const r of [...list].sort((a, b) => b.name.length - a.name.length)) {
    const m = new RegExp(`(?<![\\p{L}\\d])${esc(r.name)}(?![\\p{L}\\d])`, "iu").exec(piece);
    if (m && free(m.index, m.index + m[0].length)) out.push({ at: m.index, end: m.index + m[0].length, rooms: [r] });
  }
  for (const m of piece.matchAll(/[\p{L}-]+(?:\s\d{1,2}(?!\p{L}))?/gu)) {
    const word = m[0], a = m.index!, b = a + word.length;
    if (!free(a, b) || EDGE.test(word)) continue;
    const base = word.replace(/räume?n?$/iu, "raum");
    const kind = kindOf(base);
    // Kurze Zufallstreffer wie „ausgang" oder „umgang" sind kein Flur.
    if (kind === "sonst" || (kind === "flur" && !/^(?:flur\w*|gang|gänge)$/iu.test(word)) || (kind === "bad" && !/bad|bäder|wasch|sanit/iu.test(word))) continue;
    const num = /\s(\d{1,2})$/.exec(word)?.[1];
    const same = list.filter((r) => kindOf(r.name) === kind && (!num || new RegExp(`\\b${num}\\b`).test(r.name)));
    const plural = /(?:räume|en|s)$/iu.test(word);
    if (same.length && !fresh) out.push({ at: a, end: b, rooms: plural || same.length === 1 ? same : same.slice(0, 1) });
    else if (/^\p{Lu}|^wc/iu.test(word) || open) {
      const n = /(\p{L}+|\d)\s+$/u.exec(piece.slice(0, a)), many = n ? COUNT[low(n[1])] || (/^[2-9]$/.test(n[1]) ? Number(n[1]) : 0) : 0;
      if (many) out.push({ at: a - n![0].length, end: b, rooms: [], fresh: Array.from({ length: many }, (_, i) => `${cap(single(word))} ${i + 1}`) });
      else out.push({ at: a, end: b, rooms: [], fresh: [cap(word)] });
    }
  }
  return out.sort((x, y) => x.at - y.at);
}

/** Welche vorhandenen Räume nennt ein kurzer Text? Für Aufgaben: „Toiletten putzen" trifft das WC, „Behandlungsräume" beide. */
export function roomsNamed(text: string, have: { id: string; name: string }[]): { id: string; name: string; text: string }[] {
  const list: DraftRoom[] = have.map((r) => ({ id: r.id, name: r.name, focus: "" }));
  const out: { id: string; name: string; text: string }[] = [];
  for (const h of hits(text, list, false)) for (const r of h.rooms) if (!out.some((x) => x.id === r.id)) out.push({ id: r.id!, name: r.name, text: text.slice(h.at, h.end) });
  return out;
}

export function draftRooms(raw: string, have: Have[]): RoomsDraft {
  let list: DraftRoom[] = have.map((r) => ({ id: r.id, name: r.name, focus: r.focus || "" }));
  const gone: DraftRoom[] = [];
  let ends: DraftRoom[] = [];
  const moved = new Set<DraftRoom>();
  const place = (rs: DraftRoom[], to: number) => {
    for (const r of rs) moved.add(r);
    list = list.filter((r) => !rs.includes(r));
    const i = Math.max(0, Math.min(to, list.length));
    list.splice(i, 0, ...rs);
    return i + rs.length;
  };
  const note = (r: DraftRoom, s: string, glue: string) => { r.focus = (glue && r.focus ? r.focus + glue + s : cap(s)).slice(0, 200); };

  for (const sentence of raw.replace(/ [–—] /g, ", ").split(/[.;!?\n]+(?=\s|$)/).map(tidy).filter(Boolean)) {
    const ren = /^(?:bitte\s+)?(?:nenn\w*|benenn\w*)\s+(?:den |die |das )?(.+?)\s+(?:(?:jetzt|um in|in)\s+)(.+?)(?:\s+um)?$/iu.exec(sentence) || /^(?:der |die |das )?(.+?)\s+(?:heißt|heissen|heißen)\s+(?:jetzt|ab jetzt|nun)\s+(.+)$/iu.exec(sentence);
    if (ren) { const h = hits(ren[1], list, false)[0]; if (h?.rooms[0]) { h.rooms[0].name = cap(tidy(ren[2])).slice(0, 60); continue; } }

    if (/tausch/iu.test(sentence)) {
      const [a, b] = hits(sentence, list, false).flatMap((h) => h.rooms.slice(0, 1)).map((x) => list.indexOf(x));
      if (a >= 0 && b >= 0) { moved.add(list[a]); moved.add(list[b]); [list[a], list[b]] = [list[b], list[a]]; }
      continue;
    }

    // Satzteile mit dem Bindewort davor, damit „Armaturen und Fugen" im Hinweis wieder zusammenfindet.
    const parts: { glue: string; text: string }[] = [];
    let glue = "";
    for (const x of sentence.split(/(\s*,\s*(?:und\s+)?(?:dann|danach|anschließend)?\s*|\s+(?:und\s+)?(?:dann|danach|anschließend)\s+|\s+und\s+)/iu)) {
      if (/^\s*(?:,|und|dann|danach|anschließend)|^\s+(?:und|dann|danach|anschließend)\s+$/iu.test(x) && /^[\s,]*(?:und)?\s*(?:dann|danach|anschließend)?[\s,]*$/iu.test(x)) glue = x;
      else if (tidy(x)) { parts.push({ glue, text: tidy(x) }); glue = ""; }
    }
    const plain = parts.length > 1 && !PLUS.test(sentence) && parts.every((p) => { const h = hits(p.text, list, true); return h.length > 0 && !rest(h.reduceRight((s, k) => s.slice(0, k.at) + s.slice(k.end), p.text)); });
    let run = plain ? 0 : -1;
    let last: DraftRoom[] = [];
    let adding = false;
    for (const { glue: g, text } of parts) {
      const plus = PLUS.test(text);
      adding = adding || (plus && !GONE.test(text));
      let hit = hits(text, list, plus || adding, plus || adding);
      let left = hit.reduceRight((s, k) => `${s.slice(0, k.at)} ${s.slice(k.end)}`, text);
      const word = (re: RegExp) => { const m = re.exec(left); if (m) left = `${left.slice(0, m.index)} ${left.slice(m.index + m[0].length)}`; return m; };
      // Ein neuer Raum darf auch heißen, wie ihn keine Liste kennt: „Sauna dazu".
      if (plus && !hit.length) {
        const n = rest([PLUS, LAST, TOP, SPOT].reduce((v, re) => v.replace(re, " "), text));
        if (n && n.length <= 60) { hit = [{ at: 0, end: 0, rooms: [], fresh: [cap(n)] }]; left = text.replace(n, " "); }
      }
      if (!hit.length) {
        // Kein Raum genannt: gehört zum Raum davor.
        const s = rest(text);
        if (last.length && s && !TOP.test(` ${text}`) && !LAST.test(` ${text}`)) for (const r of last) note(r, r.focus && r.focus !== (have.find((h) => h.id === r.id)?.focus || "") ? tidy(text) : s, r.focus && r.focus !== (have.find((h) => h.id === r.id)?.focus || "") ? (/und/i.test(g) ? " und " : ", ") : "");
        else if (TOP.test(` ${text}`)) run = 0;
        continue;
      }
      const spot = word(SPOT), up = word(UP), down = word(DOWN), bottom = word(LAST), top = word(TOP), away = word(GONE);
      word(PLUS);
      const rel = hit.length === 2 && !away ? /(?:^|\s)(vor|nach|hinter|unter|über)(?=\s|$)/iu.exec(text.slice(hit[0].end, hit[1].at)) : null;

      const rs: DraftRoom[] = [];
      for (const h of hit) {
        if (h.rooms.length) rs.push(...h.rooms.filter((r) => !rs.includes(r)));
        else if (h.fresh && !away) for (const n of h.fresh) { const r: DraftRoom = { name: n.slice(0, 60), focus: "" }; list.push(r); rs.push(r); }
      }
      if (!rs.length) continue;
      if (away) { gone.push(...rs.filter((r) => r.id)); list = list.filter((r) => !rs.includes(r)); last = []; continue; }
      if (rel || spot || top || up || down) ends = ends.filter((r) => !rs.includes(r));
      if (rel && rs.length === 2) { const [a, b] = rs; list = list.filter((r) => r !== a); const i = list.indexOf(b); list.splice(/vor|über/i.test(rel[1]) ? i : i + 1, 0, a); moved.add(a); left = left.replace(new RegExp(`\\b${rel[1]}\\b`, "iu"), " "); }
      else if (spot) run = place(rs, spot[3] ? Number(spot[3]) - 1 : "abcdef".indexOf(low(spot[1] || spot[2])));
      else if (bottom) { place(rs, list.length); run = -1; ends = [...ends.filter((r) => !rs.includes(r)), ...rs]; }
      else if (top) run = place(rs, 0);
      else if (up) place(rs, Math.max(0, list.indexOf(rs[0]) - 1));
      else if (down) place(rs, list.indexOf(rs[0]) + 1);
      else if (run >= 0 || /dann|danach|anschließend/i.test(g)) run = place(rs, run >= 0 ? run : last.length ? list.indexOf(last[last.length - 1]) + 1 : 0);
      const s = rest(left);
      if (s && /\p{L}{3,}/u.test(s)) for (const r of rs) note(r, s, "");
      last = rs;
    }
  }
  // „Flur zuletzt, Sauna dazu": wer zuletzt sein soll, bleibt hinter dem, was danach noch dazukommt.
  if (ends.length) list = [...list.filter((r) => !ends.includes(r)), ...ends.filter((r) => list.includes(r))];
  return diff(have, list, gone, moved);
}

/** Was hat sich geändert? Verschoben gilt nur, wer wirklich bewegt wurde, nicht alle, die dadurch nachrutschen. */
export function diff(have: Have[], next: DraftRoom[], gone: DraftRoom[], moved?: Set<DraftRoom>): RoomsDraft {
  const old = next.map((r) => (r.id ? have.findIndex((h) => h.id === r.id) : -1));
  const at = old.map((o, i) => ({ o, i })).filter((x) => x.o >= 0);
  // Längste Folge, die ihre Reihenfolge behalten hat.
  const len = at.map(() => 1), prev = at.map(() => -1);
  at.forEach((x, i) => { for (let j = 0; j < i; j++) if (at[j].o < x.o && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; } });
  const stay = new Set<number>();
  for (let k = len.length ? len.indexOf(Math.max(...len)) : -1; k >= 0; k = prev[k]) stay.add(at[k].i);
  const rooms = next.map((r, i): DraftRoom => {
    const was = old[i] >= 0 ? have[old[i]] : null;
    const { id, name, focus } = r;
    // Rang unter den Räumen, die es vorher schon gab.
    const before = have.slice(0, Math.max(0, old[i])).filter((h) => next.some((n) => n.id === h.id)).length, now = at.filter((x) => x.i < i).length;
    const went = before !== now && (moved ? moved.has(r) : !stay.has(i));
    const change = !was ? "neu" : went ? (now < before ? "hoch" : "runter") : was.name !== name ? "name" : (was.focus || "") !== focus ? "hinweis" : undefined;
    return { ...(id ? { id } : {}), name, focus, ...(change ? { change } : {}) };
  });
  return { rooms, removed: gone.map(({ id, name, focus }) => ({ id, name, focus })), changed: gone.length > 0 || rooms.some((r) => r.change) };
}

/** Antwort des Sprachmodells prüfen: nichts verschwindet, was nicht ausdrücklich gestrichen wurde. */
export function fromModel(have: Have[], raw: unknown): RoomsDraft | null {
  const j = raw as { rooms?: unknown; remove?: unknown };
  if (!Array.isArray(j?.rooms)) return null;
  const clean = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/ [–—] /g, ", ").trim().slice(0, n) : "");
  const drop = new Set(Array.isArray(j.remove) ? j.remove.map(String) : []);
  const seen = new Set<string>();
  const next: DraftRoom[] = [];
  for (const x of j.rooms.slice(0, 40) as Record<string, unknown>[]) {
    const was = have.find((h) => h.id && h.id === x?.id) || have.find((h) => low(h.name) === low(clean(x?.name, 60)));
    const name = clean(x?.name, 60) || was?.name || "";
    if (!name || (was?.id && (seen.has(was.id) || drop.has(was.id)))) continue;
    if (was?.id) seen.add(was.id);
    next.push({ ...(was?.id ? { id: was.id } : {}), name, focus: "focus" in (x || {}) ? clean(x.focus, 200) : was?.focus || "" });
  }
  const gone = have.filter((h) => h.id && drop.has(h.id)).map((h) => ({ id: h.id, name: h.name, focus: h.focus || "" }));
  for (const h of have) if (h.id && !seen.has(h.id) && !drop.has(h.id)) next.push({ id: h.id, name: h.name, focus: h.focus || "" });
  return next.length || gone.length ? diff(have, next, gone) : null;
}

export const KIND_NAMES = ROOM_KINDS.filter((k) => k.id !== "sonst").map((k) => k.name);
