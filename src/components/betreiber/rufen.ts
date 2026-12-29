type Antwort<T> = { ok: boolean; status: number; d: T; fehler: string };
async function lesen<T>(p: Promise<Response>): Promise<Antwort<T>> {
  const r = await p.catch(() => null), d = await r?.json().catch(() => null);
  return { ok: Boolean(r?.ok), status: r?.status || 0, d: d as T, fehler: d?.error || "Gerade nicht erreichbar. Bitte noch einmal." };
}
export const holen = <T,>(rest: string) => lesen<T>(fetch(`/api/betreiber${rest}`, { cache: "no-store" }));
export const tun = <T = unknown,>(body: Record<string, unknown>) => lesen<T>(fetch("/api/betreiber", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
