import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyOfUser } from "@/lib/company";
import { berlinDateStr } from "@/lib/planist";
import { choicesOf, COUNTRIES, stateName } from "@/lib/region";
import { regionOf } from "@/lib/region-server";
import { currentUser } from "@/lib/session";
import { getJson, updateJson } from "@/lib/store";
import { ARTICLES, COURSES, LAWS, nextHolidays, RULE_CARDS, WISSEN_STAND, WISSEN_STAND_ISO } from "@/lib/wissen";
import { landName, wissenIn } from "@/lib/wissen-tx";
import { isLang, LANG_LOCALE, type Lang } from "@/lib/i18n/core";

/** Wissen für App und iPhone: Regeln der Region, Kurse mit eigenem Stand, Beiträge. */
type Learned = { done: string[]; updatedAt: string };
const learnPath = (email: string) => `tmax/learn/${encodeURIComponent(email.toLowerCase())}.json`;

/** `?lang=` (Web-App): Kurse, Regeln und Gesetze in der Sprache der Person. Ohne Angabe Deutsch, so lesen es die Handy-Apps. */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  const region = regionOf(company);
  const q = new URL(req.url).searchParams.get("lang"), lang: Lang = isLang(q) ? q : "de";
  const learned = await getJson<Learned>(learnPath(session.email)).catch(() => null);
  return NextResponse.json({
    region: { ...region, countryName: landName(region.country, lang, COUNTRIES.find((c) => c.id === region.country)!.name), stateName: stateName(region) },
    chosen: Boolean(company?.region),
    canEdit: Boolean(me && company && (await adminCompanyOf(me))?.id === company.id),
    countries: COUNTRIES.map((c) => ({ ...c, states: choicesOf(c.id).map(([id, name]) => ({ id, name })) })),
    stand: lang === "de" ? WISSEN_STAND : new Date(`${WISSEN_STAND_ISO}T12:00:00Z`).toLocaleDateString(LANG_LOCALE[lang], { day: "numeric", month: "long", year: "numeric" }),
    holidays: nextHolidays(region, berlinDateStr(new Date()), 5),
    rules: wissenIn(lang, RULE_CARDS[region.country]),
    laws: wissenIn(lang, LAWS[region.country]),
    courses: wissenIn(lang, COURSES),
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
