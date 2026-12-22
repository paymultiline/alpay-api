const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HOSTS = ["threads.net", "www.threads.net", "threads.com", "www.threads.com"];

const decode = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&amp;/g, "&");

// Foto profil memakai kode t51.2885-19 / t51.82787-19, jadi dibuang
const isMedia = (u) => /(cdninstagram\.com|fbcdn\.net)/.test(u) && !/\/t51\.[\d]+-19\//.test(u);

function parseEmbed(html) {
  const media = new Map();
  for (const m of html.matchAll(/<(video|source|img)\b[^>]*?\ssrc="([^"]+)"/gi)) {
    const url = decode(m[2]);
    if (!isMedia(url)) continue;
    media.set(url, { type: m[1].toLowerCase() === "img" ? "photo" : "video", url });
  }
  return [...media.values()];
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
  if (!input) return fail(400, "Parameter url wajib diisi: /threads/download?url=...");

  let match = null;
  try {
    const u = new URL(input);
    if (HOSTS.includes(u.hostname)) match = u.pathname.match(/^\/(@[\w.]+)\/post\/([\w-]+)/);
  } catch {}
  if (!match) return fail(400, "Gunakan link post: https://www.threads.com/@user/post/...");
  const [, username, code] = match;

  try {
    // Halaman embed bisa dibuka tanpa login
    const response = await fetch(`https://www.threads.com/${username}/post/${code}/embed`, {
      headers: { "user-agent": UA, "accept": "text/html", "accept-language": "en-US,en;q=0.9" },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) return fail(502, `Threads HTTP ${response.status}`);
    const html = await response.text();
    const media = parseEmbed(html);
    if (!media.length) {
      return res.status(404).json({ status: false, creator: "Alpay API", code: 404, input, result: null,
        error: "Foto atau video tidak ditemukan di post ini",
        debug: { url: response.url, panjang: html.length, judul: html.match(/<title[^>]*>([^<]{0,120})/i)?.[1] || null } });
    }

    return res.status(200).json({
      status: true,
      creator: "Alpay API",
      code: 200,
      input,
      result: [{ id: code, author: username.slice(1), total: media.length, media }]
    });
  } catch (err) {
    console.error(err);
    return fail(502, err?.message || String(err));
  }
}
