import { NextResponse } from "next/server";
import { getFestagDecisions } from "@/lib/festag";
import { currentUser } from "@/lib/session";

/** Offene Festag-Entscheidungen fürs Tagesbild (Anzeige + Verlinkung). */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const data = await getFestagDecisions();
  return NextResponse.json(data);
}
