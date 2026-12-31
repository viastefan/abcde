/**
 * Attrappe für das Sprachmodell und alles andere draußen: Nur zum Prüfen vorladen (NODE_OPTIONS="--require …/modell-attrappe.cjs").
 * Kein Aufruf verlässt den Rechner. Was an ein Modell gehen würde, steht danach Zeile für Zeile in der Datei MODELL_LOG.
 * Hat eine Anfrage Werkzeuge, liest die Attrappe einmal alles, was Nello lesen darf: so sieht man, was die Antworten enthalten.
 */
const { appendFileSync } = require("fs");
const LOG = process.env.MODELL_LOG;
const real = globalThis.fetch;
if (LOG && real && !globalThis.__modellAttrappe) {
  globalThis.__modellAttrappe = true;
  const READ = ["schifta_updates", "schifta_times_list", "schifta_absences_list", "schifta_missing_list", "schifta_corrections_list", "schifta_team_list", "schifta_live", "schifta_tasks_list", "schifta_sites_list"];
  globalThis.fetch = async (input, init) => {
    const url = String(input && input.url ? input.url : input);
    if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url)) return real(input, init);
    const body = init && typeof init.body === "string" ? init.body : "";
    const model = /api\.anthropic\.com|ai-gateway|elevenlabs|openai|googleapis/.test(url);
    appendFileSync(LOG, JSON.stringify({ model, url: url.split("?")[0], body }) + "\n");
    if (!model) return new Response("{}", { status: 503 });
    let ask = {};
    try { ask = JSON.parse(body); } catch { /* kein JSON */ }
    const last = (ask.messages || []).at(-1);
    const answered = Array.isArray(last && last.content) && last.content.some((c) => c.type === "tool_result");
    const tools = (ask.tools || []).map((t) => t.name).filter((n) => READ.includes(n));
    const content = tools.length && !answered ? tools.map((name, i) => ({ type: "tool_use", id: `t${i}`, name, input: {} })) : [{ type: "text", text: "{}" }];
    return new Response(JSON.stringify({ content, stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
}
