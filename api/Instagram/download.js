// Diadaptasi dari "InstaDLP Downloader" oleh Rin imup
// https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m
const BASE = "https://instadlp.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HOSTS = ["instagram.com", "www.instagram.com"];

function isInstagram(value) {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) && HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

const headers = (extra) => ({
  "User-Agent": UA,
  "Accept": "application/json, text/plain, */*",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  "Referer": BASE + "/",
  ...extra
});

// Ambil cookie dan token CSRF dari halaman utama
async function warmup() {
  const extra = {};
  try {
    const res = await fetch(BASE + "/", { headers: headers(), signal: AbortSignal.timeout(10000) });
    const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    if (cookie) extra["Cookie"] = cookie;
    const html = await res.text();
    const m = html.match(/csrf[_-]?token["']?\s*(?:content=|[:=])\s*["']([^"']{6,120})["']/i);
    if (m) extra["X-CSRF-Token"] = m[1];
  } catch {}
  return extra;
}

function toDownloads(data, input) {
  const items = Array.isArray(data.items) ? data.items : [];
  return items.map((it, i) => {
    const kind = String(it.kind || it.type || "").toLowerCase();
    const index = typeof it.index === "number" ? it.index : i;
    return {
      type: kind.includes("image") || kind.includes("photo") ? "image" : "video",
      url: `${BASE}/api/download?url=${encodeURIComponent(input)}&index=${index}`,
      direct: it.url || it.downloadUrl || it.videoUrl || it.imageUrl || it.src || null,
      quality: it.quality || it.resolution || null
    };
  });
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();

  const input = String(req.query.url || "").trim();
  const fail = (code, error) =>
    res.status(code).json({ status: false, creator: "Alpay API", code, input, result: null, error });

  if (req.method !== "GET") return fail(405, "Gunakan method GET");
  if (!input) return fail(400, "Parameter url wajib diisi: /instagram/download?url=...");
  if (!isInstagram(input)) return fail(400, "Bukan URL Instagram yang valid");

  try {
    const session = await warmup();
    const response = await fetch(`${BASE}/api/info?url=${encodeURIComponent(input)}`, {
      headers: headers(session),
      signal: AbortSignal.timeout(25000)
    });
    const text = await response.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return fail(502, `instadlp bukan JSON (HTTP ${response.status})`);
    }
    if (!response.ok) {
      return fail(502, `instadlp gagal (HTTP ${response.status}): ${text.slice(0, 200)}`);
    }

    const data = json.data && typeof json.data === "object" ? json.data : json;
    const downloads = toDownloads(data, input);
    if (!downloads.length) return fail(404, `Media tidak ditemukan: ${text.slice(0, 200)}`);

    return res.status(200).json({
      status: true,
      creator: "Alpay API",
      code: 200,
      input,
      result: [{
        title: data.title || "",
        caption: data.caption || data.description || "",
        total: downloads.length,
        downloads
      }]
    });
  } catch (err) {
    console.error(err);
    return fail(502, err?.message || String(err));
  }
}
