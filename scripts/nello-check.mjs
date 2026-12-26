/**
 * Prüft Nello ohne Sprachmodell: jeder Vorschlag aus den Apps muss in allen vier Sprachen eine echte Antwort bekommen.
 * Aufruf gegen einen Testserver: BASE=http://localhost:3415 node scripts/nello-check.mjs
 */
import { readFileSync } from "fs";
const B = process.env.BASE || "http://localhost:3415";
const jar = (res) => (res.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
const post = async (path, cookie, body, lang) => {
  const r = await fetch(B + path, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie, "Accept-Language": lang || "de" }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})), res: r };
};
const lost = /nicht ganz verstanden|did not quite|Nie do końca|не совсем понял/;
const strings = Object.fromEntries(["", "-en", "-pl", "-ru"].map((l) => [l.slice(1) || "de", readFileSync(new URL(`../android/app/src/main/res/values${l}/strings.xml`, import.meta.url), "utf8")]));
const word = (lang, key) => strings[lang].match(new RegExp(`name="${key}">([^<]*)<`))[1].replace(/\\'/g, "'");
let bad = 0;
for (const role of ["worker", "admin"]) {
  const login = await post("/api/auth/demo", "", { as: role });
  const cookie = jar(login.res);
  for (const lang of ["de", "en", "pl", "ru"]) {
    const keys = role === "admin" ? ["aven_idea_who", "aven_idea_open", "aven_idea_task"] : ["aven_idea_next", "aven_idea_todo", "aven_idea_hours", "aven_idea_open"];
    for (const k of keys) {
      const q = word(lang, k).replace("%1$s", "Praxis Dr. Sommer");
      const { status, data } = await post("/api/ai/ask", cookie, { text: q }, lang);
      const ok = status === 200 && data.reply && !lost.test(data.reply) && (k !== "aven_idea_task" || data.pendingId);
      if (!ok) bad += 1;
      console.log(ok ? "ok " : "NEIN", role, lang, "|", q, "→", String(data.reply || data.error).replace(/\n/g, " / ").slice(0, 150), data.pending ? `[${data.pending.map((p) => p.label)}]` : "");
      if (data.pendingId) await post("/api/ai/ask", cookie, { cancel: true, pendingId: data.pendingId }, lang);
    }
    const free = await post("/api/ai/ask", cookie, { text: "Blabla xyz" }, lang);
    if (lang !== "de" && /[„“]Welche|Sag es mir/.test(free.data.reply)) { bad += 1; console.log("NEIN deutsche Antwort auf", lang); }
  }
}
console.log(bad ? `${bad} Fehler` : "Alles beantwortet.");
process.exit(bad ? 1 : 0);
