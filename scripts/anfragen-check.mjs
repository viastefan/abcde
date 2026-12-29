/**
 * Prüft den ganzen Weg einer Anfrage: Website und App, Bestätigung, Kopie ans Postfach, Push, Antwort des Teams, Bremsen.
 * Eigener Server mit leerer Ablage und ohne RESEND_API_KEY (Mails bleiben dann in der Warteschlange und werden dort gelesen):
 *   VAPID-Schlüssel erzeugen: npx web-push generate-vapid-keys
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 SCHIFTA_OTP_DEV_ECHO=1 SCHIFTA_DATA_BACKEND=file SCHIFTA_DATA_DIR=/tmp/anfragen AUTH_SECRET=… \
 *   VAPID_PRIVATE_KEY=… NEXT_PUBLIC_VAPID_PUBLIC_KEY=… npx next start -p 3111
 *   BASE=http://localhost:3111 E2E_DATA_DIR=/tmp/anfragen node scripts/anfragen-check.mjs
 */
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "crypto";
import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, readdirSync, statSync } from "fs";
import { createServer } from "https";
import { join } from "path";

const BASE = process.env.BASE || "http://localhost:3111", DIR = process.env.E2E_DATA_DIR;
const TEAM = "info@stundello.com";
let bad = 0;
const ok = (was, gut, mehr = "") => { console.log(`${gut ? "✓" : "✗"} ${was}${gut ? "" : ` ${mehr}`}`); if (!gut) bad += 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const bis = async (f) => { for (let i = 0; i < 40; i++) { if (await f()) return true; await wait(100); } return false; };
const ruf = async (path, body, cookie = "", ip = "10.0.0.1") => {
  const r = await fetch(BASE + path, { method: body ? "POST" : "GET", headers: { "content-type": "application/json", cookie, "x-forwarded-for": ip }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, d: await r.json().catch(() => ({})), cookie: (r.headers.getSetCookie() || []).map((c) => c.split(";")[0]).join("; ") };
};
const anmelden = async (email) => {
  const c = await ruf("/api/auth/code/request", { email });
  return (await ruf("/api/auth/code/verify", { email, code: c.d.devCode, name: "Prüfung" })).cookie;
};
const alle = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? alle(join(d, n)) : [join(d, n)]));
const mails = () => alle(DIR).filter((p) => p.includes("mailqueue")).map((p) => { try { const j = JSON.parse(readFileSync(p, "utf8")); return j.to ? j : j.data || j.value || {}; } catch { return {}; } });

// Nachgebauter Push-Dienst: nimmt an, entschlüsselt wie ein iPhone (RFC 8291).
const ecdh = createECDH("prime256v1"), pub = ecdh.generateKeys(), auth = randomBytes(16), push = [];
const tmp = mkdtempSync("/tmp/push-");
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", `${tmp}/k`, "-out", `${tmp}/c`, "-days", "1", "-subj", "/CN=localhost"], { stdio: "ignore" });
const dienst = createServer({ key: readFileSync(`${tmp}/k`), cert: readFileSync(`${tmp}/c`) }, (req, res) => {
  const t = []; req.on("data", (x) => t.push(x)); req.on("end", () => {
    const b = Buffer.concat(t), salt = b.subarray(0, 16), len = b[20], as = b.subarray(21, 21 + len), data = b.subarray(21 + len);
    const ikm = hkdfSync("sha256", ecdh.computeSecret(as), auth, Buffer.concat([Buffer.from("WebPush: info\0"), pub, as]), 32);
    const key = hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16), iv = hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12);
    const d = createDecipheriv("aes-128-gcm", Buffer.from(key), Buffer.from(iv)); d.setAuthTag(data.subarray(-16));
    const klar = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
    push.push({ ...JSON.parse(klar.subarray(0, klar.lastIndexOf(2)).toString()), ttl: req.headers.ttl });
    res.writeHead(201).end();
  });
});
await new Promise((r) => dienst.listen(0, r));

