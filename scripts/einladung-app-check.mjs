// Prüft die Einrichtung in der App gegen einen Server mit Datei-Ablage (Stefan, 30.12.2026, M15, A3, E2): anmelden, einladen, beitreten,
// eigene Firma. Aufruf: BASE=http://localhost:3120 DATA=<Datenordner> node scripts/einladung-app-check.mjs
import { mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, writeFileSync} from "fs";
import { join } from "path";
const B = process.env.BASE || "http://localhost:3120", DATA = process.env.DATA || "", run = Date.now().toString(36);
let bad = 0;
const check = (ok, what, seen) => { console.log((ok ? "ok    " : "FEHLT ") + what + (ok ? "" : "  " + JSON.stringify(seen).slice(0, 300))); if (!ok) bad++; };
class C {
  c = "";
  async r(m, p, b) {
    for (let i = 0; ; i++) {
      try {
        const x = await fetch(B + p, { method: m, headers: { "Content-Type": "application/json", ...(this.c ? { Cookie: this.c } : {}) }, body: b ? JSON.stringify(b) : undefined });
        for (const k of x.headers.getSetCookie?.() || []) { const v = k.split(";")[0]; if (v.startsWith("tmax_session=")) this.c = v; }
        const t = await x.text(); let j = null; try { j = JSON.parse(t); } catch { j = t.slice(0, 200); }
        return { s: x.status, j };
      } catch (e) { if (i > 4) throw e; await new Promise((r) => setTimeout(r, 2000)); }
    }
  }
}
const mail = (n) => `${n}-01-${run}@test.local`;
async function login(e, name) {
  const c = new C(), q = await c.r("POST", "/api/auth/code/request", { email: e });
  const r = await c.r("POST", "/api/auth/code/verify", { email: e, code: q.j.devCode, name });
  if (r.s !== 200) throw new Error("Anmelden: " + JSON.stringify(r));
  return c;
}
/** Der Code steht nur in der Mail. Ohne Versand-Schlüssel wartet sie in der Ablage. */
function mailCode(to) {
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name)) : files.push(join(d, f.name)); };
  walk(DATA);
  const jobs = files.filter((f) => f.includes("mailqueue")).map((f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return {}; } })
    .filter((j) => j.to === to && !/Anmelde-Code/.test(j.subject || "")).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const text = String(jobs[0]?.html || "").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#8202;|&thinsp;/g, " ");
  return (text.match(/(?<![\d#])\d{3}\s?\d{3}(?!\d)/) || [""])[0].replace(/\s/g, "");
}
const other = (code) => (code === "123456" ? "654321" : "123456");

// 1 Anmelden, neues Konto
const boss = new C(), eb = mail("chef");
check((await boss.r("POST", "/api/auth/code/request", { email: "abc" })).j.reason === "email", "falsche Adresse: Grund email");
let q = await boss.r("POST", "/api/auth/code/request", { email: eb });
check(q.s === 200 && /^[0-9a-f-]{36}$/.test(q.j.ticket || ""), "Code angefordert, mit Kennung für die Nachfrage", q);
let r = await boss.r("POST", "/api/auth/code/status", { email: eb, ticket: q.j.ticket });
check(r.s === 200 && r.j.state === "unbekannt", "Nachfrage ohne Versand-Schlüssel: unbekannt, kein Fehler", r);
r = await boss.r("POST", "/api/auth/code/verify", { email: eb, code: other(q.j.devCode) });
check(r.s === 401 && r.j.reason === "wrong" && /Noch \d/.test(r.j.error), "falscher Code: Grund wrong, Zahl der Versuche", r);
r = await boss.r("POST", "/api/auth/code/verify", { email: eb, code: q.j.devCode });
check(r.s === 422 && r.j.reason === "name", "richtiger Code, neues Konto: fragt nach dem Namen", r);
r = await boss.r("POST", "/api/auth/code/verify", { email: eb, code: q.j.devCode, name: "Chef Eins" });
check(r.s === 200 && r.j.created, "derselbe Code mit Namen: Konto da", r);
r = await boss.r("GET", "/api/auth/me");
check(r.j.user?.avatarUrl && r.j.user.avatarGuess === r.j.user.avatarUrl, "erster Avatar ist als nicht selbst gewählt markiert", r);
r = await boss.r("GET", "/api/company");
check(r.j.company === null && Array.isArray(r.j.pendingInvites), "ohne Firma: keine Einladung", r);

// 2 Betrieb gründen, Land
check((await boss.r("POST", "/api/company", { action: "create", name: " " })).s === 400, "Betrieb ohne Namen geht nicht");
r = await boss.r("POST", "/api/company", { action: "create", name: "Glanz 01" });
check(r.s === 201 && r.j.company.inviteCode.length === 6, "Betrieb angelegt, Code mit sechs Zeichen", r);
const firm = r.j.company.inviteCode;
r = await boss.r("GET", "/api/region"); check(r.j.chosen === false, "Land noch nicht gewählt", r);
r = await boss.r("PATCH", "/api/region", { country: "AT", state: "5" }); check(r.s === 200, "Land gespeichert", r);
r = await boss.r("GET", "/api/region"); check(r.j.chosen && r.j.region.state === "5" && r.j.canEdit, "Land bleibt", r);

// 3 Einladung als Leitung, in der App nach dem Anmelden
const e2 = mail("leitung");
r = await boss.r("POST", "/api/company", { action: "invite", email: e2, role: "admin" });
const t2 = r.j.token, c2 = mailCode(e2);
check(r.s === 200 && /^\d{6}$/.test(c2), "Einladung geht raus, Code steht in der Mail", { s: r.s, c2 });
const lead = await login(e2, "Lea Leitung");
r = await lead.r("GET", "/api/company");
check(r.j.pendingInvites?.[0]?.companyName === "Glanz 01" && r.j.pendingInvites[0].role === "admin", "App sieht die Einladung gleich", r);
r = await lead.r("POST", "/api/company", { action: "join", code: other(c2) });
check(r.s === 404 && /Einladungs-Mail/.test(r.j.error), "falsche sechs Ziffern: sagt, wo der Code steht", r);
r = await lead.r("POST", "/api/company", { action: "join", code: c2.slice(0, 3) + " " + c2.slice(3) });
check(r.s === 200 && r.j.company?.name === "Glanz 01", "Code aus der Einladungs-Mail gilt in der App (M15)", r);
r = await lead.r("GET", "/api/company");
check(r.j.myMemberRole === "admin", "und zwar als Leitung", { role: r.j.myMemberRole });
r = await lead.r("GET", "/api/auth/me"); check(r.j.user?.role === "lead", "Sitzung kennt die neue Rolle", r);

// 4 Einladung an eine Kraft, Code gleich beim Anmelden getippt
const e3 = mail("kraft");
r = await boss.r("POST", "/api/company", { action: "invite", email: e3, role: "worker" });
const t3 = r.j.token, c3 = mailCode(e3);
r = await boss.r("POST", `/api/invite/${t3}/anstellung`, { art: "minijob", stundenlohn: 15, stundenJeWoche: 10, befristet: false });
check(r.s === 200, "Anstellung hängt an der Einladung", r);
const hand = new C();
await hand.r("POST", "/api/auth/code/request", { email: e3 });
r = await hand.r("POST", "/api/auth/code/verify", { email: e3, code: c3 });
check(r.s === 422 && r.j.reason === "name", "Einladungs-Code beim Anmelden: neues Konto, fragt nach dem Namen", r);
r = await hand.r("POST", "/api/auth/code/verify", { email: e3, code: c3, name: "Karl Kraft" });
check(r.s === 200, "Konto angelegt", r);
r = await hand.r("GET", "/api/company");
check(r.j.company?.name === "Glanz 01" && r.j.myMemberRole === "worker", "und gleich im Team", { n: r.j.company?.name, m: r.j.myMemberRole });
r = await hand.r("GET", "/api/employment"); check(r.j.anstellung?.stundenlohn === 15 || r.j.employment?.hourlyRate === 15, "Anstellung kommt mit", r);
r = await hand.r("GET", "/api/notifications?box=inbox&limit=20");
check((r.j.notifications || []).some((n) => n.ref?.type === "join" && n.ref.mine), "Willkommens-Bild kommt (ref join, mine)", (r.j.notifications || []).map((n) => n.title));

// 5 Bestehendes Konto: der Einladungs-Code meldet nicht an
const e4 = mail("alt");
const _alma = await login(e4, "Alma Alt");
r = await boss.r("POST", "/api/company", { action: "invite", email: e4, role: "worker" });
const c4 = mailCode(e4), alt = new C();
await alt.r("POST", "/api/auth/code/request", { email: e4 });
r = await alt.r("POST", "/api/auth/code/verify", { email: e4, code: c4 });
check(r.s === 401 && r.j.reason === "invite-code" && !alt.c, "bestehendes Konto: Einladungs-Code meldet nicht an und sagt warum", r);

// 6 Firmen-Code
const e5 = mail("code"), five = await login(e5, "Cora Code");
check((await five.r("POST", "/api/company", { action: "join", code: "ZZZZZZ" })).s === 404, "falscher Firmen-Code");
r = await five.r("POST", "/api/company", { action: "join", code: " " + firm.toLowerCase() + " " });
check(r.s === 200, "Firmen-Code klein und mit Leerzeichen", r);
// Einladung zurückziehen
const e6 = mail("weg");
r = await boss.r("POST", "/api/company", { action: "invite", email: e6, role: "worker" });
const c6 = mailCode(e6);
r = await boss.r("GET", "/api/admin/invitations?email=" + encodeURIComponent(e6)); check(r.j.invitation?.state === "offen", "Einladung im Einzelnen", r);
r = await boss.r("POST", "/api/company", { action: "invite.resend", token: r.j.invitation.token }); check(r.s === 200, "erneut senden", r);
check(mailCode(e6) !== c6, "neue Mail, neuer Code");
r = await boss.r("POST", "/api/company", { action: "invite.revoke", token: r.j.token }); check(r.s === 200, "zurückziehen", r);
r = await (await login(e6, "Wanda Weg")).r("GET", "/api/company"); check(!r.j.pendingInvites?.length, "zurückgezogen: App zeigt nichts mehr an", r);

// 7 Eigene Firma neben oder statt der Stelle
r = await five.r("POST", "/api/company", { action: "create", name: "Coras Glanz" }); check(r.s === 409 && r.j.reason === "mode", "erst fragen, ob die Stelle bleibt", r);
r = await five.r("POST", "/api/company", { action: "create", name: "Coras Glanz", mode: "leave", confirm: "ja" }); check(r.s === 400, "ganz wechseln braucht das Wort", r);
r = await five.r("POST", "/api/company", { action: "create", name: "Coras Glanz", mode: "leave", confirm: "حذف" }); check(r.s === 201, "das Wort gilt auch auf Arabisch", r);
r = await hand.r("POST", "/api/company", { action: "create", name: "Karls Glanz", mode: "keep" }); check(r.s === 201, "Stelle behalten und gründen", r);
r = await hand.r("GET", "/api/company"); check(r.j.company?.name === "Karls Glanz" && r.j.isOwner, "danach in der eigenen Firma", { n: r.j.company?.name });

// 8 Bremse beim Anfordern
const e8 = mail("viel"); for (let i = 0; i < 6; i++) r = await new C().r("POST", "/api/auth/code/request", { email: e8 });
check(r.s === 429 && r.j.reason === "rate", "sechster Code in einer Stunde: Grund rate", r);

// 9 Die Ablage hakt: niemand gilt deshalb als abgemeldet (A2)
const walk9 = (d) => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk9(join(d, f.name)) : [join(d, f.name)]));
const mine = walk9(DATA).find((f) => /[\\/]users[\\/]/.test(f) && f.includes(encodeURIComponent(eb)));
if (mine) {
  // Ein Ordner an der Stelle der Datei: vorhanden, aber nicht zu lesen, wie eine Ablage, die gerade nicht antwortet.
  renameSync(mine, mine + ".weg"); mkdirSync(mine);
  r = await boss.r("GET", "/api/auth/me"); check(r.s === 503, "Konto gerade nicht lesbar: 503 statt „Gast“", r);
  rmdirSync(mine); renameSync(mine + ".weg", mine);
  r = await boss.r("GET", "/api/auth/me"); check(r.s === 200 && r.j.user, "danach wieder angemeldet", r);
} else check(false, "Konto-Datei gefunden", mine);

console.log(bad ? `${bad} Fehler` : "Alles richtig");
process.exit(bad ? 1 : 0);
