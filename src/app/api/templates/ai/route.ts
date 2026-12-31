/**
 * Vorlage mit der KI anpassen (13.12.2026): „mach daraus 3 Stunden pro
 * Woche, Kündigungsfrist 4 Wochen". Der Text geht mit der Anweisung an das
 * Modell (lib/ai/config.ts, gezählt im Tageskontingent der Firma) und kommt
 * als ganzer, überarbeiteter Text zurück. Ohne Schlüssel oder bei einem
 * Fehler bleibt der Text, wie er ist, mit einem verständlichen Satz.
 */
import { NextResponse } from "next/server";
import { callAnthropic, textOf } from "@/lib/ai/config";
import { aboutPerson } from "@/lib/ai/health";
import { makeMask, MASK_RULE } from "@/lib/ai/mask";
import { companyMembers } from "@/lib/company";
import { aiPlanOf } from "@/lib/ai/plan";
import { takeAiCall } from "@/lib/ai/usage";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { noAiText, resolveAiKey } from "@/lib/connectors";
import { currentUser } from "@/lib/session";
import { templateById } from "@/lib/templates";

const SYSTEM = `Du überarbeitest deutsche Vertrags- und Angebotstexte für eine Reinigungsfirma.
Regeln:
- Setze die Anweisung der Person genau um und ändere sonst so wenig wie möglich.
- Gib NUR den vollständigen, überarbeiteten Text zurück, ohne Einleitung, ohne Erklärung, ohne Markdown, ohne Anführungszeichen drumherum.
- Behalte Aufbau, Überschriften („§ 1 …" bzw. „1. …"), Absätze, Leerzeilen und die Unterschriftszeilen bei.
- Lücken „________" bleiben Lücken, solange die Anweisung sie nicht füllt.
- Erfinde keine Namen, Adressen, Preise oder Daten, die nicht genannt wurden.
- Nenne keine gesetzlichen Beträge (Mindestlohn, Minijob-Grenze) als feste Zahl, wenn sie nicht ausdrücklich verlangt sind.
- Schreibe klares, sachliches Deutsch.
${MASK_RULE}`;

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Die KI arbeitet für deine Firma. Lege zuerst eine an oder tritt einer bei." }, { status: 400 });
  if ((me.memberRole || "worker") === "client" && company.ownerEmail !== me.email.toLowerCase()) {
    return NextResponse.json({ error: "Vorlagen mit der KI anpassen ist dem Team vorbehalten." }, { status: 403 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const text = typeof body.text === "string" ? body.text.slice(0, 30_000) : "";
  const instruction = typeof body.instruction === "string" ? body.instruction.trim().slice(0, 1_000) : "";
  const fresh = body.fresh === true;
  if (!text.trim() && !fresh) return NextResponse.json({ error: "Der Text ist leer." }, { status: 400 });
  if (!instruction) return NextResponse.json({ error: "Schreib kurz, was sich ändern soll." }, { status: 400 });
  const template = typeof body.templateId === "string" ? templateById(body.templateId) : undefined;

  const resolved = await resolveAiKey(me.email);
  if (!resolved) {
    return NextResponse.json(
      { error: await noAiText(me.email, "Die KI ist noch nicht eingerichtet. Der Text bleibt unverändert, du kannst ihn direkt im Feld bearbeiten."), text },
      { status: 503 },
    );
  }
  const plan = aiPlanOf(company);
  if (!(await takeAiCall(company.id, plan.dailyLimit))) {
    return NextResponse.json({ error: `Das Tageskontingent der KI (${plan.dailyLimit} Anfragen) ist für heute aufgebraucht. Der Text bleibt unverändert.`, text }, { status: 429 });
  }
  // Lohn, Konten und Namen verlassen das Haus nicht: das Modell bekommt Marken, die echten Werte kommen danach zurück.
  const people = await companyMembers(company.id).catch(() => []);
  const names = [me.name, ...people.map((p) => p.name)].filter((n): n is string => !!n);
  const mask = makeMask([company.name, ...names].filter((n): n is string => !!n));
  // „Im Krankheitsfall …" gehört in jeden Vertrag. Steht aber da, dass ein bestimmter Mensch krank ist oder war, geht nichts hinaus.
  if (aboutPerson(instruction, names) || aboutPerson(text, names)) {
    return NextResponse.json({ error: "Darin steht etwas zur Gesundheit einer Person. Das geht an kein Sprachmodell. Ändere den Text bitte direkt im Feld.", text }, { status: 422 });
  }
  const safeText = mask.put(text);
  const safeInstruction = mask.put(instruction);
  const res = await callAnthropic({
    key: resolved.key,
    tier: "standard",
    timeoutMs: 90_000,
    guard: { general: names },
    meter: { companyId: company.id, kind: "sonst" },
    body: {
      max_tokens: 8000,
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: fresh ? `Schreibe ein neues, vollständiges Dokument. Verwende „________" für alles, was du nicht weißt, und lass die Unterschriftszeilen weg.\n\nWas es regeln soll:\n${safeInstruction}` : `${template ? `Dokument: ${template.title}\n\n` : ""}Anweisung:\n${safeInstruction}\n\nText:\n<<<\n${safeText}\n>>>`,
        },
      ],
    },
  });
  if (!res.ok) return NextResponse.json({ error: `${res.error} Der Text bleibt unverändert.`, text }, { status: 502 });
  if (res.data.stop_reason === "max_tokens") {
    return NextResponse.json({ error: "Der Text war für die KI zu lang. Er bleibt unverändert.", text }, { status: 502 });
  }
  const out = textOf(res.data)
    .replace(/^<<<\s*\n?/, "")
    .replace(/\n?>>>\s*$/, "")
    .trim();
  if (!out) return NextResponse.json({ error: "Die KI hat keinen Text geliefert. Er bleibt unverändert.", text }, { status: 502 });
  if (!mask.intact(out)) return NextResponse.json({ error: "Die KI hat den Text nicht sauber zurückgegeben. Er bleibt unverändert.", text }, { status: 502 });
  return NextResponse.json({ text: mask.back(out) });
}
