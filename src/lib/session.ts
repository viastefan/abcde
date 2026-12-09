import { cookies } from "next/headers";
import { readSessionToken, SESSION_COOKIE } from "./auth";
import type { SessionUser } from "./types";

/** Aktuell eingeloggter Nutzer aus dem Session-Cookie (Server-Seite). */
export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  return readSessionToken(jar.get(SESSION_COOKIE)?.value);
}
