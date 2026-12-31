import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { healthTalk } from "@/lib/ai/health";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { BRAND_VOICE } from "@/lib/voice";

/**
 * Nellos Stimme über ElevenLabs (Stefan, 22.12.2026). Nur an, wenn `ELEVENLABS_API_KEY` gesetzt ist;
 * sonst spricht wie bisher die Stimme des Geräts (AvenVoice.tsx fällt von selbst zurück).
 *
 * Umgebung: ELEVENLABS_API_KEY (Pflicht), ELEVENLABS_VOICE_ID (sonst die Standardstimme unten),
 * ELEVENLABS_MODEL (sonst `eleven_multilingual_v2`, der Standard der Schnittstelle).
 *
 * Schutz: nur angemeldete Mitglieder einer Firma, nie Demo-Sitzungen (die würden das Guthaben verbrauchen),
 * höchstens 700 Zeichen je Aufruf, 30 Aufrufe in 10 Minuten je Person. Der Schlüssel verlässt den Server nie.
 * Datenschutz: Der vorgelesene Text geht an ElevenLabs. Das gehört in die Datenschutzerklärung und die
 * Liste der Auftragsverarbeiter, bevor der Schlüssel live gesetzt wird.
 */
export const maxDuration = 30;

const key = () => process.env.ELEVENLABS_API_KEY?.trim() || "";
const API = "https://api.elevenlabs.io/v1";
/** Nellos Stimme ist die Markenstimme (lib/voice.ts). Abweichen nur über ELEVENLABS_VOICE_ID / ELEVENLABS_MODEL. */
const voiceId = () => process.env.ELEVENLABS_VOICE_ID?.trim() || BRAND_VOICE.voiceId;
const MODELS: string[] = [...BRAND_VOICE.models];
/** Was zuletzt ging, wird zuerst versucht. */
let goodModel = "";

/** Ob die Stimme eingerichtet ist. So fragt die Seite einmal, statt bei jedem Satz zu scheitern. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  return NextResponse.json({ on: Boolean(key()) && !user.demo });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const k = key();
  if (!k || user.demo) return NextResponse.json({ error: "Die Stimme ist nicht eingerichtet." }, { status: 503 });
  const me = await findUser(user.email);
  if (!me || !(await companyOfUser(me))) return NextResponse.json({ error: "Das geht erst mit einer Firma." }, { status: 403 });
  // Kunden-Zugänge gehören nicht zum Team und sprechen nicht mit Nello: keine bezahlte Stimme für sie.
  if (me.memberRole === "client") return NextResponse.json({ error: "Das ist für diesen Zugang nicht vorgesehen." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { text?: unknown };
  const text = typeof body.text === "string" ? body.text.replace(/\s+/g, " ").trim().slice(0, 700) : "";
  if (!text) return NextResponse.json({ error: "Kein Text." }, { status: 400 });
  // Wer krank ist, spricht nur die Stimme des Geräts aus: die App fällt bei jeder Absage von selbst darauf zurück.
  if (healthTalk(text, ((await companyOfUser(me))?.sites || []).map((s) => s.name))) return NextResponse.json({ error: "Das spricht dein Gerät selbst." }, { status: 409 });
  if (!(await rateLimitOk(`speak:${user.email.toLowerCase()}`, 30, 10 * 60_000))) {
    return NextResponse.json({ error: "Gerade zu viele Ansagen. Bitte kurz warten." }, { status: 429 });
  }
  const voice = voiceId();
  const fixed = process.env.ELEVENLABS_MODEL?.trim();
  const order = fixed ? [fixed] : goodModel ? [goodModel, ...MODELS.filter((m) => m !== goodModel)] : MODELS;
  let res: Response | null = null;
  for (const model_id of order) {
    res = await fetch(`${API}/text-to-speech/${encodeURIComponent(voice)}/stream?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": k, "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id }),
      signal: AbortSignal.timeout(60_000),
    }).catch(() => null);
    if (res?.ok) { goodModel = model_id; break; }
    // Nur bei „Anfrage so nicht gültig" das nächste Modell versuchen; bei allem anderen (Guthaben, Netz) nicht.
    if (!res || (res.status !== 400 && res.status !== 404 && res.status !== 422)) break;
  }
  if (!res?.ok || !res.body) {
    console.error("[speak] ElevenLabs", res?.status, res ? (await res.text().catch(() => "")).slice(0, 200) : "keine Antwort");
    return NextResponse.json({ error: "Die Stimme ist gerade nicht erreichbar." }, { status: 502 });
  }
  return new Response(res.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}
