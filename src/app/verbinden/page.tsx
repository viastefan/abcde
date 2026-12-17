import type { Metadata } from "next";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { checkRequest, knownHost } from "@/lib/mcp/oauth";
import { currentUser } from "@/lib/session";
import { headers } from "next/headers";
import ConnectConsent, { GoLogin, NeueFirma } from "./ConnectConsent";

export const metadata: Metadata = { title: "KI verbinden", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Hier landet, wer Stundello in Claude, ChatGPT oder Gemini einträgt: anmelden, lesen, erlauben. */
export default async function VerbindenPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string"));
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "";
  const origin = `${h.get("x-forwarded-proto") || (/^(localhost|127\.)/.test(host) ? "http" : "https")}://${host}`;
  const r = await checkRequest(params, origin);
  if ("fatal" in r) return <ConnectConsent problem={r.fatal} />;
  if ("back" in r) return <ConnectConsent problem="Die Anfrage dieser KI war unvollständig. Verbinde sie dort noch einmal neu." />;
  const session = await currentUser();
  const me = session && !session.demo ? await findUser(session.email) : null;
  if (!me) return <GoLogin />;
  const company = await companyOfUser(me);
  if (me.memberRole === "client") return <ConnectConsent problem="Mit einem Kunden-Zugang lässt sich keine KI verbinden." />;
  // Neu angemeldet und noch ohne Firma: direkt hier anlegen, dann weiter zum Erlauben.
  if (!company) return <NeueFirma known={knownHost(r.redirectUri)} />;
  const u = new URL(r.redirectUri);
  const known = knownHost(r.redirectUri);
  return <ConnectConsent params={params} name={known || r.client.name} known={known} target={u.protocol === "https:" ? u.hostname : u.protocol === "http:" ? "diesem Rechner" : `der App ${u.protocol.replace(":", "")}`} company={company.name} person={me.email} />;
}
