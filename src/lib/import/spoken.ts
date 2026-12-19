/**
 * Erzählte Daten ohne Sprachmodell (Stefan, 16.12.2026: Importieren per Sprache):
 * „Im Team sind Anna, Ben und Marek. Wir putzen die Praxis Sommer in der Hauptstraße 5
 * in 84028 Landshut und das Fitnessstudio am Marktplatz 2." Feste Regeln für Team und
 * Objekte. Was nicht eindeutig ist, bleibt weg; die Prüfung danach zeigt, was fehlt.
 */
import { toTables, type ReadTable } from "./vision";

const TEAM = /\b(?:im team (?:sind|ist)|(?:mein|unser) team(?: ist| sind|:)?|(?:meine |unsere |die )?(?:mitarbeiter(?:innen)?|kollegen|leute|angestellten)(?: sind| heißen|:)?|bei (?:uns|mir) arbeite[nt]|für (?:uns|mich) arbeite[nt]|wir sind(?! eine?\b))\s+/i;
const SITES = /\b(?:wir (?:putzen|reinigen|betreuen|machen)|ich (?:putze|reinige|betreue)|(?:meine |unsere |die )?(?:objekte|einsatzorte|kunden|gebäude)(?: sind| heißen|:)?|(?:das|ein) (?:neue[s]? )?objekt (?:ist|heißt))\s+/i;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]{2,}/;
const ADDRESS = /\s*,?\s*(?:in der|in dem|im|in|am|an der|an dem|auf der|auf dem)?\s*((?:[\p{Lu}][\p{L}.-]*\s+){0,3}[\p{Lu}][\p{L}.-]*\s+\d+\s?[a-z]?)(?=$|[\s,])(?:\s*,?\s*(?:in\s+)?(?:(\d{4,5})\s+)?([\p{Lu}][\p{L}.-]+(?:\s+(?:am|an der|bei|im)\s+[\p{Lu}][\p{L}.-]+)?)?)?/u;

const items = (s: string) => s.split(/\s*(?:,|;|\bund\b|\bsowie\b)\s*/i).map((x) => x.trim()).filter(Boolean);
const bare = (s: string) => s.replace(/^(?:auch|noch|die|das|der|den|dem|eine?n?|und|außerdem|dann)\s+/i, "").replace(/[\s,.:;]+$/, "").trim();

function people(s: string) {
  return items(s).flatMap((raw) => {
    const email = EMAIL.exec(raw)?.[0] || "";
    const name = bare(raw.replace(EMAIL, "").replace(/\b(?:mit|e-?mail|adresse)\b.*$/i, ""));
    // Namen: ein bis drei Wörter, jedes groß geschrieben.
    return /^\p{Lu}[\p{L}'-]+(?:\s+\p{Lu}[\p{L}'-]+){0,2}$/u.test(name) ? [{ name, email }] : [];
  });
}

function places(s: string) {
  const out: { name: string; street: string; zip: string; city: string }[] = [];
  let rest = s;
  for (let i = 0; i < 40 && rest.trim(); i++) {
    const m = ADDRESS.exec(rest);
    if (!m) { for (const n of items(rest)) out.push({ name: bare(n), street: "", zip: "", city: "" }); break; }
    // Vor der Adresse können noch Objekte ohne Adresse stehen; das letzte gehört zu ihr.
    const before = items(rest.slice(0, m.index));
    const name = before.pop();
    for (const n of before) out.push({ name: bare(n), street: "", zip: "", city: "" });
    out.push({ name: name ? bare(name) : m[1], street: m[1].trim(), zip: m[2] || "", city: m[3] || "" });
    rest = rest.slice(m.index + m[0].length).replace(/^\s*(?:,|und\b|sowie\b)\s*/i, "");
  }
  return out.filter((p) => /\p{L}{2,}/u.test(p.name) && p.name.length <= 80);
}

export function readSpoken(text: string): ReadTable[] {
  const employees: { name: string; email: string }[] = [];
  const sites: ReturnType<typeof places> = [];
  // Punkt nach Abkürzung („Dr.", „Str.") beendet keinen Satz.
  for (const raw of text.split(/\n+|(?<!\b(?:Dr|St|Nr|Hr|Fr|Prof)|[Ss]tr)[.!?]\s+/)) {
    const line = raw.replace(/[.!?\s]+$/, "");
    const hits = [TEAM.exec(line), SITES.exec(line)].map((m, kind) => ({ m, kind })).filter((h) => h.m).sort((a, b) => a.m!.index - b.m!.index);
    hits.forEach((h, i) => {
      const part = line.slice(h.m!.index + h.m![0].length, hits[i + 1]?.m!.index ?? undefined).replace(/\s*(?:,|\bund\b)\s*$/i, "");
      if (h.kind === 0) employees.push(...people(part));
      else sites.push(...places(part));
    });
  }
  return toTables({ employees, sites });
}
