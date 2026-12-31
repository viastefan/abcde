/** Uhrzeiten beim Nachreichen (lib/shift-offline), reine Rechnung: npx tsx scripts/ohne-netz-rechnung.ts */
import { cleanStampId, freeEnd, freeStart, lateText, stampTime } from "../src/lib/shift-offline";

const now = Date.parse("2026-12-31T14:00:00Z");
let bad = 0;
const ok = (name: string, good: boolean, extra = "") => { console.log(`${good ? "PASS" : "FAIL"}  ${name}${extra ? ` (${extra})` : ""}`); if (!good) bad += 1; };
const iso = (min: number) => new Date(now + min * 60_000).toISOString();
const span = (id: string, a: number, b?: number) => ({ id, startAt: iso(a), endAt: b === undefined ? undefined : iso(b) });

let t = stampTime(iso(-60), iso(0), now);
ok("eine Stunde alt: Uhrzeit bleibt, gilt als nachgereicht", t.ok && t.at === iso(-60) && t.late && t.driftMin === undefined);
t = stampTime(iso(-0.5), iso(0), now);
ok("halbe Minute: kurzer Aussetzer, nicht nachgereicht", t.ok && !t.late);
t = stampTime(iso(60), iso(120), now);
ok("Uhr zwei Stunden vor", t.ok && t.at === iso(-60) && t.driftMin === 120);
t = stampTime(iso(-240), iso(-180), now);
ok("Uhr drei Stunden nach", t.ok && t.at === iso(-60) && t.driftMin === -180);
t = stampTime(iso(-60), iso(-1), now);
ok("eine Minute Laufzeit im Netz verschiebt nichts", t.ok && t.at === iso(-60));
t = stampTime(iso(60), undefined, now);
ok("Zukunft ohne sentAt", !t.ok && t.reason === "future");
t = stampTime(iso(3), undefined, now);
ok("drei Minuten Zukunft wird jetzt", t.ok && t.at === iso(0));
t = stampTime(iso(-8 * 1440), iso(0), now);
ok("acht Tage sind zu alt", !t.ok && t.reason === "too-old");
t = stampTime("gestern", iso(0), now);
ok("keine Uhrzeit", !t.ok && t.reason === "bad-time");
ok("Start vor einer Schicht bleibt", freeStart(iso(-300), [span("a", -200, -100)]) === iso(-300));
ok("Start mitten drin rückt ans Ende", freeStart(iso(-150), [span("a", -200, -100)]) === iso(-100));
ok("auch über zwei Schichten hintereinander", freeStart(iso(-150), [span("b", -100, -50), span("a", -200, -100)]) === iso(-50));
ok("Ende reicht nicht in die nächste Schicht", freeEnd(iso(-50), span("x", -300), [span("a", -200, -100)]) === iso(-200));
ok("Ende davor bleibt", freeEnd(iso(-250), span("x", -300), [span("a", -200, -100)]) === iso(-250));
ok("Satz fürs Protokoll nennt die falsche Uhr", /ging 120 min vor/.test(lateText(iso(0), 120)) && /ging 5 min nach/.test(lateText(iso(0), -5)), lateText(iso(0), 120));
ok("Kennung vom Web und vom Handy", cleanStampId("kurz") === undefined && cleanStampId("lw3k2j-ab12cd") === "lw3k2j-ab12cd");
console.log(bad ? `\n${bad} Schritte rot` : "\nAlle Schritte grün");
process.exit(bad ? 1 : 0);
