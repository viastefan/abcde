// Prüft A3: Kommt die Mail mit dem Anmelde-Code zurück, sagt es die Code-Seite (Stefan, 28.12.2026, 17:38).
// Ohne Netz und ohne echten Schlüssel: der Versender ist hier nachgebaut. Aufruf: npx tsx scripts/code-mail-check.ts
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const dir = mkdtempSync(join(tmpdir(), "code-mail-"));
Object.assign(process.env, { SCHIFTA_DATA_BACKEND: "file", SCHIFTA_DATA_DIR: dir, SCHIFTA_OTP_DEV_ECHO: "1", RESEND_API_KEY: "attrappe" });

let sendStatus = 200, readStatus = 200, event = "sent", asked = 0;
globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
  const u = String(url);
  if (!u.startsWith("https://api.resend.com/emails")) throw new Error("unerwartete Adresse " + u);
  if (init?.method === "POST") return new Response(JSON.stringify({ id: "mail-1" }), { status: sendStatus });
  asked++;
  return new Response(JSON.stringify({ id: "mail-1", last_event: event }), { status: readStatus });
}) as typeof fetch;

let bad = 0;
const check = (ok: boolean, what: string) => { console.log((ok ? "ok    " : "FEHLT ") + what); if (!ok) bad++; };

async function main() {
  const { requestLoginCode, codeMailState } = await import("../src/lib/otp");
  const a = await requestLoginCode("vertippt@example.org");
  if (!a.ok) throw new Error("kein Code");
  check(/^[0-9a-f-]{36}$/.test(a.ticket), "Anforderung liefert eine Kennung");
  check((await codeMailState("vertippt@example.org", a.ticket)) === "unterwegs", "gesendet, noch keine Rückmeldung: unterwegs");
  event = "bounced";
  check((await codeMailState("Vertippt@Example.org", a.ticket)) === "unzustellbar", "zurückgekommen: unzustellbar");
  event = "delivered";
  check((await codeMailState("vertippt@example.org", a.ticket)) === "angekommen", "zugestellt: angekommen");
  const before = asked;
  check((await codeMailState("jemand@example.org", a.ticket)) === "unbekannt", "fremde Adresse mit dieser Kennung: keine Auskunft");
  check((await codeMailState("vertippt@example.org", "00000000-0000-0000-0000-000000000000")) === "unbekannt", "falsche Kennung: keine Auskunft");
  check(asked === before, "ohne passende Kennung geht keine Frage an den Versender");
  readStatus = 401;
  check((await codeMailState("vertippt@example.org", a.ticket)) === "unbekannt", "Schlüssel darf nur senden: unbekannt, kein Fehler");
  readStatus = 200; sendStatus = 422;
  const b = await requestLoginCode("abgelehnt@example.org");
  check(b.ok && (await codeMailState("abgelehnt@example.org", b.ticket)) === "unzustellbar", "Versender lehnt die Adresse gleich ab: unzustellbar");
}

main().then(() => { rmSync(dir, { recursive: true, force: true }); console.log(bad ? `${bad} Fehler` : "Alles richtig"); process.exit(bad ? 1 : 0); })
  .catch((e) => { rmSync(dir, { recursive: true, force: true }); console.error(e); process.exit(1); });
