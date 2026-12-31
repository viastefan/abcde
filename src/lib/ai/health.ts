/**
 * Krankheit, Unfall und Schwangerschaft gehen nie an ein Sprachmodell oder einen Konnektor, auch nicht die von anderen
 * (Prüfung 31.12.2026, Punkt 2.5: „Lena ist krank" ging mit Namen hinaus). Eine Stelle für alle Wege, in allen Sprachen
 * der App: Deutsch, Englisch, Polnisch, Russisch, Arabisch, Albanisch, dazu die häufigsten Nachbarsprachen.
 *
 *  healthTalk    spricht dieser Text von der Gesundheit eines Menschen?
 *  aboutPerson   dasselbe, aber nur, wenn im selben Satz jemand gemeint ist (Verträge, Wünsche: „im Krankheitsfall" ist kein Mensch)
 *  redactHealth  lässt nur die betroffenen Sätze weg (Tabellen, Texte zum Einlesen)
 *  withoutHealth dasselbe für alles, was ein Werkzeug zurückgibt
 *
 * Im Zweifel gilt ein Satz als Gesundheit: dann antworten die festen Regeln, nichts geht verloren. Orte zählen nicht:
 * „Krankenhaus", „Zahnarztpraxis", „Unfallklinik" sind Objekte. Eigene Objektnamen gibt man als `places` mit.
 * Prüfung: `npx tsx scripts/krankheit-check.ts` und `bash scripts/krankheit-modell-check.sh`.
 */

