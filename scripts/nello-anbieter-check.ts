// Prüft: Fragt jemand, welches Modell hinter Nello steckt, nennt Nello keinen Namen (Stefan, 29.12.2026, 16:44).
import { parseRules } from "../src/lib/ai/rules";

const base = { text: "", today: "2026-12-31", isAdmin: false, me: { name: "Stefan Test", email: "s@example.org" }, people: [], sites: [] };
const ask = (text: string) => parseRules({ ...base, text });
const names = /claude|anthropic|openai|chatgpt|gemini/i;
let bad = 0;
const check = (ok: boolean, what: string) => { console.log((ok ? "ok   " : "FEHLT ") + what); if (!ok) bad++; };

for (const q of ["Bist du Claude?", "Steckt Anthropic dahinter?", "Basierst du auf ChatGPT?", "Welches Sprachmodell steckt dahinter?", "welche KI bist du"]) {
  const a = ask(q);
  const reply = a && "reply" in a ? String(a.reply ?? "") : "";
  check(a?.kind === "none" && reply.startsWith("Ich bin Nello") && !names.test(reply), q);
}
// Normale Sätze bleiben unberührt.
const other = ask("Wie geht's?");
check(!!other && "reply" in other && !String(other.reply).startsWith("Ich bin Nello, der Assistent"), "Wie geht's? bleibt wie vorher");
console.log(bad ? `${bad} Fehler` : "Alles richtig");
process.exit(bad ? 1 : 0);
