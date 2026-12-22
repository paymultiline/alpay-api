const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const isFacebook = (h) => h === "fb.watch" || h === "fb.com" || /(^|\.)facebook\.com$/.test(h);

async function getPage(url) {
  const res = await fetch(url, {
    headers: {
      "user-agent": UA,
      "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.9",
      "sec-fetch-mode": "navigate",
      "sec-fetch-dest": "document",
      "sec-fetch-site": "none",
      "upgrade-insecure-requests": "1"
    },
    signal: AbortSignal.timeout(15000)
  });
  if (!isFacebook(new URL(res.url || url).hostname)) throw new Error("Link mengarah ke luar Facebook");
  return { url: res.url || url, html: await res.text() };
}

const decodeHtml = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&quot;/g, '"').replace(/&amp;/g, "&");

// Nilai di dalam JSON halaman masih ter-escape (\/ dan \u0025)
function jsonValue(html, keys) {
  for (const key of keys) {
    const m = html.match(new RegExp(`"?\\b${key}"?\\s*:\\s*"((?:[^"\\\\]|\\\\.)+)"`));
    if (!m) continue;
    try {
      return JSON.parse(`"${m[1]}"`);
    } catch {}
  }
  return null;
}

function meta(html, name) {
  const tag = (html.match(/<meta\b[^>]*>/gi) || []).find((t) => t.includes(`"${name}"`));
  const value = tag?.match(/content="([^"]*)"/i)?.[1];
  return value ? decodeHtml(value) : null;
}

function parse(html) {
  const hd = jsonValue(html, ["browser_native_hd_url", "playable_url_quality_hd", "hd_src_no_ratelimit", "hd_src"]);
  const sd = jsonValue(html, ["browser_native_sd_url", "playable_url", "sd_src_no_ratelimit", "sd_src"]) || meta(html, "og:video");
  const title = meta(html, "og:title") || "";
  const thumbnail = meta(html, "og:image");

  const videos = [
    hd && { quality: "hd", url: hd },
    sd && { quality: "sd", url: sd }
  ].filter(Boolean);

  return { title, thumbnail, videos };
}

async function extract(input) {
  const page = await getPage(input);
  let data = parse(page.html);

  // Cadangan: halaman embed video, sering terbuka tanpa login
  if (!data.videos.length) {
    try {
      const embed = await getPage(`https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(page.url)}`);
      const alt = parse(embed.html);
      if (alt.videos.length) data = { ...data, videos: alt.videos };
    } catch {}
  }

  const { title, thumbnail, videos } = data;
  if (videos.length) return { title, type: "video", thumbnail, video: videos };

  // Jangan anggap link video sebagai foto kalau videonya gagal diambil
  const looksVideo = /\/(videos?|reel|watch)\b|\/share\/[vr]\/|fb\.watch/i.test(input + " " + page.url);
  if (!looksVideo && thumbnail) return { title, type: "photo", url: thumbnail, thumbnail };

  throw Object.assign(new Error("Media tidak ditemukan. Post mungkin privat atau Facebook meminta login."), { code: 404 });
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
  if (!input) return fail(400, "Parameter url wajib diisi: /facebook/download?url=...");

  let valid = false;
  try {
    const u = new URL(input);
    valid = u.protocol === "https:" && isFacebook(u.hostname);
  } catch {}
  if (!valid) return fail(400, "Bukan URL Facebook yang valid (https)");

  try {
    const item = await extract(input);
    return res.status(200).json({ status: true, creator: "Alpay API", code: 200, input, result: [item] });
  } catch (err) {
    console.error(err);
    return fail(typeof err?.code === "number" ? err.code : 502, err?.message || String(err));
  }
}
