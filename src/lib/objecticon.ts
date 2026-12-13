import { createRequire } from "node:module";

/**
 * Objekt-Zeichen (Stefan, 13.12.2026): Jedes Objekt bekommt passend zu
 * seiner Bezeichnung ein Icon aus Tabler Icons (MIT, github.com/tabler/
 * tabler-icons, ~5.600 Linien-Icons mit Suchbegriffen). Die Bezeichnung
 * ist deutsch („Praxis Dr. Sommer"), die Suchbegriffe englisch: Ein
 * Wörterbuch für Objekte der Gebäudereinigung übersetzt Wortteile, dann
 * wird über Icon-Name und Suchbegriffe gewertet. Es gibt IMMER ein
 * Ergebnis — notfalls das neutrale Gebäude.
 */

type Meta = { name: string; category?: string; tags?: (string | number)[] };
export type IconNode = [string, Record<string, string>][];

const require = createRequire(import.meta.url);
let META: Meta[] | null = null;
let NODES: Record<string, IconNode> | null = null;

function load() {
  if (!META) {
    const raw = require("@tabler/icons/icons.json") as Record<string, Meta>;
    META = Object.values(raw);
    NODES = require("@tabler/icons/tabler-nodes-outline.json") as Record<string, IconNode>;
  }
  return { meta: META!, nodes: NODES! };
}

/** Deutsche Wortteile → englische Begriffe (erster Treffer zählt am meisten).
 *  Reihenfolge: spezifisch vor allgemein („zahnarzt" vor „arzt"). */
const DICT: [string, string[]][] = [
  ["zahnarzt", ["dental", "tooth"]],
  ["zahn", ["dental", "tooth"]],
  ["tierarzt", ["paw", "vet"]],
  ["tierklinik", ["paw"]],
  ["kieferorth", ["dental"]],
  ["physio", ["stretching", "massage"]],
  ["praxis", ["stethoscope", "medical"]],
  ["arzt", ["stethoscope", "doctor"]],
  ["ärzt", ["stethoscope", "doctor"]],
  ["klinik", ["building-hospital", "hospital"]],
  ["krankenhaus", ["building-hospital", "hospital"]],
  ["hospital", ["building-hospital"]],
  ["pflege", ["wheelchair", "heart-handshake"]],
  ["senior", ["wheelchair"]],
  ["apotheke", ["pill", "pharmacy"]],
  ["labor", ["flask", "microscope"]],
  ["kita", ["baby-carriage", "kindergarten"]],
  ["kindergarten", ["baby-carriage"]],
  ["krippe", ["baby-carriage"]],
  ["grundschule", ["school"]],
  ["schule", ["school"]],
  ["gymnasium", ["school"]],
  ["universität", ["school"]],
  ["uni ", ["school"]],
  ["hochschule", ["school"]],
  ["bibliothek", ["books", "library"]],
  ["bücherei", ["books"]],
  ["museum", ["building-museum"]],
  ["theater", ["masks-theater"]],
  ["kino", ["movie"]],
  ["kirche", ["building-church"]],
  ["gemeinde", ["building-church", "building-community"]],
  ["moschee", ["building-mosque"]],
  ["rathaus", ["building-community"]],
  ["amt", ["building-community"]],
  ["behörde", ["building-community"]],
  ["gericht", ["scale"]],
  ["kanzlei", ["scale", "gavel"]],
  ["anwalt", ["scale", "gavel"]],
  ["notar", ["writing-sign", "scale"]],
  ["steuer", ["calculator", "receipt-tax"]],
  ["bank", ["building-bank"]],
  ["sparkasse", ["building-bank"]],
  ["versicherung", ["umbrella", "shield-check"]],
  ["polizei", ["shield", "police"]],
  ["feuerwehr", ["firetruck", "fire"]],
  ["bahnhof", ["train"]],
  ["flughafen", ["plane"]],
  ["parkhaus", ["parking"]],
  ["tiefgarage", ["parking"]],
  ["garage", ["garage"]],
  ["autohaus", ["car"]],
  ["werkstatt", ["tool", "tools"]],
  ["tankstelle", ["gas-station"]],
  ["hotel", ["bed", "building-skyscraper"]],
  ["pension", ["bed"]],
  ["ferienwohnung", ["bed"]],
  ["restaurant", ["tools-kitchen-2", "restaurant"]],
  ["gasthaus", ["tools-kitchen-2"]],
  ["gaststätte", ["tools-kitchen-2"]],
  ["kantine", ["tools-kitchen-2"]],
  ["mensa", ["tools-kitchen-2"]],
  ["küche", ["chef-hat", "kitchen"]],
  ["café", ["coffee"]],
  ["cafe", ["coffee"]],
  ["bäckerei", ["bread"]],
  ["metzgerei", ["meat"]],
  ["bar ", ["glass-cocktail"]],
  ["kneipe", ["beer"]],
  ["supermarkt", ["shopping-cart"]],
  ["markt", ["shopping-cart", "basket"]],
  ["laden", ["building-store"]],
  ["geschäft", ["building-store"]],
  ["shop", ["building-store"]],
  ["boutique", ["shirt"]],
  ["einkaufszentrum", ["shopping-bag"]],
  ["friseur", ["scissors"]],
  ["salon", ["scissors"]],
  ["kosmetik", ["sparkles"]],
  ["optik", ["eyeglass"]],
  ["fitness", ["barbell"]],
  ["studio", ["barbell"]],
  ["gym", ["barbell"]],
  ["yoga", ["yoga"]],
  ["schwimm", ["swimming"]],
  ["hallenbad", ["swimming"]],
  ["freibad", ["swimming"]],
  ["sauna", ["temperature-sun", "flame"]],
  ["spa", ["massage"]],
  ["sporthalle", ["ball-basketball"]],
  ["turnhalle", ["ball-basketball"]],
  ["stadion", ["ball-football"]],
  ["sport", ["ball-football"]],
  ["tennis", ["ball-tennis"]],
  ["golf", ["golf"]],
  ["lager", ["building-warehouse"]],
  ["logistik", ["truck"]],
  ["halle", ["building-warehouse"]],
  ["fabrik", ["building-factory"]],
  ["werk ", ["building-factory-2"]],
  ["produktion", ["building-factory-2"]],
  ["büro", ["briefcase", "building"]],
  ["buero", ["briefcase", "building"]],
  ["office", ["briefcase"]],
  ["agentur", ["briefcase"]],
  ["coworking", ["armchair", "briefcase"]],
  ["firma", ["building"]],
  ["zentrale", ["building-skyscraper"]],
  ["tower", ["building-skyscraper"]],
  ["hochhaus", ["building-skyscraper"]],
  ["treppenhaus", ["stairs"]],
  ["wohnanlage", ["building-estate"]],
  ["wohnung", ["home"]],
  ["wohnhaus", ["home"]],
  ["haus", ["home"]],
  ["villa", ["home-2"]],
  ["park", ["trees"]],
  ["garten", ["plant"]],
  ["friedhof", ["grave"]],
  ["zoo", ["paw"]],
  ["kloster", ["building-church"]],
  ["schloss", ["building-castle"]],
  ["burg", ["building-castle"]],
  ["brauerei", ["beer"]],
  ["weingut", ["glass-full"]],
  ["hof", ["barn"]],
  ["stall", ["horse"]],
  ["reiter", ["horse"]],
  ["praxisgemeinschaft", ["stethoscope"]],
  ["dialyse", ["droplet"]],
  ["blumen", ["flower"]],
  ["musik", ["music"]],
  ["tanz", ["music"]],
  ["foto", ["camera"]],
  ["druckerei", ["printer"]],
  ["it ", ["device-desktop"]],
  ["rechenzentrum", ["server"]],
  ["server", ["server"]],
  ["software", ["code"]],
];

