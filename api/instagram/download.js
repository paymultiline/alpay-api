const SITE = "https://saveig.in/";
const API = SITE + "wp-json/visolix/api/download";
const UA = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.86 Mobile Safari/537.36";
const HOSTS = ["instagram.com", "www.instagram.com"];

function isInstagram(value) {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) && HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

// Nonce WordPress kedaluwarsa, jadi coba ambil yang baru dari halaman situs.
// ASUMSI: nonce tertulis di HTML sebagai "nonce":"..." ; kalau tidak ketemu pakai cadangan.
async function getNonce() {
  try {
    const res = await fetch(SITE, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10000) });
    const html = await res.text();
    const m = html.match(/nonce["']?\s*[:=]\s*["']([a-f0-9]{10})["']/i);
    if (m) return m[1];
  } catch {}
  return process.env.SAVEIG_NONCE || "66b14bdf91";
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
    const response = await fetch(API, {
      method: "POST",
      headers: {
        "accept": "*/*",
        "content-type": "application/json",
        "origin": "https://saveig.in",
        "referer": SITE,
        "user-agent": UA,
        "x-visolix-nonce": await getNonce()
      },
      body: JSON.stringify({ url: input, format: "", captcha_response: null }),
      signal: AbortSignal.timeout(20000)
    });
    const text = await response.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return fail(502, `saveig bukan JSON (HTTP ${response.status})`);
    }
    if (!response.ok || !json.status || typeof json.data !== "string") {
      return fail(502, `saveig gagal (HTTP ${response.status}): ${json.message || text.slice(0, 200)}`);
    }

    const links = [...json.data.matchAll(/href="([^"]*dl\.php\?id=[^"]+)"/g)]
      .map((m) => new URL(m[1].replace(/&amp;/g, "&"), SITE).href);
    const result = [...new Set(links)];
    if (!result.length) return fail(404, "Media tidak ditemukan");

    return res.status(200).json({
      status: true,
      creator: "Alpay API",
      code: 200,
      input,
      total: result.length,
      result
    });
  } catch (err) {
    console.error(err);
    return fail(502, err?.message || String(err));
  }
}
