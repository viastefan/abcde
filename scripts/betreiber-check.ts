/**
 * Prüft den Betreiber-Bereich von außen (nur gegen eine lokale Fassung mit SCHIFTA_OTP_DEV_ECHO=1):
 *   npx tsx scripts/betreiber-check.ts http://localhost:3415
 * Braucht einen frischen Datenordner (SCHIFTA_DATA_DIR): der letzte Schritt sperrt den Zugang für 15 Minuten.
 * Ohne Adresse: nur die Rechen-Prüfung der Einmal-Codes (RFC 6238).
 */
import { checkTotp, codeAt } from "../src/lib/totp";

let bad = 0;
const ok = (name: string, yes: boolean, more?: unknown) => { if (!yes) bad++; console.log(`${yes ? "ok  " : "FEHL"} ${name}${yes ? "" : ` ${JSON.stringify(more ?? "")}`}`); };
const RFC = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
for (const [t, c] of [[59, "287082"], [1111111109, "081804"], [1234567890, "005924"], [20000000000, "353130"]] as const) ok(`RFC 6238 bei ${t}`, codeAt(RFC, Math.floor(t / 30)) === c);
const now = 1_800_000_000_000, step = Math.floor(now / 30_000);
ok("derselbe Code gilt nur einmal", checkTotp(RFC, codeAt(RFC, step), 0, now) === step && checkTotp(RFC, codeAt(RFC, step), step, now) === null);
ok("alter Code gilt nicht", checkTotp(RFC, codeAt(RFC, step - 3), 0, now) === null);

