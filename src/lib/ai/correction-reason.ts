/**
 * KI-Einschätzung zum Grund eines Zeit-Nachtrags (13.12.2026). Die KI
 * entscheidet nichts über Zeiten oder Regeln — die rechnet
 * src/lib/correction-check.ts. Sie sagt nur, ob der Grund nachvollziehbar
 * ist, in einem kurzen Satz. Ohne Schlüssel, ohne Kontingent oder bei
 * Fehler: null (dann zählen allein die Regeln).
 */
import { callAnthropic, platformKey, textOf } from "./config";
import { healthTalk } from "./health";
import { takeAiCall } from "./usage";

export async function judgeCorrectionReason(opts: {
  companyId: string;
  reason: string;
  label?: string;
  date: string;
  startTime: string;
  endTime: string;
}): Promise<{ ok: boolean; sentence: string } | null> {
  // „War beim Arzt" ist ein Grund, aber keiner für ein Sprachmodell: dann zählen allein die Regeln.
  if (healthTalk(opts.reason)) return null;
  const key = await platformKey();
  if (!key) return null;
  if (!(await takeAiCall(opts.companyId, 400))) return null;
  const res = await callAnthropic({
    key,
    tier: "leicht",
    meter: { companyId: opts.companyId, kind: "nachtrag" },
    timeoutMs: 9000,
    guard: { places: opts.label ? [opts.label] : [] },
    body: {
      max_tokens: 120,
      system:
        "Du prüfst den Grund, den eine Reinigungskraft für einen Zeit-Nachtrag angibt (sie hat vergessen, die Zeit in der App zu erfassen). " +
        'Antworte NUR mit JSON: {"ok": true|false, "satz": "<ein kurzer deutscher Satz, höchstens 90 Zeichen>"}. ' +
        "ok=true, wenn der Grund ein üblicher, nachvollziehbarer Anlass ist (vergessen, Handy leer, kein Netz, App-Problem, spontan eingesprungen). " +
        "ok=false nur, wenn der Grund leer, sinnlos, widersprüchlich oder kein Grund ist. Erfinde nichts dazu.",
      messages: [
        {
          role: "user",
          content: `Grund: „${opts.reason}"\nEinsatz: ${opts.label || "ohne Angabe"}, ${opts.date}, ${opts.startTime}–${opts.endTime} Uhr`,
        },
      ],
    },
  });
  if (!res.ok) return null;
  try {
    const raw = textOf(res.data as { content: { type: string; text?: string }[] });
    const json = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    const sentence = String(json.satz || "").trim().slice(0, 140);
    return { ok: json.ok === true, sentence: sentence || (json.ok ? "Grund nachvollziehbar." : "Grund nicht nachvollziehbar.") };
  } catch {
    return null;
  }
}
