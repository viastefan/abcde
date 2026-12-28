/**
 * Attrappe von Vercel Blob für Tests: ein öffentlicher und ein privater Store im Speicher.
 *   node scripts/blob-attrappe.mjs 4599                                   startet den Server
 *   BLOB_ATTRAPPE=http://127.0.0.1:4599 node --import ./scripts/blob-attrappe.mjs …   lenkt den Blob-Baustein dorthin
 * Schlüssel: vercel_blob_rw_altstore_x (öffentlich), vercel_blob_rw_neustore_x (privat).
 * Annahme wie bei jedem Webserver: der Pfad in der Adresse wird genau einmal dekodiert. Ersetzt keinen Lauf gegen echte Stores.
 */
import http from "node:http";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const ACCESS = { altstore: "public", neustore: "private" };

if (process.env.BLOB_ATTRAPPE) {
  const to = new URL(process.env.BLOB_ATTRAPPE);
  process.env.VERCEL_BLOB_API_URL = `${to.origin}/__api`;
  const { Agent, setGlobalDispatcher } = createRequire(import.meta.url)("undici");
  setGlobalDispatcher(new (class extends Agent {
    dispatch(o, h) {
      const host = new URL(String(o.origin)).host;
      return host.endsWith(".blob.vercel-storage.com") ? super.dispatch({ ...o, origin: to.origin, path: `/__file/${host}${o.path}` }, h) : super.dispatch(o, h);
    }
  })());
} else if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const stores = { altstore: new Map(), neustore: new Map() };
  let tick = Date.now();
  const enc = (p) => p.split("/").map((s) => encodeURIComponent(s).replaceAll("%40", "@")).join("/");
  const shape = (id, p, b) => { const url = `https://${id}.${ACCESS[id]}.blob.vercel-storage.com/${enc(p)}`; return { url, downloadUrl: `${url}?download=1`, pathname: p, size: b.data.length, uploadedAt: new Date(b.at).toISOString(), etag: `"${b.at}"`, contentType: b.type, contentDisposition: "inline" }; };
  http.createServer(async (req, res) => {
    const parts = [];
    for await (const c of req) parts.push(c);
    const body = Buffer.concat(parts), url = new URL(req.url, "http://x");
    const say = (code, value) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(value)); };
    const id = (req.headers.authorization || "").replace("Bearer ", "").split("_")[3];
    if (url.pathname.startsWith("/__file/")) {
      const [, , host, ...rest] = url.pathname.split("/");
      const [store, access] = host.split(".");
      const hit = access === ACCESS[store] && stores[store]?.get(decodeURIComponent(rest.join("/")));
      if (access === "private" && id !== store) return say(403, { error: "forbidden" });
      if (!hit) return say(404, { error: "not found" });
      res.writeHead(200, { "content-type": hit.type, "content-length": hit.data.length });
      return res.end(hit.data);
    }
    const store = stores[id];
    if (!store) return say(403, { error: { code: "forbidden", message: "Access denied" } });
    if (req.method === "PUT") {
      if (req.headers["x-vercel-blob-access"] !== ACCESS[id]) return say(400, { error: { code: "bad_request", message: `Cannot use ${req.headers["x-vercel-blob-access"]} access on a ${ACCESS[id]} store` } });
      const p = url.searchParams.get("pathname");
      store.set(p, { data: body, type: req.headers["x-content-type"] || "application/octet-stream", at: (tick = Math.max(tick + 1, Date.now())) });
      return say(200, shape(id, p, store.get(p)));
    }
    if (url.pathname.endsWith("/delete")) {
      for (const u of JSON.parse(body).urls) store.delete(decodeURIComponent(new URL(u).pathname.slice(1)));
      return say(200, null);
    }
    const names = [...store.keys()].filter((p) => p.startsWith(url.searchParams.get("prefix") || "")).sort();
    const from = Number(url.searchParams.get("cursor") || 0), upto = from + Number(url.searchParams.get("limit") || 1000);
    say(200, { blobs: names.slice(from, upto).map((p) => shape(id, p, store.get(p))), hasMore: upto < names.length, cursor: upto < names.length ? String(upto) : undefined });
  }).listen(Number(process.argv[2] || 4599), "127.0.0.1", () => console.log("Blob-Attrappe läuft."));
}
