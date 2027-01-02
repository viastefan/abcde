/** Prüft, was eine verbundene KI darf (`src/lib/ki-rechte.ts`): `npx tsx scripts/ki-rechte-check.ts`. */
import { groupOf, rightsOf, stoppedBy, withRight, rightsKey, KI_GROUPS, type KiRightsFile } from "../src/lib/ki-rechte";
let bad = 0, ok = 0;
const is = (name: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log("✗", name, "\n   erwartet", want, "\n   bekommen", got); } };

is("Lesen", groupOf("schifta_schedule_list", true), "lesen");
is("Planen", groupOf("schifta_schedule_create", false), "planen");
is("Plan automatisch", groupOf("schifta_plan_auto", false), "planen");
is("Aufgabe", groupOf("schifta_task_create", false), "aufgaben");
is("Nachricht", groupOf("schifta_chat_send", false), "nachrichten");
is("Ansage", groupOf("schifta_announcement_create", false), "nachrichten");
is("Material", groupOf("schifta_material_order", false), "eintragen");
is("Einladen", groupOf("schifta_team_invite", false), "verwalten");
is("Unbekanntes Schreib-Werkzeug ist streng", groupOf("schifta_irgendwas_neues", false), "verwalten");
is("Eigener Bericht geht immer", groupOf("schifta_report", false), null);

is("Ohne Datei ist alles an", Object.values(rightsOf(null, "claude")).every(Boolean), true);
is("Ohne Datei sperrt nichts", stoppedBy(null, "claude", "schifta_schedule_create", false), null);

let f: KiRightsFile = withRight(null, "claude", "planen", false);
is("Planen aus sperrt Planen", stoppedBy(f, "claude", "schifta_schedule_create", false), "planen");
is("Planen aus lässt Lesen", stoppedBy(f, "claude", "schifta_schedule_list", true), null);
is("Planen aus lässt Nachrichten", stoppedBy(f, "claude", "schifta_chat_send", false), null);
is("Gilt nur für diese KI", stoppedBy(f, "chatgpt", "schifta_schedule_create", false), null);
is("Bericht geht trotzdem", stoppedBy(f, "claude", "schifta_report", false), null);

f = withRight(f, "chatgpt", "lesen", false);
is("Codex zählt als ChatGPT", stoppedBy(f, "codex", "schifta_team_list", true), "lesen");
is("Unbekannte KI hat eigene Schalter", stoppedBy(f, "irgendwer", "schifta_team_list", true), null);
is("Schlüssel", [rightsKey("Codex"), rightsKey("CLAUDE"), rightsKey(""), rightsKey("x")], ["chatgpt", "claude", "ki", "ki"]);

f = withRight(f, "claude", "planen", true);
is("Wieder an", stoppedBy(f, "claude", "schifta_schedule_create", false), null);
is("Leere Liste fällt weg", Object.keys(f.off || {}), ["chatgpt"]);
f = withRight(withRight(f, "chatgpt", "verwalten", false), "chatgpt", "verwalten", false);
is("Doppelt aus bleibt einmal, in fester Reihenfolge", f.off?.chatgpt, ["lesen", "verwalten"]);
is("Alle Bereiche bekannt", KI_GROUPS.length, 6);

console.log(bad ? `${bad} Fehler, ${ok} richtig` : `Alles richtig (${ok})`);
process.exit(bad ? 1 : 0);
