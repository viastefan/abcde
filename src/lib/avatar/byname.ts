import { COLORS, START, type Make } from "./lists";

/**
 * Ein erster Avatar aus dem Namen, damit niemand als Buchstaben startet (Stefan, 30.12.2026, 03:05: „statt Initialen, und ob Mann oder
 * Frau muss Nello am Namen erkennen"). Ohne Sprachmodell: eine feste Liste häufiger Vornamen, sonst die Endung, sonst neutral.
 * Hautton bleibt immer der Startwert, den rät niemand aus einem Namen. Derselbe Name ergibt immer dasselbe Bild.
 */
const FRAU = new Set("anna maria marie sophie sofia lena lea laura julia sarah lisa katharina kathrin katrin kerstin sabine petra monika andrea claudia nicole stefanie stephanie christina christine martina susanne birgit heike ute karin ingrid ursula renate brigitte angelika gabriele gabi silke anja tanja nadine melanie sandra daniela jessica jennifer vanessa michelle hannah hanna emma mia emilia johanna franziska eva elke doris ruth helga gisela irene elisabeth ramona yvonne simone carina karina verena miriam ines iris carmen sonja svenja antje britta jana jasmin yasmin leonie luisa louisa clara klara charlotte paula pauline nina nele ronja amelie alina selina celina pia zoe chiara marlene greta ida frieda agnieszka katarzyna malgorzata ewa joanna magdalena aleksandra karolina natalia dorota beata iwona olga elena jelena tatjana tatiana natalja natascha swetlana svetlana irina marina oksana ljudmila galina nadja ekaterina anastasia julija ayse fatma emine hatice zeynep elif merve esra büsra busra hülya hulya sevgi gül gul aylin dilara melek yasemin leyla fatima amina mariam maryam aisha layla nour samira".split(" "));
const MANN = new Set("stefan stephan michael thomas andreas peter klaus wolfgang jürgen juergen hans karl heinz dieter uwe frank bernd rainer martin christian markus marcus matthias mathias alexander daniel sebastian florian tobias jan jens sven lars nils tim tom max maximilian paul lukas lucas leon felix jonas luca noah elias ben finn fynn jakob jacob david simon philipp philip patrick marco marko mario ramon robert ralf rolf manfred günter guenter gerhard helmut horst werner walter kurt otto erik eric kevin dennis marcel pascal dominik benjamin johannes fabian julian moritz niklas nico niko oliver olaf holger torsten thorsten carsten karsten dirk ingo volker joachim norbert reinhard siegfried georg josef joseph anton franz ludwig konrad piotr krzysztof andrzej tomasz pawel marcin michal jakub kuba marek adam lukasz mateusz wojciech sergej sergei alexej aleksej dmitri dimitri wladimir vladimir igor oleg viktor nikolai ivan iwan andrej maxim nikita ilja mehmet mustafa ahmet ali hasan hüseyin huseyin ibrahim murat emre can burak yusuf ömer omer osman kemal mohamed mohammed muhammad ahmed omar hamza karim sascha mika joshua elia jona".split(" "));
const HAAR_F = ["bob", "bobPart", "fringe", "long", "wavy", "halfUp", "ponytail", "braid", "lowBun", "topKnot", "curls", "curlyBob"];
const HAAR_M = ["crop", "sidePart", "quiff", "undercut", "fade", "buzz", "curtains", "swoop"];
const HAAR_N = ["crop", "mop", "shag", "curtains", "bob", "curls"];
const HAAR_FARBE = ["241d22", "3c231b", "553422", "65402a", "9c7443", "d9ad5c"];
const KLEIDER = ["polo", "crew", "vee", "hoodie", "shirt", "cardigan"];
const MUND = ["smile", "beam", "grin", "content"];
const AUGEN = ["round", "happy", "tapered"];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function guessFromName(name: string): "f" | "m" | "" {
  const first = (name || "").trim().toLowerCase().split(/[\s-]+/)[0]?.replace(/[^a-zäöüßçğışéèáàóòúñćłńśźż]/g, "") || "";
  if (!first) return "";
  if (FRAU.has(first)) return "f";
  if (MANN.has(first)) return "m";
  return first.length > 2 && first.endsWith("a") ? "f" : "";
}

export function makeFromName(name: string): Make {
  const who = guessFromName(name), h = hash((name || "").trim().toLowerCase() || "?");
  const pick = <T,>(list: T[], shift: number) => list[(h >>> shift) % list.length];
  return {
    ...START,
    hair: pick(who === "f" ? HAAR_F : who === "m" ? HAAR_M : HAAR_N, 0),
    hairColor: pick(HAAR_FARBE, 4),
    eyes: who === "f" && (h >>> 20) % 2 ? "lashes" : pick(AUGEN, 8),
    mouth: pick(MUND, 11),
    clothes: pick(KLEIDER, 14),
    clothesColor: pick(COLORS.clothesColor.slice(0, 6), 17),
    background: pick(COLORS.background.slice(0, 8), 22),
  };
}

/** Adresse des Bildes: öffentlich, dauerhaft zwischenspeicherbar, ohne Ablage (`/api/avatar`). Nur Abweichungen vom Startwert, sortiert. */
export function avatarUrlOf(m: Make): string {
  const q = Object.entries(m).filter(([k, v]) => START[k] !== v).sort(([a], [b]) => a.localeCompare(b));
  return `/api/avatar?${new URLSearchParams(q)}&size=256`;
}
