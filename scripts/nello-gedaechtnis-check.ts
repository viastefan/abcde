// Prüft Nellos Gedächtnis (D2, 31.12.2026): was als „Merk dir" gilt und was nie hineinkommt.
//   npx tsx scripts/nello-gedaechtnis-check.ts
import { forbidden, memoryWish, refusedMemo } from "../src/lib/nello-memory";

let bad = 0;
const check = (ok: boolean, what: string) => { console.log((ok ? "ok    " : "FEHLT ") + what); if (!ok) bad++; };
const kind = (t: string) => { const w = memoryWish(t); return w ? w.kind + ("sure" in w && w.sure ? "!" : "") + ("text" in w ? `: ${w.text}` : "") : "-"; };
const is = (t: string, want: string) => { const got = kind(t); check(got === want, `${t} → ${got}${got === want ? "" : ` (erwartet ${want})`}`); };

is("Merk dir, dass die Müllabfuhr dienstags kommt", "add: die Müllabfuhr dienstags kommt");
is("Merk dir: Praxis Sommer hat hinten einen zweiten Eingang", "add: Praxis Sommer hat hinten einen zweiten Eingang");
is("Nello, merke dir bitte ich arbeite lieber früh", "add: ich arbeite lieber früh");
is("Kannst du dir merken", "-");
is("Bitte merk dir das: Frau Weber mag keinen Duft", "add: Frau Weber mag keinen Duft");
is("Remember that the key box is on the left", "add: the key box is on the left");
is("Zapamiętaj, że wolę poranki", "add: wolę poranki");
is("Запомни, что я люблю утренние смены", "add: я люблю утренние смены");
is("Was hast du dir gemerkt?", "list");
is("Was hast du dir über mich gemerkt?", "list");
is("Was weißt du über mich?", "list");
is("Zeig mir dein Gedächtnis", "list");
is("What do you remember?", "list");
is("Vergiss alles", "clear");
is("Vergiss alles, was du dir gemerkt hast", "clear!");
is("Lösch dein Gedächtnis", "clear!");
is("Forget everything you remember", "clear!");
is("Zapomnij wszystko, co pamiętasz", "clear!");
is("Забудь всё, что ты запомнил", "clear!");
is("Vergiss das mit der Müllabfuhr", "forget: das mit der Müllabfuhr");
is("Vergiss nicht, den Müll rauszubringen", "-");
is("Lösche die Aufgabe Fenster putzen", "-");
is("Lösch alles", "clear");
is("Wann ist meine nächste Schicht?", "-");
is("Schreib dem Team: merkt euch den neuen Code", "-");
is("Leg eine Aufgabe für Lena an", "-");

const no = (t: string, want: string | null) => { const got = forbidden(t); check(got === want, `${t} → ${got}${got === want ? "" : ` (erwartet ${want})`}`); };
for (const t of ["Lena ist krank", "Lena ist oft krank", "Volker hat eine Allergie gegen Chlor", "Anna ist schwanger", "Lena hatte einen Unfall", "Mehmet geht zur Reha", "Lena is sick on Monday", "Anna jest chora", "Лена заболела", "Lena hat Rückenschmerzen", "Volker muss zum Arzt", "Anna hat einen Arzttermin"]) no(t, "health");
for (const t of ["Lena verdient 14 Euro", "Volker will mehr Lohn", "Anna bekommt 15 € pro Stunde", "Stundenlohn von Lena ist 15", "Lena earns 15", "Pensja Anny to 4000", "Зарплата Лены 3000", "Lena bekommt 2.100 € brutto"]) no(t, "wage");
for (const t of ["Der Alarmcode ist 4711", "Türcode Praxis 12", "Mein Passwort ist Hase", "Die PIN lautet 1234", "Code 4711 am Tor", "DE12 3456 7890 1234 5678 90"]) no(t, "secret");
for (const t of ["Das Krankenhaus kommt immer zuerst", "Im Rehazentrum ist samstags zu", "Behinderten-WC zuerst putzen", "Die Behindertentoilette ist im Keller", "OP-Saal zuletzt wischen", "Es lohnt sich, oben anzufangen", "Praxis Dr. Sommer hat zwei Eingänge", "Arztpraxis Müller hat mittwochs zu", "Physiotherapie am Markt öffnet um 7", "Chlorgehalt im Pool prüfen", "Das Fenster kostet 40 Euro", "Frau Weber mag keinen Duft", "Ich mag kurze Antworten", "Kundin wohnt im 3. Stock", "Pinsel liegen im Keller", "Illertissen ist zu weit"]) no(t, null);
check(refusedMemo("Merk dir, Lena ist krank") && !refusedMemo("Merk dir, Lena mag Tee") && !refusedMemo("Wer arbeitet heute?"), "Abgelehnter Satz bleibt auch aus dem Verlauf");

console.log(bad ? `${bad} Fehler` : "Alles richtig");
process.exit(bad ? 1 : 0);