const BASE = process.argv[2];
type Jar = Record<string, string>;
let ip = 0;
async function call(jar: Jar, path: string, body?: unknown, extra: Record<string, string> = {}, as = "10.9.0.1") {
  const r = await fetch(BASE + path, { method: body ? "POST" : "GET", redirect: "manual", headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; "), "x-forwarded-for": as, ...(body ? { "Content-Type": "application/json", origin: BASE } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
  for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(";")[0].split(/=(.*)/s); if (v) jar[k] = v; else delete jar[k]; }
  const text = await r.text(); let d: any = null; try { d = JSON.parse(text); } catch { /* kein JSON */ }
  return { s: r.status, d, text, h: r.headers };
}
async function login(email: string): Promise<Jar> {
  const jar: Jar = {}, as = `10.9.1.${++ip}`;
  const c = await call(jar, "/api/auth/code/request", { email }, {}, as);
  const r = await call(jar, "/api/auth/code/verify", { email, code: c.d.devCode, name: "Prüf Person" }, {}, as);
  if (r.s !== 200) throw new Error(`Anmeldung ${email}: ${r.s} ${r.text}`);
  return jar;
}
const jetzt = (secret: string, plus = 0) => codeAt(secret, Math.floor(Date.now() / 30_000) + plus);

async function main() {
  const op = "info@stundello.com", fremd = `pruef-${Date.now()}@example.org`;
  const niemand = await call({}, "/api/betreiber");
  ok("ohne Anmeldung 404", niemand.s === 404);
  const f = await login(fremd);
  ok("fremdes Konto 404", (await call(f, "/api/betreiber")).s === 404 && (await call(f, "/api/betreiber", { tun: "mail" })).s === 404);
  const seite = await call(f, "/betreiber");
  ok("Seite verrät Fremden nichts", !/Zweiten Schutz|Authenticator/.test(seite.text));
  const o = await login(op);
  ok("nur mit Konto noch zu", (await call(o, "/api/betreiber")).s === 401);
  ok("fremde Seite kann nichts auslösen", (await call(o, "/api/betreiber", { tun: "mail" }, { origin: "https://boese.example" })).s === 404 && (await call(o, "/api/betreiber", { tun: "mail" }, { "sec-fetch-site": "cross-site" })).s === 404);
  ok("Einrichten ohne Mail-Code geht nicht", (await call(o, "/api/betreiber", { tun: "einrichten", code: "000000" })).s === 401);
  ok("Fertig ohne Geheimnis geht nicht", (await call(o, "/api/betreiber", { tun: "fertig", code: "123456" })).s === 409);
  const m = await call(o, "/api/betreiber", { tun: "mail" });
  const e = await call(o, "/api/betreiber", { tun: "einrichten", code: m.d.dev });
  ok("Geheimnis kommt mit richtigem Mail-Code", e.s === 200 && /^[A-Z2-7]{32}$/.test(e.d.secret), e.d);
  const secret = e.d.secret as string;
  ok("falscher App-Code richtet nichts ein", (await call(o, "/api/betreiber", { tun: "fertig", code: jetzt(secret) === "111111" ? "222222" : "111111" })).s === 401);
  const erster = jetzt(secret, -1), z = await call(o, "/api/betreiber", { tun: "fertig", code: erster });
  ok("eingerichtet, 8 Ersatz-Codes", z.s === 200 && z.d.ersatz.length === 8, z.d);
  ok("Cookie nur für den Server und nur eigene Seite", /HttpOnly/.test(z.h.get("set-cookie") || "") && /SameSite=Strict/.test(z.h.get("set-cookie") || ""));
  const d = await call(o, "/api/betreiber");
  ok("drin", d.s === 200 && d.d.konten.some((k: any) => k.email === fremd), d.s);
  ok("nichts wird zwischengespeichert", /no-store/.test(d.h.get("cache-control") || ""));
  ok("keine Prüfsummen, Schlüssel, Codes in der Antwort", !/passwordHash|tempPassword|sessionEpoch|inviteCode|payroll|appleKey|"html"|iban/i.test(d.text) && !/Anmelde-Code: \d/.test(d.text));
  ok("Beispiel-Konten fehlen", !/@beispiel\.de/.test(d.text));
  const dieb: Jar = { ...(await login(op)) }; const nameC = Object.keys(o).find((k) => k.includes("betreiber"))!;
  ok("zweite Anmeldung ohne App-Code zu", (await call(dieb, "/api/betreiber")).s === 401);
  dieb[nameC] = o[nameC];
  ok("gestohlenes Bereichs-Cookie nützt auf anderem Gerät nichts", (await call(dieb, "/api/betreiber")).s === 401);
  ok("verfälschtes Cookie nützt nichts", (await call({ ...o, [nameC]: o[nameC].replace(/^./, "X") }, "/api/betreiber")).s === 401);
  ok("noch einmal einrichten geht nicht", (await call(dieb, "/api/betreiber", { tun: "einrichten", code: "123456" })).s === 401);
  const k = await call(o, "/api/betreiber", { tun: "konto", email: fremd });
  ok("Konto ansehen", k.s === 200 && k.d.geraete.length === 1, k.d);
  ok("Export frisch bestätigt", (await call(o, "/api/betreiber", { tun: "export", was: "konten" })).s === 200);
  ok("eigenes Konto nicht sperrbar", (await call(o, "/api/betreiber", { tun: "sperre", email: op })).s === 409);
  ok("sperren", (await call(o, "/api/betreiber", { tun: "sperre", email: fremd })).s === 200);
  ok("Gesperrter ist sofort draußen", (await call(f, "/api/auth/me")).d?.user == null);
  const c = await call({}, "/api/auth/code/request", { email: fremd }, {}, "10.9.3.1");
  ok("und kommt nicht mehr hinein", (await call({}, "/api/auth/code/verify", { email: fremd, code: c.d.devCode }, {}, "10.9.3.1")).s === 403);
  ok("entsperren", (await call(o, "/api/betreiber", { tun: "entsperrt", email: fremd })).s === 200 && Boolean(await login(fremd)));
  const p = await call(o, "/api/betreiber?was=protokoll");
  ok("alles steht im Protokoll", ["Zweiter Schutz eingerichtet", "Falscher Code", "Konto angesehen", "Liste geladen", "Konto gesperrt", "Konto entsperrt"].every((a) => p.d.zeilen.some((x: any) => x.art === a)), p.d.zeilen?.map((x: any) => x.art));
  ok("Ersatz-Code öffnet einmal", (await call(dieb, "/api/betreiber", { tun: "anmelden", code: z.d.ersatz[0] })).s === 200);
  ok("die alte Sitzung ist damit zu", (await call(o, "/api/betreiber")).s === 401);
  ok("derselbe Ersatz-Code nicht noch einmal", (await call(o, "/api/betreiber", { tun: "anmelden", code: z.d.ersatz[0] })).s === 401);
  let s = 0; for (let i = 0; i < 6; i++) s = (await call(o, "/api/betreiber", { tun: "anmelden", code: "ABCDE-12345" }, {}, "10.9.5.1")).s;
  ok("nach fünf Fehlern Pause", s === 429, s);
  ok("auch der richtige Code hilft dann nicht", (await call(o, "/api/betreiber", { tun: "anmelden", code: jetzt(secret, 1) })).s === 429);
}
(BASE ? main() : Promise.resolve()).then(() => { console.log(bad ? `${bad} Fehler` : "Alles in Ordnung"); process.exit(bad ? 1 : 0); });
