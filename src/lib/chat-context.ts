/**
 * Chat-Kontext für das EINE Eingabefeld (Stefan, 11.12.2026):
 * Es gibt app-weit nur das globale KI-Eingabefeld unten. Ist der
 * Team-Chat mit einer offenen Unterhaltung aktiv, wechselt der
 * Kontext des Feldes: Geschriebenes geht als Nachricht an diese
 * Person — außer es ist ein klarer KI-Befehl (siehe unten), der
 * weiter an die KI geht. ChatView meldet das Ziel hier an, der
 * AiComposer liest es (Event + Holder, weil beide getrennt mounten).
 */
export type ChatTarget = { email: string; name: string };

let target: ChatTarget | null = null;

export function setChatTarget(next: ChatTarget | null) {
  target = next;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("schifta:chat-target", { detail: next }));
  }
}

export function getChatTarget(): ChatTarget | null {
  return target;
}

/** Nach dem Senden aus dem Composer: der offene Verlauf lädt neu. */
export function notifyChatSent() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("schifta:chat-sent"));
  }
}

/**
 * Klarer KI-Befehl? Bewusst konservativ: Nur eindeutige Befehls-
 * Anfänge zählen als KI-Befehl — alles andere ist im Chat eine
 * Nachricht an die Person (Stefan: „sofern kein klarer KI-Befehl").
 */
const COMMAND_START =
  /^(\/|plane\b|planen\b|erstelle\b|leg(?:e)?\s+(?:eine?\s+)?(?:aufgabe|schicht|termin)\s+an\b|neue\s+aufgabe\b|starte\s+(?:meine\s+)?schicht\b|schicht\s+(?:starten|beenden)\b|feierabend\b|pause\s+(?:starten|beenden|anfang|ende)\b|urlaub\b|krank\b|bericht\b|rechnung\b|wer\s+arbeitet\b|zeig(?:e)?\s+mir\b|wie\s+(?:viele|lange|viel)\b|erinnere\s+mich\b|aufgabe\s+(?:für|an|erstellen)\b)/i;

export function looksLikeAiCommand(text: string): boolean {
  return COMMAND_START.test(text.trim());
}
