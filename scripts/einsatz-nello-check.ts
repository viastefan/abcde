// Einsatz planen mit Nello: ein Satz füllt Person, Tag, Zeit und Objekt; gefragt wird nur, was fehlt.
import { fillForm } from "../src/lib/nello-form";
let bad = 0;
const ok = (n: string, c: boolean, x = "") => { console.log(`${c ? "PASS" : "FAIL"}  ${n} ${x}`); if (!c) bad++; };
const ctx = { sites: ["Praxis Dr. Sommer", "Büro am Stadtpark", "Kita Sonnenhof"], lang: "de" as const, now: new Date("2026-12-30T13:00:00Z"), people: ["Petra Beispiel", "Kerstin Maier", "Lena Leben"] };
const a = fillForm("einsatz", "Kerstin morgen von 6 bis 10 in der Praxis", ctx);
ok("Ein Satz füllt alles", a.fields.who === "Kerstin Maier" && a.fields.date === "2026-12-31" && a.fields.startTime === "06:00" && a.fields.endTime === "10:00" && a.fields.siteName === "Praxis Dr. Sommer" && a.ask === null, JSON.stringify(a));
const b = fillForm("einsatz", "Lena am Montag in der Kita", ctx);
ok("Fehlt die Zeit, fragt Nello danach", b.fields.who === "Lena Leben" && b.fields.siteName === "Kita Sonnenhof" && b.ask?.field === "startTime" && (b.ask?.options || []).length === 4, JSON.stringify(b));
const c = fillForm("einsatz", "8", ctx, { have: b.fields, asked: "startTime" });
ok("Antwort „8“ wird 08:00, dann fragt Nello nach dem Ende", c.fields.startTime === "08:00" && c.ask?.field === "endTime", JSON.stringify(c.ask));
const d = fillForm("einsatz", "", ctx);
ok("Ohne Text fragt Nello zuerst, wer arbeitet, mit Namen zur Wahl", d.ask?.field === "who" && d.ask?.options?.[0]?.label === "Petra", JSON.stringify(d.ask));
const e = fillForm("einsatz", "Kerstin und Lena morgen früh", ctx);
ok("Zwei Namen: bleibt offen", e.fields.who === undefined && e.ask?.field === "who");
const f = fillForm("einsatz", "Petra gestern von 8 bis 12", ctx);
ok("Vergangener Tag wird nicht übernommen", f.fields.date === undefined, String(f.fields.date));
process.exit(bad ? 1 : 0);
