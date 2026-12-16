import { prepare } from "@/components/ChatFiles";

/** Anhang am Objekt hochladen, in Stücken bis 25 MB (wie SiteFiles.swift). Neue Anhänge sieht erst nur die Leitung. */
const CHUNK = 3 * 1024 * 1024;
export const MAX_SITE_FILE = 25 * 1024 * 1024;

const base64 = (b: Blob) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = () => no(r.error);
    r.readAsDataURL(b);
  });

/** Wirft mit dem Text des Servers, wenn etwas nicht geht. */
export async function uploadSiteFile(raw: File, siteName: string, visibility: "lead" | "team"): Promise<void> {
  const f = await prepare(raw);
  if (f.size > MAX_SITE_FILE) throw new Error(`„${raw.name}" ist zu groß, höchstens 25 MB.`);
  const total = Math.max(1, Math.ceil(f.size / CHUNK));
  const upload = crypto.randomUUID();
  for (let index = 0; index < total; index++) {
    const data = await base64(f.slice(index * CHUNK, (index + 1) * CHUNK));
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ upload, index, total, fileName: f.name, type: f.type || "application/octet-stream", data, siteName, visibility }),
    }).catch(() => null);
    if (!res?.ok) throw new Error(((await res?.json().catch(() => null)) as { error?: string } | null)?.error || `„${raw.name}" ließ sich nicht hochladen.`);
  }
}
