import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { fillForm, TOPICS, type FormSpec, type Topic } from "@/lib/nello-form";
import { getServerLang } from "@/lib/i18n/server";
import { currentUser } from "@/lib/session";

/** Erzählen statt eintippen: Nello füllt die Felder und stellt die nächste Frage (lib/nello-form). Gespeichert wird hier nichts. */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const topic = (TOPICS as readonly string[]).includes(body.topic) ? (body.topic as Topic) : null;
  if (!topic) return NextResponse.json({ error: "Dieses Formular kennt Nello noch nicht." }, { status: 400 });
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 3000) : "";
  const have = body.have && typeof body.have === "object" && !Array.isArray(body.have) && JSON.stringify(body.have).length < 20_000 ? (body.have as Record<string, unknown>) : {};
  const skipped = Array.isArray(body.skipped) ? body.skipped.filter((x: unknown): x is string => typeof x === "string").slice(0, 20) : [];
  const asked = typeof body.asked === "string" ? body.asked.slice(0, 40) : undefined;
  if (!text && !skipped.length && topic !== "formular") return NextResponse.json({ error: "Erzähl kurz, worum es geht." }, { status: 400 });
  const form: FormSpec[] = (Array.isArray(body.form) ? body.form : []).slice(0, 25).flatMap((f: Partial<FormSpec> | null) =>
    f && typeof f.id === "string" && typeof f.label === "string" && typeof f.type === "string"
      ? [{ id: f.id.slice(0, 60), label: f.label.slice(0, 120), type: f.type, options: Array.isArray(f.options) ? f.options.filter((o): o is string => typeof o === "string").slice(0, 12) : undefined }] : []);
  if (topic === "formular" && !form.length) return NextResponse.json({ error: "Dieses Formular hat keine Felder." }, { status: 400 });
  const company = await companyOfUser(me);
  return NextResponse.json(fillForm(topic, text, { sites: (company?.sites || []).map((s) => s.name), lang: await getServerLang(), form: form.length ? form : undefined }, { have, asked, skipped }));
}
