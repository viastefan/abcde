/**
 * Die Markenstimme von Stundello (Stefan, 22.12.2026): überall dieselbe, von der Website über
 * Instagram-Werbung bis zur App. Wer Sprache erzeugt (Nello, Erklärvideos, Werbeclips), nimmt genau diese
 * Stimme und dieses Modell, ohne eigene Stimm-Einstellungen, damit es überall gleich klingt.
 * Stimme: „Leon – Friendly German Creator" aus der ElevenLabs-Bibliothek.
 */
export const BRAND_VOICE = {
  name: "Leon – Friendly German Creator",
  voiceId: "KJGvwDt0zADAAvDmMQEN",
  /** Erst das Modell der Hörprobe; nimmt die Schnittstelle es nicht an, das bewährte. */
  models: ["eleven_v4", "eleven_multilingual_v2"],
} as const;