const team = await anmelden(TEAM), kunde = await anmelden("kundin@example.org");
const sub = { endpoint: `https://localhost:${dienst.address().port}/x`, keys: { p256dh: pub.toString("base64url"), auth: auth.toString("base64url") } };
ok("Gerät angemeldet", (await ruf("/api/push", { action: "subscribe", subscription: sub }, team)).d.devices === 1);
ok("Fremde sehen nichts", (await ruf("/api/anfragen")).status === 401 && (await ruf("/api/anfragen", null, kunde)).status === 403 && (await ruf("/api/anfragen", { id: "x" }, kunde)).status === 403 && (await ruf("/api/leads", null, kunde)).status === 403);

const frage = { topic: "frage", name: "Erika <b>Muster</b>", contact: "erika@example.org", lang: "pl", booking: { note: "Geheimer Wortlaut" } };
ok("Anfrage angenommen", (await ruf("/api/leads", frage)).status === 200);
ok("Push kommt an", await bis(() => push.length === 1), JSON.stringify(push));
ok("Push ohne Name, Kontakt, Wortlaut", push[0] && !/Erika|example|Geheim/.test(JSON.stringify(push[0])) && /^\/anfragen\?id=[0-9a-f-]{36}$/.test(push[0].url), JSON.stringify(push[0]));
ok("Bestätigung in der Sprache, ohne fremden Text", await bis(() => mails().some((m) => m.to === "erika@example.org" && /Mamy/.test(m.subject) && /Pozdrawiamy/.test(m.html) && !/Erika|Geheimer/.test(m.html))));
ok("Kopie ans Postfach, Antwort geht an die Person", await bis(() => mails().some((m) => m.to === TEAM && m.replyTo === "erika@example.org" && /Geheimer Wortlaut/.test(m.html) && !/<b>Muster/.test(m.html))));
ok("Telefon statt Mail geht auch", (await ruf("/api/leads", { topic: "erstgespraech", name: "Tel", contact: "0170 1234567" })).status === 200);
ok("Ohne Kontakt abgelehnt", (await ruf("/api/leads", { topic: "frage", name: "x", contact: "quatsch" })).status === 400);

ok("Meldung aus der App", (await ruf("/api/problems", { text: "Der Plan lädt nicht." }, kunde)).d.ok === true);
ok("Push zum Support, eigene Kennung", await bis(() => push.length === 3) && new Set(push.map((p) => p.tag)).size === 3 && push.some((p) => p.title === "Jemand braucht Hilfe"), JSON.stringify(push));
ok("Bestätigung zum Support", await bis(() => mails().some((m) => m.to === "kundin@example.org" && m.subject === "Deine Nachricht ist da")));

