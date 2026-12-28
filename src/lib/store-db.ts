/**
 * Datenbank-Zugriff der Daten-Schicht (28.12.2026). Nur von store.ts benutzt.
 *
 * Warum: Im Blob ist jeder Datensatz eine eigene Datei. „Alle Einsätze der Woche" hieß dort über hundert
 * einzeln bezahlte Zugriffe, hier ist es eine Abfrage ohne Preis je Zugriff.
 *
 * STUNDELLO_DATABASE_URL: Adresse des Supabase-Poolers (Transaction, Port 6543), ohne Passwort.
 * STUNDELLO_DATABASE_PASSWORD: das Passwort für sich, so braucht es keine Umschreibung von Sonderzeichen. Tabelle: docs/speicher-datenbank.md.
 */
import postgres from "postgres";

export const databaseUrl = () => process.env.STUNDELLO_DATABASE_URL?.trim() || undefined;

type Sql = ReturnType<typeof postgres>;
const held = globalThis as unknown as { stundelloSql?: Sql };

function sql(): Sql {
  if (held.stundelloSql) return held.stundelloSql;
  const url = databaseUrl();
  if (!url) throw new Error("STUNDELLO_DATABASE_URL fehlt.");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  // prepare: false verlangt der Transaction-Pooler. Wenige Verbindungen je Instanz, ungenutzte schließen von selbst.
  const password = process.env.STUNDELLO_DATABASE_PASSWORD?.trim();
  held.stundelloSql = postgres(url, { ...(password ? { password } : {}), prepare: false, max: 5, idle_timeout: 20, connect_timeout: 8, ssl: local ? false : "require", connection: { statement_timeout: 12_000 }, onnotice: () => undefined });
  return held.stundelloSql;
}

/** Präfix wörtlich nehmen: %, _ und \ stehen in Pfaden (a%40b.de) und wären sonst Platzhalter. */
const like = (prefix: string) => `${prefix.replace(/[\\%_]/g, "\\$&")}%`;

export async function dbGet(path: string): Promise<string | null> {
  const [row] = await sql()`select raw from stundello.records where path = ${path}`;
  return (row?.raw as string | null | undefined) ?? null;
}

export async function dbPut(path: string, raw: string): Promise<void> {
  await sql()`insert into stundello.records (path, raw) values (${path}, ${raw})
    on conflict (path) do update set raw = excluded.raw, updated_at = now()`;
}

export async function dbSwap(path: string, before: string | null, raw: string): Promise<boolean> {
  const done = before === null
    ? await sql()`insert into stundello.records (path, raw) values (${path}, ${raw}) on conflict (path) do nothing`
    : await sql()`update stundello.records set raw = ${raw}, updated_at = now() where path = ${path} and raw = ${before}`;
  return done.count === 1;
}

export async function dbDelete(path: string): Promise<void> {
  await sql()`delete from stundello.records where path = ${path}`;
}

export async function dbKind(path: string): Promise<"record" | "file" | null> {
  const [row] = await sql()`select raw is null as file from stundello.records where path = ${path}`;
  return row ? (row.file ? "file" : "record") : null;
}

export async function dbMarkFile(path: string): Promise<void> {
  await sql()`insert into stundello.records (path, raw) values (${path}, null) on conflict (path) do update set updated_at = now()`;
}

export async function dbPaths(prefix: string): Promise<string[]> {
  const rows = await sql()`select path from stundello.records where path like ${like(prefix)} order by path`;
  return rows.map((r) => r.path as string);
}

export async function dbContents(prefix: string): Promise<string[]> {
  const rows = await sql()`select raw from stundello.records where path like ${like(prefix)} and raw is not null order by path`;
  return rows.map((r) => r.raw as string);
}
