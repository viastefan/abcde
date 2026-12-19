import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { checkRequest, issueCode, knownHost, withParams } from "@/lib/mcp/oauth";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";

/** Antwort der Person auf /verbinden: erlauben oder nicht. Nur von unserer eigenen Seite aus. */
export async function POST(req: Request) {
  const origin = new URL(req.url).origin;
  if (req.headers.get("origin") !== origin) return NextResponse.json({ error: "Das ging nur von Stundello aus." }, { status: 403 });
  const session = await currentUser();
  const me = session && !session.demo ? await findUser(session.email) : null;
  if (!me) return NextResponse.json({ error: "Melde dich zuerst an." }, { status: 401 });
  const company = await companyOfUser(me);
  if (!company || me.memberRole === "client") return NextResponse.json({ error: "Dafür brauchst du eine Firma in Stundello." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { params?: Record<string, unknown>; allow?: unknown };
  const r = await checkRequest(body.params || {}, origin);
  if ("fatal" in r) return NextResponse.json({ error: r.fatal }, { status: 400 });
  if ("back" in r) return NextResponse.json({ redirect: r.back });
  if (body.allow !== true) return NextResponse.json({ redirect: withParams(r.redirectUri, { error: "access_denied", state: r.state, iss: origin }) });
  const code = await issueCode(r, me.email.toLowerCase(), company.id);
  const name = knownHost(r.redirectUri) || r.client.name;
  const summary = `KI verbunden: „${name}" (Anmeldung über Stundello).`;
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, action: "connector.token.create", summary }).catch(() => undefined);
  await recordProtocol(company.id, { kind: "connector.token.create", actorEmail: me.email, actorName: me.name, summary }).catch(() => undefined);
  return NextResponse.json({ redirect: withParams(r.redirectUri, { code, state: r.state, iss: origin }) });
}
