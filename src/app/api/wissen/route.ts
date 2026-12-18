import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyOfUser } from "@/lib/company";
import { berlinDateStr } from "@/lib/planist";
import { COUNTRIES, stateName, STATES } from "@/lib/region";
import { regionOf } from "@/lib/region-server";
import { currentUser } from "@/lib/session";
import { getJson, updateJson } from "@/lib/store";
import { ARTICLES, COURSES, LAWS, nextHolidays, RULE_CARDS, WISSEN_STAND } from "@/lib/wissen";

/** Wissen für App und iPhone: Regeln der Region, Kurse mit eigenem Stand, Beiträge. */
type Learned = { done: string[]; updatedAt: string };
const learnPath = (email: string) => `tmax/learn/${encodeURIComponent(email.toLowerCase())}.json`;

export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  const region = regionOf(company);
  const learned = await getJson<Learned>(learnPath(session.email)).catch(() => null);
  return NextResponse.json({
    region: { ...region, countryName: COUNTRIES.find((c) => c.id === region.country)!.name, stateName: stateName(region) },
    chosen: Boolean(company?.region),
    canEdit: Boolean(me && company && (await adminCompanyOf(me))?.id === company.id),
    countries: COUNTRIES.map((c) => ({ ...c, states: STATES[c.id].map(([id, name]) => ({ id, name })) })),
    stand: WISSEN_STAND,
    holidays: nextHolidays(region, berlinDateStr(new Date()), 5),
    rules: RULE_CARDS[region.country],
    laws: LAWS[region.country],
    courses: COURSES,
    done: learned?.done || [],
    articles: ARTICLES.filter((a) => !a.countries || a.countries.includes(region.country)),
  });
}

/** Kurs abgeschlossen. */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.course || "");
  if (!COURSES.some((c) => c.id === id)) return NextResponse.json({ error: "Diesen Kurs gibt es nicht." }, { status: 404 });
  const saved = await updateJson<Learned>(learnPath(session.email), (cur) => ({ done: [...new Set([...(cur?.done || []), id])], updatedAt: new Date().toISOString() }));
  return NextResponse.json({ done: saved?.done || [id] });
}