const FALLBACK = "building";

function norm(s: string): string {
  return ` ${s.toLowerCase().replace(/[^a-zäöüß0-9]+/g, " ").trim()} `;
}

/** Varianten wie „-off", „-x", „-plus" sind für Objekte unpassend. */
const BAD_SUFFIX = /-(off|x|plus|minus|check|cancel|cog|search|share|up|down|bolt|code|dollar|exclamation|heart|pause|pin|question|star|edit|lock|pencil|filled)$/;

function bestFor(term: string, meta: Meta[], nodes: Record<string, IconNode>): string | null {
  if (nodes[term]) return term;
  let best: { name: string; score: number } | null = null;
  for (const m of meta) {
    if (!nodes[m.name]) continue;
    let score = 0;
    if (m.name === `building-${term}`) score = 90;
    else if (m.name.split("-").includes(term)) score = 60;
    else if ((m.tags || []).some((t) => String(t).toLowerCase() === term)) score = 40;
    if (!score) continue;
    if (BAD_SUFFIX.test(m.name)) score -= 30;
    score -= m.name.length * 0.2; // kürzere, allgemeinere Namen bevorzugen
    if (!best || score > best.score) best = { name: m.name, score };
  }
  return best && best.score > 0 ? best.name : null;
}

const cache = new Map<string, string>();

/** Name des passenden Tabler-Icons für eine Objekt-Bezeichnung. */
export function objectIconName(label: string): string {
  const key = norm(label);
  const hit = cache.get(key);
  if (hit) return hit;
  const { meta, nodes } = load();
  let found: string | null = null;
  for (const [de, terms] of DICT) {
    if (!key.includes(de.endsWith(" ") ? ` ${de}` : de)) continue;
    for (const t of terms) {
      found = bestFor(t, meta, nodes);
      if (found) break;
    }
    if (found) break;
  }
  // Englische oder neutrale Wörter direkt suchen („Office Tower", „Gym").
  if (!found) {
    for (const w of key.trim().split(" ")) {
      if (w.length < 4) continue;
      // Nur eindeutige Treffer: exakter Icon-Name oder „building-<wort>".
      found = nodes[`building-${w}`] ? `building-${w}` : nodes[w] && !BAD_SUFFIX.test(w) ? w : null;
      if (found) break;
    }
  }
  const name = found || FALLBACK;
  cache.set(key, name);
  return name;
}

export function objectIcon(label: string): { name: string; nodes: IconNode } {
  const name = objectIconName(label);
  const { nodes } = load();
  return { name, nodes: nodes[name] || nodes[FALLBACK] };
}
