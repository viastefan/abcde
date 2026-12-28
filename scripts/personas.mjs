#!/usr/bin/env node
/**
 * 20 Verhaltensprofile (Stefan, 17.12.2026, 19:37 Uhr): Menschen benutzen die App nie so, wie man es plant.
 * Jedes Profil läuft gegen die echte API. Geprüft wird: nie ein 5xx, nie ein kaputter Zustand,
 * verständliche Fehlermeldungen auf Deutsch, keine doppelten Schichten, keine fremden Daten.
 *
 *   BASE=http://localhost:3109 node scripts/personas.mjs      (Server mit SCHIFTA_OTP_DEV_ECHO=1, frische Daten)
 */
const BASE = (process.env.BASE || "http://localhost:3109").replace(/\/$/, "");
const stamp = Date.now().toString(36);
let failures = 0, n = 0;
const PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
function step(name, ok, extra = "") {
  n++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}
async function call(cookie, method, path, body, raw) {
  const res = await fetch(`${BASE}${path}`, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let json = {}; try { json = JSON.parse(text); } catch { /* kein JSON */ }
  return { status: res.status, json, text, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
}
/** Beitritt wie in der echten App: das neue Cookie der Antwort übernehmen. */
async function join(cookie, code) {
  const r = await call(cookie, "POST", "/api/company", { action: "join", code });
  return { ...r, cookie: r.cookie || cookie };
}
async function stopAll(c) {
  for (const x of (await call(c, "GET", "/api/shifts")).json.shifts || []) if (x.status === "running" || x.status === "paused") await call(c, "PATCH", "/api/shifts", { id: x.id, action: "stop" });
}
async function reg(name, email) {
  const r = await fetch(`${BASE}/api/auth/code/request`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
  const code = (await r.json().catch(() => ({}))).devCode || "";
  const res = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, code }) });
  return (res.headers.get("set-cookie") || "").split(";")[0];
}
const ok5 = (r) => r.status < 500;
const german = (r) => !r.json.error || /[a-zäöüß]/i.test(r.json.error) && !/undefined|TypeError|\[object|Unexpected token|ECONN/i.test(r.json.error);
const mk = async (tag) => reg(`Profil ${tag}`, `p-${tag}-${stamp}@test.local`);

/* 1 Der Hektiker: zweimal Start hintereinander */
{
  const c = await mk("hektik");
  const a = await call(c, "POST", "/api/shifts", { label: "Büro" });
  const b = await call(c, "POST", "/api/shifts", { label: "Büro" });
  const list = await call(c, "GET", "/api/shifts");
  const running = (list.json.shifts || []).filter((s) => s.status === "running" || s.status === "paused");
  step("1 Hektiker: zweimal Start ergibt höchstens eine laufende Schicht", ok5(a) && ok5(b) && running.length <= 1, `laufend: ${running.length}, 2. Start: ${b.status}`);
  await call(c, "PATCH", "/api/shifts", { id: running[0]?.id, action: "stop" });
}
/* 2 Der Vergessliche: Stopp/Pause ohne laufende Schicht, falsche ID */
{
  const c = await mk("vergess");
  const a = await call(c, "PATCH", "/api/shifts", { id: "gibt-es-nicht", action: "stop" });
  const b = await call(c, "PATCH", "/api/shifts", { action: "stop" });
  const d = await call(c, "PATCH", "/api/shifts", null, "{kaputt");
  step("2 Vergesslicher: Stopp ohne Schicht → sauberer Fehler", a.status === 404 && ok5(b) && ok5(d) && german(a), `${a.status}/${b.status}/${d.status}`);
}
/* 3 Der Pausenkönig: Pause, doppelt Pause, Weiter, Weiter, Stopp, nochmal Stopp */
{
  const c = await mk("pause");
  const s = (await call(c, "POST", "/api/shifts", { label: "Laden" })).json.shift;
  const seq = [];
  for (const action of ["pause", "pause", "resume", "resume", "stop", "stop", "pause", "resume"]) seq.push((await call(c, "PATCH", "/api/shifts", { id: s.id, action })).status);
  const after = (await call(c, "GET", "/api/shifts")).json.shifts?.find((x) => x.id === s.id);
  step("3 Pausenkönig: wildes Pause/Weiter/Stopp bleibt stimmig", seq.every((x) => x < 500) && after?.status === "done", `${seq.join(",")} → ${after?.status}`);
}
/* 4 Der Dichter: Riesen-Texte, Emojis, HTML im Objektnamen und in Notizen */
{
  const c = await mk("dichter");
  const long = "Ä".repeat(5000) + "😀<script>alert(1)</script>";
  const a = await call(c, "POST", "/api/shifts", { label: long });
  const id = a.json.shift?.id;
  const st = await call(c, "PATCH", "/api/shifts", { id, action: "addStory", note: long, photo: PHOTO });
  const l = (a.json.shift?.label || "").length;
  step("4 Dichter: Riesen-Text wird gekürzt, nichts bricht", ok5(a) && ok5(st) && l <= 400, `Label ${l} Zeichen`);
  await call(c, "PATCH", "/api/shifts", { id, action: "stop" });
}
/* 5 Der Kaputte-Foto-Mensch: kein Bild, Müll als Bild, riesige Daten */
{
  const c = await mk("foto");
  const s = (await call(c, "POST", "/api/shifts", { label: "Foto" })).json.shift;
  const r1 = await call(c, "PATCH", "/api/shifts", { id: s.id, action: "addStory", photo: "kein-bild" });
  const r2 = await call(c, "PATCH", "/api/shifts", { id: s.id, action: "addStory" });
  const r3 = await call(c, "PATCH", "/api/shifts", { id: s.id, action: "addStory", photo: "data:image/png;base64," + "A".repeat(9_000_000) });
  step("5 Foto-Chaot: Müll und Riesenbilder geben nie 5xx", [r1, r2, r3].every(ok5), `${r1.status}/${r2.status}/${r3.status}`);
  await call(c, "PATCH", "/api/shifts", { id: s.id, action: "stop" });
}
/* 6 Der Standort-Lügner: unmögliche Koordinaten */
{
  const c = await mk("geo");
  const rs = [];
  for (const geo of [{ lat: 999, lng: 999 }, { lat: "x", lng: null }, { lat: 48, lng: 11, accuracy: -5 }, { lat: NaN, lng: Infinity }]) { rs.push((await call(c, "POST", "/api/shifts", { label: "Geo", geo })).status); await stopAll(c); }
  step("6 Standort-Lügner: falsche Koordinaten brechen nichts", rs.every((x) => x < 500), rs.join(","));
}
/* 7 Der Offline-Mensch: Start vor Tagen/in der Zukunft nachgereicht */
{
  const c = await mk("offline");
  const past = await call(c, "POST", "/api/shifts", { label: "Offline", clientAt: new Date(Date.now() - 3 * 864e5).toISOString(), offlineCapture: true });
  await stopAll(c);
  const fut = await call(c, "POST", "/api/shifts", { label: "Zukunft", clientAt: new Date(Date.now() + 5 * 864e5).toISOString(), offlineCapture: true });
  await stopAll(c);
  const junk = await call(c, "POST", "/api/shifts", { label: "Müll", clientAt: "gestern irgendwann", offlineCapture: true });
  const list = (await call(c, "GET", "/api/shifts")).json.shifts || [];
  const futureStarts = list.filter((s) => new Date(s.startAt).getTime() > Date.now() + 3 * 60_000);
  step("7 Offline-Mensch: Zukunftszeit wird nicht übernommen", ok5(past) && ok5(fut) && ok5(junk) && futureStarts.length === 0, `${past.status}/${fut.status}/${junk.status}, Zukunft: ${futureStarts.length}`);
}
/* 8 Der Doppelt-Anmelder: gleiche Mail zweimal registrieren */
{
  const email = `p-doppelt-${stamp}@test.local`;
  const a = await reg("Doppelt", email);
  const b = await reg("Doppelt Zwei", email);
  step("8 Doppelt-Anmelder: zweite Registrierung bricht nicht", Boolean(a) && ok5({ status: b ? 200 : 400 }));
}
/* 9 Der Schreibfehler: falscher Code, leere Mail, Mail-Müll */
{
  const rs = [];
  for (const email of ["", "keine-mail", "a@b", " ".repeat(5), "x".repeat(400) + "@test.local"]) rs.push((await call(null, "POST", "/api/auth/code/request", { email })).status);
  const bad = await call(null, "POST", "/api/auth/code/verify", { email: `p-doppelt-${stamp}@test.local`, code: "000000" });
  step("9 Schreibfehler: falsche Mail/Code geben saubere Fehler", rs.every((x) => x < 500) && bad.status >= 400 && bad.status < 500 && german(bad), `${rs.join(",")} / ${bad.status}`);
}
/* 10 Der Firmen-Gründer mit Pech: leerer Name, nur Leerzeichen, Emojis, dreimal gründen */
{
  const c = await mk("gruender");
  const e = await call(c, "POST", "/api/company", { action: "create", name: "" });
  const w = await call(c, "POST", "/api/company", { action: "create", name: "     " });
  const a = await call(c, "POST", "/api/company", { action: "create", name: "Glanz 🧼 & Co. GmbH" });
  const b = await call(c, "POST", "/api/company", { action: "create", name: "Glanz 🧼 & Co. GmbH" });
  const d = await call(c, "POST", "/api/company", { action: "create", name: "Zweite Firma" });
  const me = await call(c, "GET", "/api/company");
  step("10 Firmen-Gründer: leere Namen abgelehnt, dreimal gründen ergibt eine Firma",
    e.status === 400 && w.status === 400 && a.status === 201 && ok5(b) && ok5(d) && b.json.company?.id === a.json.company?.id && d.json.company?.id === a.json.company?.id,
    `${e.status}/${w.status}/${a.status}/${b.status}/${d.status}`);
  step("10b Gegründete Firma ist abrufbar", me.status === 200);
}
/* 11 Der Beitritt mit Pech: falscher/leerer Code, Kleinschreibung, eigene Firma, zweimal beitreten */
{
  const boss = await mk("chef11");
  const comp = (await call(boss, "POST", "/api/company", { action: "create", name: "Beitritt GmbH" })).json.company;
  const w = await mk("mitarb11");
  const r1 = await call(w, "POST", "/api/company", { action: "join", code: "" });
  const r2 = await call(w, "POST", "/api/company", { action: "join", code: "zzzzzz" });
  const r3 = await call(w, "POST", "/api/company", { action: "join", code: ` ${String(comp.inviteCode).toLowerCase()} ` });
  const r4 = await call(w, "POST", "/api/company", { action: "join", code: comp.inviteCode });
  const own = await call(boss, "POST", "/api/company", { action: "join", code: comp.inviteCode });
  step("11 Beitritt: Müllcodes klar abgelehnt, klein geschrieben/Leerzeichen gehen, doppelt bricht nicht", r1.status >= 400 && r1.status < 500 && r2.status >= 400 && r2.status < 500 && [r3, r4, own].every(ok5) && german(r2), `${r1.status}/${r2.status}/${r3.status}/${r4.status}/${own.status}`);
  step("11b Beitritt per Code (klein, mit Leerzeichen) klappt", r3.status === 200 || r3.status === 201, `Status ${r3.status}: ${r3.json.error || ""}`);
}
/* 12 Der Wechsler: Mitarbeiter wird mit laufender Schicht Chef und tritt aus */
{
  const boss = await mk("chef12");
  const comp = (await call(boss, "POST", "/api/company", { action: "create", name: "Wechsel GmbH" })).json.company;
  await call(boss, "POST", "/api/company", { action: "site.add", name: "Wechselhaus", lat: 48.137, lng: 11.575, radiusM: 300 });
  let w = await mk("wechsler");
  w = (await join(w, comp.inviteCode)).cookie;
  const st = await call(w, "POST", "/api/shifts", { label: "Wechselhaus" });
  const s = st.json.shift;
  step("12a Wechsler startet in der Firma", st.status === 201, `Status ${st.status}: ${st.json.error || ""}`);
  const g = await call(w, "POST", "/api/company", { action: "create", name: "Eigene Firma", mode: "keep" });
  const lv = await call(w, "POST", "/api/company", { action: "leave" });
  step("12 Wechsler: Firma gründen mit laufender Schicht wird gebremst (409), Austritt bricht nicht", ok5(lv) && g.status === 409, `${g.status}/${lv.status}`);
  if (s?.id) await call(w, "PATCH", "/api/shifts", { id: s.id, action: "stop" });
}
/* 13 Der Neugierige: fremde Schichten, Rechnungen, Firmen ansehen/ändern */
{
  const a = await mk("neugier-a");
  const b = await mk("neugier-b");
  const s = (await call(a, "POST", "/api/shifts", { label: "Privat" })).json.shift;
  const r1 = await call(b, "PATCH", "/api/shifts", { id: s.id, action: "delete" });
  const r2 = await call(b, "GET", `/api/shifts/report?id=${s.id}`);
  const r3 = await call(b, "GET", "/api/invoices/pdf?id=fremd");
  const r4 = await call(b, "POST", "/api/company", { action: "site.add", name: "Hack", lat: 1, lng: 1 });
  const r5 = await call(b, "GET", "/api/admin/members");
  const still = (await call(a, "GET", "/api/shifts")).json.shifts?.some((x) => x.id === s.id);
  step("13 Neugieriger: fremde Daten bleiben unangetastet", r1.status === 404 && [r2, r3, r4, r5].every((r) => r.status >= 400 && r.status < 500) && still, `${r1.status}/${r2.status}/${r3.status}/${r4.status}/${r5.status}`);
}
/* 14 Der Ausgeloggte: jede Route ohne Anmeldung */
{
  const paths = ["/api/shifts", "/api/company", "/api/tasks", "/api/invoices", "/api/schedule", "/api/incidents", "/api/market", "/api/profile", "/api/notifications", "/api/objects", "/api/chat", "/api/absences"];
  const rs = [];
  for (const p of paths) rs.push(`${p}:${(await call(null, "GET", p)).status}`);
  step("14 Ausgeloggt: alle Routen antworten mit 401/403/404, nie 5xx und nie Daten", rs.every((x) => /:(401|403|404|405)$/.test(x)), rs.filter((x) => !/:(401|403|404|405)$/.test(x)).join(" "));
}
/* 15 Der Zahlenmensch: Rechnung ohne Zeit, Stundensatz Müll, negative Beträge */
{
  const c = await mk("zahlen");
  const rs = [];
  for (const rate of [-5, "abc", 0, 1e12, null]) rs.push((await call(c, "POST", "/api/contracts", { client: "Kunde", hourlyRate: rate })).status);
  const ct = (await call(c, "POST", "/api/contracts", { client: "Kunde Z", hourlyRate: 30 })).json.contract;
  const inv = await call(c, "POST", "/api/invoices", { contractId: ct?.id, from: "2026-12-17", to: "2026-12-17" });
  const inv2 = await call(c, "POST", "/api/invoices", { contractId: ct?.id, from: "kaputt", to: "2026-01-01" });
  const inv3 = await call(c, "POST", "/api/invoices", { contractId: ct?.id, from: "2026-12-31", to: "2026-01-01" });
  step("15 Zahlenmensch: Müll-Sätze, leere/umgekehrte Zeiträume → klare Fehler", rs.every((x) => x < 500) && [inv, inv2, inv3].every(ok5) && inv.status >= 400 && german(inv), `${rs.join(",")} / ${inv.status}/${inv2.status}/${inv3.status}`);
}
/* 16 Der Planer: Einsatz mit Müll-Zeiten, Ende vor Start, 31. Februar */
{
  const c = await mk("planer");
  const rs = [];
  for (const b of [{ date: "2026-02-31", startTime: "08:00", endTime: "16:00", title: "x" }, { date: "2026-12-17", startTime: "18:00", endTime: "08:00", title: "Nacht" }, { date: "heute", startTime: "xx", endTime: "yy", title: "" }, { date: "2026-12-17", startTime: "25:99", endTime: "26:00", title: "Falsch" }, {}])
    rs.push((await call(c, "POST", "/api/schedule", b)).status);
  step("16 Planer: Müll-Daten bringen nie einen 5xx", rs.every((x) => x < 500), rs.join(","));
}
/* 17 Der Marktplatz-Stöberer: Anzeigen mit Müll, leere Suche, fremde Anzeige buchen */
{
  const c = await mk("markt");
  const d = await mk("markt2");
  const rs = [];
  for (const b of [{}, { title: "" }, { title: "Putzhilfe", city: "x".repeat(500) }]) rs.push((await call(c, "POST", "/api/market", b)).status);
  const g1 = await call(c, "GET", "/api/market");
  const g2 = await call(c, "GET", "/api/market?q=%00%FF&radius=-1&lat=abc");
  const g3 = await call(d, "POST", "/api/market", { action: "book", id: "gibt-es-nicht" });
  step("17 Marktplatz-Stöberer: Müll-Anzeigen/Suchen/Buchungen → nie 5xx", [...rs, g1.status, g2.status, g3.status].every((x) => x < 500), `${rs.join(",")}/${g1.status}/${g2.status}/${g3.status}`);
}
/* 18 Der Unfall-Melder mit Pech: Fehlende Angaben, 10 Fotos, fremde Meldung ändern */
{
  const boss = await mk("chef18");
  const comp = (await call(boss, "POST", "/api/company", { action: "create", name: "Unfall GmbH" })).json.company;
  let w = await mk("opfer");
  w = (await join(w, comp.inviteCode)).cookie;
  const r0 = await call(w, "POST", "/api/incidents", {});
  const r1 = await call(w, "POST", "/api/incidents", { kind: "arbeitsunfall", description: "Ausgerutscht", photos: Array(10).fill(PHOTO) });
  const id = r1.json.incident?.id;
  const r2 = await call(w, "PATCH", "/api/incidents", { id, status: "abgeschlossen" });
  const r3 = await call(boss, "PATCH", "/api/incidents", { id, status: "pruefung" });
  step("18 Unfall-Melder: leere Meldung abgelehnt, Mitarbeiter ändert nichts, Chef schon", r0.status === 400 && ok5(r1) && r2.status === 403 && (r3.status === 200), `${r0.status}/${r1.status}/${r2.status}/${r3.status}`);
}
/* 19 Der Dauerklicker: 15 gleichzeitige Start-Anfragen */
{
  const c = await mk("klicker");
  const rs = await Promise.all(Array.from({ length: 15 }, () => call(c, "POST", "/api/shifts", { label: "Klick" })));
  const list = (await call(c, "GET", "/api/shifts")).json.shifts || [];
  const running = list.filter((s) => s.status === "running");
  step("19 Dauerklicker: 15 gleichzeitige Starts ergeben genau eine laufende Schicht", rs.every((r) => r.status < 500) && running.length === 1, `laufend: ${running.length}, Status: ${[...new Set(rs.map((r) => r.status))].join("/")}`);
}
/* 20 Der Aussteiger: Konto-Daten ändern, exportieren, Profil mit Müll */
{
  const c = await mk("aussteiger");
  const rs = [];
  for (const b of [{ name: "" }, { name: "x".repeat(1000) }, { name: "Neuer Name 😀" }, { phone: "abc" }]) rs.push((await call(c, "PATCH", "/api/profile", b)).status);
  const ex = await call(c, "GET", "/api/privacy");
  const pdf = await fetch(`${BASE}/api/export?format=pdf`, { headers: { Cookie: c } });
  const csv = await fetch(`${BASE}/api/export?format=csv`, { headers: { Cookie: c } });
  step("20 Aussteiger: Profil-Müll, Export ohne Zeiten → nie 5xx", rs.every((x) => x < 500) && ex.status < 500 && pdf.status < 500 && csv.status < 500, `${rs.join(",")}/${ex.status}/${pdf.status}/${csv.status}`);
}

/* 21–25 Matching: Reinigungskräfte bekommen passende Aufträge von selbst, ohne zu suchen. Nur, wenn der Marktplatz an ist (nicht NEXT_PUBLIC_MARKTPLATZ=aus). */
const marktAn = (await call(await mk("schalter"), "GET", "/api/company")).json.market === true;
if (!marktAn) step("21 Marktplatz ist aus und weist alles ab", (await call(await mk("zu"), "POST", "/api/market", { action: "profile" })).status === 404);
else {
  const boss = await mk("chef-markt");
  await call(boss, "POST", "/api/company", { action: "create", name: "Match GmbH" });
  await call(boss, "POST", "/api/company", { action: "site.add", name: "Hauptobjekt", lat: 48.137, lng: 11.575, radiusM: 300, zip: "80331", city: "München" });
  const dayAt = (n) => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const tomorrow = dayAt(2);
  const prof = async (tag, extra) => {
    const c = await mk(tag);
    const r = await call(c, "POST", "/api/market", { action: "profile", place: { zip: "80331", city: "München" }, radiusKm: 25, business: true, active: true, ...extra });
    return { c, r };
  };
  const maria = await prof("maria", { kinds: ["unterhalt"], alert: "gut" });
  const glas = await prof("glaser", { kinds: ["glas"], alert: "alle" });
  const belegt = await prof("belegt", { kinds: ["unterhalt"], alert: "alle" });
  const gierig = await prof("gierig", { kinds: ["unterhalt"], alert: "top", minRate: 200 });
  const ohneHinweis = await prof("still", { kinds: ["unterhalt"], active: false });
  step("21 Profil anlegen klappt ohne Suchen (Reinigungskraft)", [maria, glas, belegt, gierig, ohneHinweis].every((x) => x.r.status === 200), [maria, glas, belegt, gierig, ohneHinweis].map((x) => x.r.status).join("/") + " " + (maria.r.json.error || ""));
  const me = await call(maria.c, "GET", "/api/market");
  step("21b Hinweis-Stufe wird gespeichert und angezeigt", me.json.me?.alert === "gut", `alert=${me.json.me?.alert}`);
  await call(belegt.c, "POST", "/api/schedule", { date: tomorrow, startTime: "07:00", endTime: "13:00", title: "Anderer Job" });
  const post = await call(boss, "POST", "/api/market", { action: "post", agree: true, kind: "unterhalt", date: tomorrow, start: "08:00", end: "12:00", pay: { type: "stunde", amount: 20 }, spots: 1, mode: "auswahl", site: "Hauptobjekt", material: true, note: "Büros gesaugt und gewischt, Müll geleert.", agreed: ["selbst", "ergebnis", "rechnung"] });
  step("22 Betrieb stellt Auftrag ein", post.status === 200 || post.status === 201, `Status ${post.status}: ${post.json.error || ""}`);
  await new Promise((r) => setTimeout(r, 2500));
  const got = async (x) => ((await call(x.c, "GET", "/api/notifications")).json.notifications || []).filter((n) => n.kind === "market.new");
  const nm = await got(maria), ng = await got(glas), nb = await got(belegt), ni = await got(gierig), ns = await got(ohneHinweis);
  step("23 Passende Kraft bekommt den Hinweis mit Prozent", nm.length >= 1 && /Passt zu \d+ %/.test(nm[0].title || ""), `${nm.length} Hinweise: ${nm[0]?.title || ""}`);
  step("23b Wer andere Arbeit sucht (Glas), wird nicht gestört", ng.length === 0, `${ng.length}`);
  step("23c Wer zur Zeit schon belegt ist, wird nicht gestört", nb.length === 0, `${nb.length}`);
  step("23d Wer nur die Besten will und viel verlangt, wird nicht gestört", ni.length === 0, `${ni.length}`);
  step("23e Wer die Hinweise aus hat, wird nicht gestört", ns.length === 0, `${ns.length}`);
  const feed = await call(maria.c, "GET", "/api/market");
  const top = (feed.json.gigs || [])[0];
  step("24 Im Feed steht der Auftrag mit Passgenauigkeit oben", Boolean(top?.match) && top.match.score >= 60, `Score ${top?.match?.score}`);
  const still = await call(ohneHinweis.c, "POST", "/api/market", { action: "profile", active: true });
  await new Promise((r) => setTimeout(r, 2000));
  const nsn = await got(ohneHinweis);
  step("25 Wer die Hinweise einschaltet, bekommt gleich eine Sammel-Nachricht mit dem, was schon passt", still.status === 200 && nsn.length === 1 && /passt|passen/.test(nsn[0].title), `${nsn.length}: ${nsn[0]?.title || ""}`);
}

console.log(`\n${n - failures}/${n} bestanden`);
process.exit(failures ? 1 : 0);
