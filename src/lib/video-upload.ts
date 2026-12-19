/**
 * Kurzes Video in Stücken hochladen (Defekt-Meldung und Besonderes, Stefan 17.12.2026).
 * Gleiche Stücke wie im Chat (2 MB je Anfrage), Server: /api/devices/video.
 */
export const VIDEO_MAX = 25 * 1024 * 1024;
const CHUNK = 2 * 1024 * 1024;
export const VIDEO_TOO_BIG = "Das Video ist zu groß. Bitte höchstens etwa 30 Sekunden filmen.";

async function post(body: unknown) {
  const r = await fetch("/api/devices/video", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  return { ok: Boolean(r?.ok), d: d as { file?: { id?: string }; error?: string }, error: r?.ok ? "" : (d as { error?: string }).error || "Das Hochladen hat nicht geklappt. Prüfe dein Netz." };
}

export async function uploadVideo(file: File, mark: "device" | "note", step: (p: number) => void): Promise<{ id?: string; error?: string }> {
  if (!file.type.startsWith("video/")) return { error: "Das ist kein Video." };
  if (file.size > VIDEO_MAX) return { error: VIDEO_TOO_BIG };
  const total = Math.max(1, Math.ceil(file.size / CHUNK));
  const upload = crypto.randomUUID();
  for (let i = 0; i < total; i++) {
    const buf = new Uint8Array(await file.slice(i * CHUNK, (i + 1) * CHUNK).arrayBuffer());
    let bin = "";
    for (let k = 0; k < buf.length; k += 0x8000) bin += String.fromCharCode(...buf.subarray(k, k + 0x8000));
    const r = await post({ upload, index: i, total, name: file.name || "Video.mp4", type: file.type, data: btoa(bin), mark });
    if (!r.ok) return { error: r.error };
    step((i + 1) / total);
    if (i === total - 1) return { id: r.d.file?.id };
  }
  return { error: "Das Hochladen hat nicht geklappt." };
}