/** Klein, ohne Akzente und Vokalzeichen, damit „gorączka" und „goraczka", „sëmurë" und „semure" gleich sind. */
export const plainText = (s: string) =>
  s.toLowerCase().replace(/[ßẞ]/g, "ss").replace(/ł/g, "l").replace(/ı/g, "i").replace(/[’‘´`]/g, "'").replace(/ـ/g, "")
    .normalize("NFD").replace(/\p{M}/gu, "").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ");

const B = "(?<![\\p{L}\\p{N}])", E = "(?![\\p{L}\\p{N}])";
/** Ganze Wörter; `*` am Ende heißt: beliebig weiter. Die Muster stehen schon ohne Akzente da. */
const words = (list: string) => new RegExp(`${B}(?:${list.trim().split(/\s*\|\s*/).map((w) => w.replace(/\*/g, "\\p{L}*").replace(/ /g, "\\s+")).join("|")})${E}`, "u");

/** Orte, Berufe und Versicherungen, in denen ein Krankheits-Wort steckt, ohne dass jemand krank ist. */
const HARMLESS = /(?<!\p{L})(?:krankenh(?:a|ae)us\p{L}*|krankenkass\p{L}*|krankenversicher\p{L}*|krankenpfleg\p{L}*|krankenschwester\p{L}*|krankengymnast\p{L}*|krankenzimmer\p{L}*|kranken(?:station|haeuser|hauser)\p{L}*|unfall(?:versicher|verhut|verhuet|klinik|krankenh|chirurg|frei|kass)\p{L}*|corona-?(?:test)?(?:zentrum|station|verordnung)\p{L}*|(?:covid|corona|grippe)-?schutz\p{L}*|health (?:cent(?:er|re)|club|insurance|and safety)|accident insurance|для инвалидов|dla niepelnosprawnych|accidentally|na wypadek|w wypadku (?:gdy|gdyby|jesli|braku|awarii|pozaru|deszczu|zamkniecia))(?!\p{L})/gu;

const HOSPITAL = /krankenh|klinik|spital|hospital|clinic|szpital|больниц|госпитал|клиник|مستشفي|عياده/u;

/** Jede Zeile eine Sprache. Hier steht nur, was auch ohne Zusammenhang für sich spricht. */
const PLAIN: RegExp[] = [
  // Deutsch
  /krank/u,
  words(`arbeitsunfahig* | arbeitsunfaehig* | attest | atteste | au-bescheinigung* | au-schein* | arzttermin* | arztbesuch* | arztlich* attest* | fieber | fiebert | fiebrig | grippe* | grippal* | magen-darm* | magendarm* |
    erkalt* | erkaelt* | schnupfen | husten | hustet | migrane | migraene | ubelkeit | uebelkeit | durchfall | corona* | covid* | quarantane | quarantaene | infiziert | infekt | infektion* | ansteckend | angesteckt |
    bandscheib* | hexenschuss | burnout | burn-out | depression* | depressiv | psychisch* | krebsdiagnose | krebskrank* | herzinfarkt | schlaganfall | kreislauf* | ohnmachtig | ohnmaechtig | bewusstlos | allergie* | allergisch |
    asthma | diabet* | epilep* | schwanger* | mutterschutz | fehlgeburt | entbindung | reha | operiert | operation | schwerbehindert* | schwerbehinderung | geimpft | impfung | impfstatus | alkoholiker* | alkoholproblem* |
    gestuerzt | gesturzt | hingefallen | ausgerutscht | umgeknickt | verstaucht | verbruht | verbrueht | prellung* | gehirnerschutterung | gehirnerschuetterung | platzwunde | beinbruch | armbruch | nadelstich* |
    notaufnahme | krankenwagen | rettungswagen | notarzt | ruckenprobleme | rueckenprobleme | gesundheitlich* | gesundheitszustand | gesundgeschrieben | auskurier* | auskuriert | unwohl | liegt flach | liege flach | flachgelegt | hiv | hepatitis | noro* | kraetze`),
  /\p{L}*schmerz(?:en|t|haft\p{L}*)?(?!\p{L})/u, /(?<!\p{L})(?:hals|bauch|kopf|zahn|rucken|ruecken|ohren)weh(?!\p{L})/u, /(?<!\p{L})verletz(?!lich)\p{L}*/u, /\p{L}*unf(?:a|ae)ll(?:e|en|s)?(?!\p{L})/u, /(?<!\p{L})\p{L}*unfall(?:meld|anzeig|ber?icht)\p{L}*/u,
  // Englisch
  words(`sick | sickness | sicknote | sickleave | illness* | flu | fever | covid* | migraine* | headache* | stomach bug | stomach flu | vomiting | throwing up | threw up | injur* | accident | accidents | pregnan* | maternity | miscarriage |
    hospitali* | unwell | under the weather | doctor's appointment | doctors appointment | doctor's note | doctors note | gp appointment | dentist appointment | dental appointment | burnt out | burned out | depression | depressed | cancer | diabet* | asthma* |
    allergy | allergic | allergies | heart attack | had a stroke | fainted | unconscious | ambulance | quarantine | infected | infection | contagious | tested positive | concussion | back pain | chest pain | in pain | medical leave | medical certificate |
    medical reason* | medical condition | medical appointment | health issue* | health problem* | health reason* | health condition | disability leave | rehab | vaccinated | runny nose | sore throat`),
  // Polnisch
  words(`chory | chora | chore | chorzy | chorych | chorego | chorej | choremu | chorym | choruj* | chorowal* | chorowac | chorob* | zachor* | rozchor* | pochor* | przeziebi* | goraczk* | goraczkuj* | gryp* | katar | kaszel | kaszle | migren* |
    zwolnieni* lekarsk* | na zwolnieniu | na l4 | ma l4 | l4 od | l4 do | zwolnieni* l4 | wypadek | wypadku | wypadkiem | wypadki | wypadkow | skaleczy* | skaleczen* | zranil* | zranion* | jest ranny | jest ranna | kontuzj* | uraz | urazu | urazem | w ciazy | ciaza | ciaze | ciezarn* | macierzynsk* |
    operacja | operacje | operacji | operowan* | kwarantann* | zarazil* | zakazen* | infekcj* | wymiotuj* | wymiotowal* | biegunk* | zle sie czuj* | zle sie poczul* | zle samopoczucie | slabo mi | zaslab* | zemdlal* | karetk* | pogotowi* | depresj* |
    cukrzyc* | alergi* | astm* | zawal | udar | udaru | niezdoln* do pracy | zdrowotn* | wyzdrowi* | zdrowieje | bol glowy | bole glowy | bol plecow | bole plecow | bol brzucha | bol gardla | bol zeba | szczepieni* | u lekarza | do lekarza | u dentysty | do dentysty | lezy w lozku | poronil*`),
  // Russisch (nach dem Entfernen der Zeichen: й = и, ё = е)
  words(`болен | больна | больны | больнои | больная | больную | больного | болеет | болею | болеем | болеют | болел | болела | болели | болеть | заболе* | приболе* | разболе* | переболе* | болезн* | больничн* | болит | болят | боли в | головная боль |
    температурит | температурю | простуд* | простыл* | грипп* | орви | ковид* | коронавирус* | кашляет | кашель | насморк | мигрень | тошнит | рвет | понос | травм* | дтп | попал в аварию | попала в аварию | несчастн* случа* | перелом* | ушиб | ушиблась | ушибся |
    вывих* | порезался | порезалась | поранился | поранилась | упал с | упала с | беремен* | декрет* | к врачу | у врача | от врача | к стоматологу | у стоматолога | операция | операцию | операции | прооперир* | скорая помощь | скорую помощь | скорои помощи | вызва* скорую |
    инфаркт* | инсульт* | рак | раком | диабет* | аллерги* | астм* | депресси* | карантин* | заразил* | инфекци* | нетрудоспособн* | нездоров* | плохо себя чувству* | чувству* себя плохо | мне плохо | еи плохо | ему плохо | выздоров* | поправляется |
    по здоровью | состоянию здоровья | проблем* со здоровьем | инвалидност* | прививк* | в реанимации | выкидыш | хворает`),
  // Arabisch: Vorsilben (و، ف، ب، ل، ال) hängen am Wort
  /(?<!\p{L})(?:و|ف)?(?:ب|ل|ك)?(?:ال|ل)?(?:مريض|مرضي|مرض|امراض|مصاب|اصابه|اصابات|اصيب|حادث|حوادث|حمي|انفلونزا|زكام|رشح|سعال|صداع|وجع|يوجع|توجع|يولم|تولم|الام|حامل|كورونا|كوفيد|متوعك|توعك|اسعاف|سكري|حساسيه|ربو|سرطان|اكتئاب|جلطه|اسهال|غثيان|يتقيا|تتقيا|تقيات|تقيا|عدوي|معدي|معاق|اعاقه|مجروح|جرحت|جرح|كسور|نزيف|تطعيم|جراحه|جراحيه)(?:ه|ا|ان|ين|ون|ات|ت|ها|هم|ني|نا|ك|هن)?(?!\p{L})/u,
  words(`تعبان | تعبانه | اغمي علي* | ازمه قلبيه | حجر صحي | اجازه امومه | اسباب صحيه | لاسباب صحيه | ظروف صحيه | حالته الصحيه | حالتها الصحيه | تقرير طبي | شهاده طبيه | موعد طبي | موعد عند الطبيب | عند الطبيب | الي الطبيب | للطبيب | عند الدكتور | الي الدكتور | للدكتور | طبيب الاسنان | درجه حراره* | عنده حراره | عندها حراره | عندي حراره`),
  // Albanisch
  words(`semur* | smur* | semundj* | smundj* | raport mjekesor | raport mjeksor | raportin mjekesor | pushim mjekesor | leje mjekesore | leje shendetesore | leje lindjeje | arsye shendetesore | probleme shendetesore | me ethe | ka ethe | kam ethe | ethe |
    ka temperature | kam temperature | me temperature | grip | gripi | gripin | eshte ftohur | jam ftohur | u ftoh | aksident* | lendua* | lenduar* | lendim* | plagos* | shtatzen* | shtatezan* | te mjeku | tek mjeku | te doktori | tek doktori |
    te dentisti | tek dentisti | vizite mjekesore | dhimbje* | me dhemb | i dhemb | dhemb koka | operacion* | operua* | alergji* | diabet* | astme | astma | depresion | kancer* | infarkt | insult | vjell* | i paafte per pune | e paafte per pune | paaftesi* |
    nuk ndihet mire | nuk ndihem mire | ndihet keq | ndihem keq | ambulanc* | karantin* | infeksion* | u rrezua | ra dhe u vra`),
  // Nachbarsprachen, die in Reinigungsteams oft gesprochen werden (Türkisch, Rumänisch, Ukrainisch, Kroatisch/Serbisch, Tschechisch, Ungarisch, Spanisch, Italienisch, Französisch, Portugiesisch)
  words(`hastayim | hastalandi | hastalandim | hastalik* | hastalig* | hastanede | is kazasi | kaza gecirdi | hamile | raporlu | atesi var | bolnav* | imbolnav* | concediu medical | insarcinata | хвор* | захвор* | лікарнян* | поранен* | вагітн* |
    bolest* | bolovanj* | bolesn* | nesrec* | nemocn* | neschopenk* | tehotn* | beteg* | baleset* | terhes* | enferm* | embarazada | accidente laboral | baja medica | malat* | infortun* | incinta | febbre | malade* | arret maladie | doente* | gravida`),
];

/** Diese Wörter zählen erst im Zusammenhang mit einem Menschen. */
const PHRASE: RegExp[] = [
  /(?<!\p{L})(?:ist|war|bin|sitzt|geht|ging|muss|musste|soll|hat|habe|will|faehrt|fahrt)(?!\p{L})[^.!?\n]{0,40}(?<!\p{L})(?:beim|zum|einen|zur|bei der)\s+(?:\p{L}+\s)?(?:\p{L}*arzt|\p{L}*aerztin|\p{L}*arztin|doktor|physiotherapie|untersuchung|psycholog\p{L}*|therapeut\p{L}*)(?!\p{L})(?!\s+(?:putzen|reinigen|wischen|saugen|ein(?!\p{L})))/u,
  /(?<!\p{L})(?:arm|bein|fuss|hand|finger|rippe|rippen|nase|handgelenk|knochel|knoechel|schulter|zeh|zehe|kiefer|wirbel)(?!\p{L})[^.!?\n]{0,20}gebrochen/u,
  /(?<!\p{L})(?:mir|ihr|ihm|der|dem)\s+(?:ist|war|wurde|geht es|geht's|gehts)\s+(?:\p{L}+\s)?(?:schlecht|ubel|uebel|nicht gut|schwindelig|schwindlig)(?!\p{L})/u,
  /(?<!\p{L})(?:geht es|geht's|gehts|geht)(?!\p{L})[^.!?\n]{0,25}(?:nicht gut|schlecht|mies|dreckig)/u,
  /(?<!\p{L})(?:fuhl|fuehl)\p{L}*[^.!?\n]{0,25}(?:nicht gut|nicht wohl|nicht so gut|schlecht|elend|mies)/u,
  /(?<!\p{L})(?:wieder|nicht|noch nicht|ganz)\s+(?:ganz\s|vollig\s|richtig\s)?gesund(?!\p{L})/u,
  /(?<!\p{L})(?:hat|habe|hatte|an)\s+(?:einen\s|starken\s|\p{L}+\s)?krebs(?!\p{L})/u,
  /(?<!\p{L})sich\s+(?:\p{L}+\s){0,4}(?:geschnitten|verbrannt|gestochen|ubergeben|uebergeben|weh\s?getan|erbrochen)(?!\p{L})/u,
  /(?<!\p{L})(?:in|zur|auf|eine|macht)\s+(?:psycho)?(?:therapie|kur)(?!\p{L})/u,
  /(?<!\p{L})(?:is|are|am|was|were|been|be|being|feels?|feeling|felt|fell|falls|got|gets|getting|i'm|they're|we're|you're|seriously|still|calls?|called|calling|phoned|reported)\s+(?:\p{L}+\s)?ill(?!\p{L})/u,
  /'s\s+(?:\p{L}+\s)?ill(?!\p{L})/u,
  /(?<!\p{L})(?:has|have|had|got|caught|with)\s+(?:a|the)\s+(?:\p{L}+\s)?cold(?!\p{L})/u,
  /(?<!\p{L})(?:has|have|had|having|needs?|after|for|before|undergo\p{L}*)\s+(?:her\s|his\s|my\s|a\s|\p{L}+\s)?surgery(?!\p{L})/u,
  /(?<!\p{L})(?:hurt|hurts)\s+(?:his|her|my|their|him|himself|herself|myself|themselves)(?!\p{L})|(?<!\p{L})(?:is|was|got|gets|been|badly)\s+hurt(?!\p{L})|(?<!\p{L})my\s+\p{L}+\s+hurts?(?!\p{L})/u,
  /(?<!\p{L})(?:broke|broken|fractured|sprained|twisted|cut)\s+(?:his|her|my|their|an?|the)\s+(?:\p{L}+\s)?(?:arm|leg|foot|hand|finger|rib|wrist|ankle|nose|toe|shoulder)(?!\p{L})/u,
  /(?<!\p{L})(?:is|are|was|at|to|see|seeing|sees|visit\p{L}*|gone)\s+(?:at\s|to\s)?(?:the|a|her|his|my)\s+(?:doctor|doctor's|doctors|dentist|gp|physio)(?!\p{L})(?!\s+(?:office|surgery|practice))/u,
  /(?<!\p{L})(?:not\s+(?:feeling|doing)\s+(?:\p{L}+\s)?(?:well|good|great)|feel\p{L}*\s+(?:bad|awful|terrible|dizzy|nauseous)|(?:is|are|am|was)\s+disabled)(?!\p{L})/u,
  /(?<!\p{L})(?:slipped and fell|fell (?:down|off|over|from))(?!\p{L})/u,
  /(?<!\p{L})boli\s+(?:mnie|ja|go|glowa|brzuch|gardlo|zab|kregoslup)|(?<!\p{L})bol\p{L}*\s+(?:mnie|ja|go)\s+\p{L}+/u,
  /(?<!\p{L})z(?:la|e)ma(?:l|la|ne|na|ny)\s+(?:sobie\s)?(?:reke|noge|palec|zebro|nadgarstek|bark|reka|noga|nos)|(?<!\p{L})ma\s+raka(?!\p{L})|(?<!\p{L})ma\s+temperature/u,
  /(?<!\p{L})(?:у|с)\s+(?:\p{L}+\s){0,2}(?:высок\p{L}*\s)?температур\p{L}*|высок\p{L}*\s+температур\p{L}*|температур\p{L}*\s+(?:3[6-9]|4[01])/u,
  /(?<!\p{L})(?:сломал|сломала|повредил|повредила|порезал|порезала|вывихнул|вывихнула|подвернул|подвернула)\s+(?:себе\s)?(?:руку|ногу|палец|ребро|спину|запястье|плечо|нос)/u,
  /(?<!\p{L})(?:انكسر\p{L}*|كسر\p{L}*)\s+(?:ال)?(?:يد|رجل|ساق|ذراع|قدم|اصبع|ظهر)\p{L}*/u,
  /(?<!\p{L})(?:theu|theva|thyer|thye|vrau|preu)\s+(?:kemben|kembe|krahun|krah|doren|dore|gishtin|gisht|brinjen)(?!\p{L})/u,
];

/** Jemand liegt im Krankenhaus. Zählt nicht, wenn die Firma dort selbst putzt. */
const IN_HOSPITAL = new RegExp([
  "(?:liegt|liege|lag|eingeliefert|eingewiesen|muss|musste|kam|kommt|ist|war|bin)(?!\\p{L})[^.!?\\n]{0,30}(?:im|ins|in der|in die)\\s+(?:\\p{L}+\\s)?(?:krankenhaus|klinik|spital|klinikum|intensivstation)",
  "(?:im|ins|in die|in der)\\s+(?:krankenhaus|klinik|spital|klinikum)\\s+(?:liegt|eingeliefert|gebracht|gekommen|eingewiesen|muss|musste)",
  "(?:is|was|went|are|were|rushed|taken|admitted|been|be)\\s+(?:\\p{L}+\\s)?(?:in|to|into)\\s+(?:the\\s|a\\s)?hospital", "(?:jest|lezy|trafil\\p{L}*|byl\\p{L}*|bedzie|poszl\\p{L}*)\\s+(?:\\p{L}+\\s)?(?:w|do)\\s+szpital\\p{L}*",
  "(?:в|из)\\s+(?:больниц|госпитал|стационар)\\p{L}*", "(?:في|الي)\\s+المستشفي", "بالمستشفي", "(?:eshte|shtrua\\p{L}*|shkoi|perfundoi|ndodhet)\\s+(?:\\p{L}+\\s)?(?:ne|te)\\s+spital",
].map((x) => `(?<!\\p{L})(?:${x})(?!\\p{L})`).join("|"), "u");

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const placeCache = new WeakMap<string[], { strip: RegExp | null; hospital: boolean }>();
function placesOf(places: string[]) {
  let hit = placeCache.get(places);
  if (!hit) {
    const plain = [...new Set(places.map((p) => plainText(p).trim()).filter((p) => p.length > 2))].sort((a, b) => b.length - a.length);
    hit = { strip: plain.length ? new RegExp(`${B}(?:${plain.map(esc).join("|")})${E}`, "gu") : null, hospital: plain.some((p) => HOSPITAL.test(p)) };
    placeCache.set(places, hit);
  }
  return hit;
}
const NONE: string[] = [];

/** Spricht dieser Text von Krankheit, Unfall oder Schwangerschaft? `places` sind die Objektnamen der Firma, sie zählen nie. */
export function healthTalk(raw: string, places: string[] = NONE): boolean {
  if (!raw || raw.length < 2) return false;
  // „AU" groß geschrieben ist die Bescheinigung; klein ist es nur ein Ausruf.
  const own = placesOf(places);
  let t = plainText(raw);
  if (own.strip) t = t.replace(own.strip, " … ");
  if (/(?<![\p{L}\p{N}])AU(?![\p{L}\p{N}])/u.test(raw) && raw !== raw.toUpperCase()) return true;
  // Ohne Akzente wäre „Krätze" dasselbe Wort wie „kratze".
  if (/krätze/i.test(raw)) return true;
  if (!own.hospital && IN_HOSPITAL.test(t)) return true;
  if (/(?<!\p{L})(?:liegt|liege|eingeliefert|eingewiesen|rushed|admitted|trafil\p{L}*)(?!\p{L})[^.!?\n]{0,40}(?:krankenhaus|klinik|spital|hospital|szpital)/u.test(t)) return true;
  t = t.replace(HARMLESS, " ");
  return PLAIN.some((re) => re.test(t)) || PHRASE.some((re) => re.test(t));
}

const SOMEONE = /(?<!\p{L})(?:ich bin|bin ich|ich war|ich habe|ich hatte|ich hab|mir ist|mir geht|er ist|sie ist|er hat|sie hat|(?:mein|unser|sein|ihr)e?[nrsm]?\s+(?:mitarbeiter\p{L}*|kolleg\p{L}*|frau|mann|kind|sohn|tochter|mutter|vater|chef\p{L}*|kraft)|i am|i'm|i was|i have|he is|she is|he's|she's|he has|she has|my (?:colleague|employee|wife|husband|child|son|daughter)|jestem|on jest|ona jest|moja|moj|я|он|она|у меня|انا|هو|هي|jam|une jam|ai eshte|ajo eshte)(?!\p{L})/u;

/** Wie `healthTalk`, aber nur, wenn im selben Satz ein Mensch gemeint ist: mit Namen, als Marke (⟦N1⟧) oder als „ich, er, sie". */
export function aboutPerson(raw: string, people: string[] = NONE, places: string[] = NONE): boolean {
  const names = people.flatMap((p) => plainText(p).split(/\s+/)).filter((n) => n.length > 2);
  const named = names.length ? new RegExp(`(?<!\\p{L})(?:${[...new Set(names)].map(esc).join("|")})s?(?!\\p{L})`, "u") : null;
  return sentences(raw).some((s) => healthTalk(s, places) && (/⟦N\d+⟧/.test(s) || SOMEONE.test(plainText(s)) || Boolean(named?.test(plainText(s)))));
}

const sentences = (s: string) => s.split(/\n+|\s\|\s|;\s*|(?<=[.!?؟])\s+/).filter(Boolean);
/** Was statt eines gestrichenen Satzes dasteht: sagt bewusst nicht, warum. */
const GONE = "[steht nur in der App]";

/** Lässt die Sätze, Zeilen und Zellen weg, in denen es um Gesundheit geht; der Rest bleibt, wie er war. */
export function redactHealth(raw: string, places: string[] = NONE): string {
  if (!healthTalk(raw, places)) return raw;
  const out = raw.split(/(\n+|\s\|\s|;\s*|(?<=[.!?؟])\s+)/).map((part, i) => (i % 2 === 0 && healthTalk(part, places) ? GONE : part)).join("");
  // Steht es über die Satzgrenze hinweg da, bleibt nichts stehen.
  return healthTalk(out, places) ? GONE : out;
}

/** Ersetzt Krankheits-Wörter in allem, was ein Werkzeug zurückgibt: Wer krank ist, ist für ein Sprachmodell nur „abwesend". Das eigene Objekt „Krankenhaus" bleibt stehen. */
export function withoutHealth(v: unknown, places: string[] = NONE): unknown {
  if (typeof v === "string") {
    if (!healthTalk(v, places) && !/\((?:Sonstiges)\)/.test(v)) return v;
    const soft = v.replace(/ \((?:Krank|Sonstiges)\)/g, "").replace(/\bhat sich krank ?gemeldet\b/gi, "ist abwesend").replace(/\bkrank[- ]?gemeldet\b/gi, "abwesend gemeldet")
      .replace(/\bKrank(?:meldung|heit|schreibung)(?:en)?\b/g, "Abwesenheit").replace(/\bkrank(?:e[rnms]?)?\b/gi, "abwesend");
    return redactHealth(soft, places);
  }
  if (Array.isArray(v)) return v.map((x) => withoutHealth(x, places));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withoutHealth(x, places)]));
  return v;
}

/** Alle Texte einer Nachricht an das Modell, die von Menschen oder aus Daten kommen; Werkzeug-Antworten (JSON) Feld für Feld. */
function* leaves(content: unknown): Generator<string> {
  if (typeof content === "string") { yield content; return; }
  if (!Array.isArray(content)) return;
  const walk = function* (v: unknown): Generator<string> {
    if (typeof v === "string") yield v;
    else if (Array.isArray(v)) for (const x of v) yield* walk(x);
    else if (v && typeof v === "object") for (const x of Object.values(v)) yield* walk(x);
  };
  for (const b of content as { type?: string; text?: string; content?: unknown; title?: string }[]) {
    if (b?.type === "text" && b.text) yield b.text;
    if (b?.type === "document" && b.title) yield b.title;
    if (b?.type === "tool_result" && typeof b.content === "string") {
      let data: unknown = b.content;
      try { data = JSON.parse(b.content); } catch { /* dann als Text */ }
      yield* walk(data);
    }
  }
}

export type HealthGuard = {
  /** Objektnamen der Firma: „Krankenhaus Nord" ist ein Ort. */
  places?: string[];
  /** Allgemeine Texte (Vertrag, Wunsch): gesperrt wird nur, was einen Menschen meint. Dazu die Namen im Team. */
  general?: string[] | true;
};

/** Letzte Sperre in `callAnthropic`: Steht in einer Nachricht an das Modell doch noch Krankheit, geht sie nicht hinaus. */
export function carriesHealth(messages: unknown, guard: HealthGuard = {}): boolean {
  if (!Array.isArray(messages)) return false;
  for (const m of messages as { role?: string; content?: unknown }[]) {
    if (m?.role !== "user") continue;
    for (const text of leaves(m.content)) if (guard.general ? aboutPerson(text, guard.general === true ? [] : guard.general, guard.places) : healthTalk(text, guard.places)) return true;
  }
  return false;
}

/* ── Was Nello stattdessen sagt ──────────────────────────────────────── */

export type HealthLang = "de" | "en" | "pl" | "ru" | "ar" | "sq";
/** Der Server kennt vier Sprachen; Arabisch und Albanisch erkennt man am Satz selbst. */
export function healthLang(text: string, lang: "de" | "en" | "pl" | "ru"): HealthLang {
  if (/\p{Script=Arabic}/u.test(text)) return "ar";
  if (/ë|(?<!\p{L})(?:eshte|është|semur|jam|dhe|nuk|sot|neser)(?!\p{L})/iu.test(text)) return "sq";
  return lang;
}

type Say = { own: string; other: string; lead: string; client: string; none: string; list: (names: string) => string; cover: (who: string, when: string, site: string, free: string[]) => string; nobody: (who: string, when: string, site: string) => string };
export const HEALTH_SAY: Record<HealthLang, Say> = {
  de: {
    own: "Das bleibt bei dir und deiner Leitung, ich gebe es an kein Sprachmodell weiter. Melde es unter „Abwesenheiten“: Dort trägst du Krankheit oder einen Unfall ein, deine Leitung erfährt es sofort.",
    other: "Das geht an kein Sprachmodell. Sag es bitte direkt deiner Leitung.",
    lead: "Das bleibt in Stundello, ich gebe es an kein Sprachmodell weiter. Den Ausfall und die Vertretung regelst du auf „Heute“ oder im Plan. Frag mich gern ohne den Grund: „Wer kann morgen einspringen?“",
    client: "Das gebe ich an kein Sprachmodell weiter. Schreib es bitte direkt deiner Leitung.",
    none: "Heute ist niemand krankgemeldet.", list: (n) => `Heute krankgemeldet: ${n}.`,
    cover: (w, t, s, f) => `${w} ist für ${t}, ${s} eingeteilt. Frei: ${f.join(", ")}. Soll ${f[0]} übernehmen?`,
    nobody: (w, t, s) => `${w} ist für ${t}, ${s} eingeteilt. Im Team ist da gerade niemand frei.`,
  },
  en: {
    own: "This stays between you and your manager, I don’t pass it to any language model. Report it under “Absences”: that is where you enter sickness or an accident, and your manager knows right away.",
    other: "This does not go to any language model. Please tell your manager directly.",
    lead: "This stays in Stundello, I don’t pass it to any language model. You handle the absence and the cover on “Today” or in the plan. Feel free to ask me without the reason: “Who can cover tomorrow?”",
    client: "I don’t pass this to any language model. Please write to your contact directly.",
    none: "Nobody is reported sick today.", list: (n) => `Reported sick today: ${n}.`,
    cover: (w, t, s, f) => `${w} is down for ${t}, ${s}. Free: ${f.join(", ")}. Shall ${f[0]} take over?`,
    nobody: (w, t, s) => `${w} is down for ${t}, ${s}. Nobody on the team is free then.`,
  },
  pl: {
    own: "To zostaje między tobą a kierownictwem, nie przekazuję tego żadnemu modelowi językowemu. Zgłoś to w „Nieobecnościach”: tam wpisujesz chorobę lub wypadek, a kierownictwo dowie się od razu.",
    other: "To nie trafia do żadnego modelu językowego. Powiedz to proszę bezpośrednio kierownictwu.",
    lead: "To zostaje w Stundello, nie przekazuję tego żadnemu modelowi językowemu. Nieobecność i zastępstwo ustalisz w „Dziś” albo w grafiku. Zapytaj mnie bez podawania powodu: „Kto może jutro zastąpić?”",
    client: "Nie przekazuję tego żadnemu modelowi językowemu. Napisz proszę bezpośrednio do kierownictwa.",
    none: "Dziś nikt nie zgłosił choroby.", list: (n) => `Dziś zgłoszona choroba: ${n}.`,
    cover: (w, t, s, f) => `${w}: ${t}, ${s}. Wolne osoby: ${f.join(", ")}. Czy ${f[0]} ma przejąć zmianę?`,
    nobody: (w, t, s) => `${w}: ${t}, ${s}. Nikt w zespole nie jest wtedy wolny.`,
  },
  ru: {
    own: "Это остаётся между тобой и руководством, я не передаю это никакой языковой модели. Сообщи в разделе «Отсутствия»: там ты указываешь болезнь или несчастный случай, и руководство узнает сразу.",
    other: "Это не уходит ни в какую языковую модель. Скажи, пожалуйста, прямо руководству.",
    lead: "Это остаётся в Stundello, я не передаю это никакой языковой модели. Отсутствие и замену ты решаешь на странице «Сегодня» или в плане. Спроси меня без причины: «Кто может завтра подменить?»",
    client: "Я не передаю это никакой языковой модели. Напиши, пожалуйста, прямо руководству.",
    none: "Сегодня никто не сообщил о болезни.", list: (n) => `Сегодня сообщили о болезни: ${n}.`,
    cover: (w, t, s, f) => `${w}: ${t}, ${s}. Свободны: ${f.join(", ")}. Передать смену: ${f[0]}?`,
    nobody: (w, t, s) => `${w}: ${t}, ${s}. В это время в команде никто не свободен.`,
  },
  ar: {
    own: "هذا يبقى بينك وبين إدارتك، ولا أرسله إلى أي نموذج لغوي. أبلغ عنه في «الغياب»: هناك تسجل المرض أو الحادث، وتعرف إدارتك فورًا.",
    other: "هذا لا يذهب إلى أي نموذج لغوي. أخبر إدارتك مباشرة من فضلك.",
    lead: "هذا يبقى في Stundello، ولا أرسله إلى أي نموذج لغوي. الغياب والبديل ترتبهما في «اليوم» أو في الخطة. اسألني دون ذكر السبب: «من يستطيع أن يحل محله غدًا؟»",
    client: "لا أرسل هذا إلى أي نموذج لغوي. اكتبه مباشرة إلى الإدارة من فضلك.",
    none: "لا أحد أبلغ عن مرض اليوم.", list: (n) => `أبلغ عن مرض اليوم: ${n}.`,
    cover: (w, t, s, f) => `${w}: ${t}، ${s}. المتاحون: ${f.join("، ")}. هل يتولى ${f[0]} المناوبة؟`,
    nobody: (w, t, s) => `${w}: ${t}، ${s}. لا أحد متاح في الفريق في هذا الوقت.`,
  },
  sq: {
    own: "Kjo mbetet mes teje dhe drejtuesit tënd, nuk ia jap asnjë modeli gjuhësor. Njoftoje te „Mungesat”: aty shënon sëmundjen ose aksidentin dhe drejtuesi e merr vesh menjëherë.",
    other: "Kjo nuk shkon te asnjë model gjuhësor. Të lutem thuaja drejtpërdrejt drejtuesit.",
    lead: "Kjo mbetet në Stundello, nuk ia jap asnjë modeli gjuhësor. Mungesën dhe zëvendësimin i rregullon te „Sot” ose te plani. Më pyet pa arsyen: „Kush mund të zëvendësojë nesër?”",
    client: "Këtë nuk ia jap asnjë modeli gjuhësor. Të lutem shkruaja drejtpërdrejt drejtuesit.",
    none: "Sot askush nuk është njoftuar i sëmurë.", list: (n) => `Të njoftuar të sëmurë sot: ${n}.`,
    cover: (w, t, s, f) => `${w}: ${t}, ${s}. Të lirë: ${f.join(", ")}. Ta marrë turnin ${f[0]}?`,
    nobody: (w, t, s) => `${w}: ${t}, ${s}. Askush në ekip nuk është i lirë në atë kohë.`,
  },
};

/** Meldet jemand sich selbst? Dann führt der Weg zu „Abwesenheiten". Steht ein anderer Name aus dem Team dabei, geht es um diese Person. */
const OWN = /(?<!\p{L})(?:ich|mir|mich|bin|i|i'm|ive|i've|me|my|mam|jestem|mnie|mi|moj\p{L}*|choruje|zachorowal[ae]m|zlamal[ae]m|я|мне|меня|мои|моя|мою|انا|عندي|لدي|اصبت|جرحت|jam|kam|une|me dhemb|ndihem)(?!\p{L})/u;
const SOMEONE_ELSE = /(?<!\p{L})(?:(?:mein|my|moj|moja|мои|моя)\p{L}*\s+(?:mitarbeiter|kolleg|angestellt|employee|colleague|worker|staff|pracowni|koleg|kolezank|сотрудни|коллег)\p{L}*|(?:sie|er|she|he|ona|on|она|он|هو|هي|ajo|ai) (?:ist|hat|is|has|jest|ma|eshte|ka))(?!\p{L})/u;
export function isOwn(text: string, others: string[] = NONE): boolean {
  const t = plainText(text);
  const names = others.map((n) => plainText(n).split(/\s+/)[0]).filter((n) => n && n.length > 2);
  return OWN.test(t) && !SOMEONE_ELSE.test(t) && !names.some((n) => new RegExp(`${B}${esc(n)}s?${E}`, "u").test(t));
}
/** „Wer ist heute krank?" beantwortet der Server der Leitung selbst. */
export const asksWhoIsSick = (text: string) => {
  const t = plainText(text);
  return /^(?:wer|ist (?:heute )?(?:jemand|wer)|who|is (?:anyone|anybody|someone)|kto|czy kto\p{L}*|кто|من|kush)(?!\p{L})/u.test(t.trim()) && healthTalk(text) && t.length < 80;
};
