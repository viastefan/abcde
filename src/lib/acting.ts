/**
 * Im Namen einer Person handeln, ohne Cookie: Die KI-Werkzeuge rufen so genau die Wege der App auf (gleiche Prüfungen, gleiche
 * Mitteilungen, gleiches Protokoll). Gesetzt wird das nur in `lib/mcp`, nachdem Token oder Sitzung geprüft sind, und gilt nur für diesen einen Aufruf.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { SessionUser } from "./types";

const store = new AsyncLocalStorage<SessionUser>();
export const actingUser = () => store.getStore() ?? null;
export const actAs = <T>(user: SessionUser, go: () => Promise<T>) => store.run(user, go);