const liste = (await ruf("/api/anfragen", null, team)).d.anfragen;
ok("Liste hat alle drei", liste?.length === 3 && liste.every((a) => a.vorschlag.startsWith("Hallo ") && a.stand === "neu"), JSON.stringify(liste));
const lead = liste.find((a) => a.kontakt === "erika@example.org"), hilfe = liste.find((a) => a.art === "support");
ok("Vor dem Senden keine Antwort raus", !mails().some((m) => m.from === TEAM));
ok("Antwort an Anfrage", (await ruf("/api/anfragen", { id: lead.id, text: "Hallo Erika,\n\nja, das geht <i>so</i>." }, team)).d.ok === true);
ok("Antwort kommt von info@, Umbrüche bleiben, nichts Fremdes als HTML", mails().some((m) => m.to === "erika@example.org" && m.from === TEAM && /Erika,<br><br>ja/.test(m.html) && !/<i>so/.test(m.html)));
ok("Persönliche Antwort zeigt Stefan mit Foto, in der Sprache der Anfrage", mails().some((m) => m.to === "erika@example.org" && m.from === TEAM && /mail-stefan\.png/.test(m.html) && /Stefan/.test(m.fromName || "") && m.html.includes("Pisze do Ciebie Stefan")));
ok("Automatische Bestätigung bleibt Stundello", mails().filter((m) => !m.from).every((m) => !/mail-stefan/.test(m.html) && !m.fromName));
ok("Antwort an Support", (await ruf("/api/anfragen", { id: hilfe.id, text: "Hallo, das ist jetzt behoben." }, team)).d.ok === true);
const post = (await ruf("/api/notifications", null, kunde)).d.notifications || [];
ok("Antwort steht auch in der App", post.some((n) => /behoben/.test(n.body)), JSON.stringify(post).slice(0, 300));
await ruf("/api/anfragen", { id: hilfe.id, fertig: true }, team);
const nach = (await ruf("/api/anfragen", null, team)).d.anfragen;
{
  const vorher = mails().length, kundin = await anmelden("kundin@example.org");
  const n = (await ruf("/api/notifications", null, kundin)).d.notifications.find((x) => x.kind === "team.reply");
  await ruf("/api/problems", { text: "Ok", antwort: true }, kundin);
  ok("Antwort aus der App landet beim Team, nicht im Team-Chat", n && !n.replyTo && await bis(() => mails().length >= vorher + 2) && (await ruf("/api/anfragen", null, team)).d.anfragen.some((a) => a.text === "Ok"));
}
ok("Beantwortet und erledigt sind zwei Stände", nach.find((a) => a.id === lead.id).stand === "beantwortet" && nach.find((a) => a.id === hilfe.id).stand === "erledigt", JSON.stringify(nach.map((a) => [a.thema, a.stand])));
await ruf("/api/anfragen", { id: lead.id, text: "Hallo Erika,\n\nnoch ein Nachtrag." }, team);
ok("Verlauf behält jede Antwort", (await ruf("/api/anfragen", null, team)).d.anfragen.find((a) => a.id === lead.id).antworten.map((x) => /Nachtrag/.test(x.text)).join() === "false,true");
await ruf("/api/anfragen", { id: lead.id, fertig: true }, team);
ok("Abhaken", (await ruf("/api/anfragen", null, team)).d.anfragen.find((a) => a.id === lead.id).stand === "erledigt");
await ruf("/api/anfragen", { id: lead.id, fertig: false }, team);
ok("Wieder öffnen", (await ruf("/api/anfragen", null, team)).d.anfragen.find((a) => a.id === lead.id).stand === "beantwortet");

const demo = (await ruf("/api/auth/demo", { as: "lead" })).cookie, vorher = push.length;
await ruf("/api/problems", { text: "Demo meldet etwas." }, demo); await wait(600);
ok("Demo löst keinen Push aus", push.length === vorher);
await ruf("/api/leads", { ...frage, contact: "aus-demo@example.org" }, demo, "10.0.0.2");
ok("Anfrage nach dem Ausprobieren wird bestätigt", await bis(() => mails().some((m) => m.to === "aus-demo@example.org")));

for (let i = 0; i < 5; i++) await ruf("/api/leads", { ...frage, contact: "opfer@example.org" }, "", `10.1.0.${i}`);
await wait(800);
ok("Höchstens zwei Bestätigungen je Adresse", mails().filter((m) => m.to === "opfer@example.org").length === 2, String(mails().filter((m) => m.to === "opfer@example.org").length));
for (let i = 0; i < 60; i++) await ruf("/api/leads", { ...frage, contact: `flut${i}@example.org` }, "", `10.2.0.${i}`);
await wait(1500);
const auto = mails().filter((m) => /example\.org$/.test(m.replyTo || "") || /Mamy|Deine Nachricht ist da/.test(m.subject || "")).length;
ok("Flut: höchstens 40 automatische Mails am Tag, 30 Push je Stunde", auto <= 41 && push.length <= 30, `${auto} Mails, ${push.length} Push`);
ok("Flut: gespeichert ist trotzdem alles", (await ruf("/api/anfragen", null, team)).d.anfragen.length >= 68);
dienst.close();
console.log(bad ? `${bad} Fehler` : "Alles in Ordnung");
process.exit(bad ? 1 : 0);
