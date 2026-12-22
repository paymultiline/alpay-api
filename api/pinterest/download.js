const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const isPinHost = (h) => h === "pin.it" || /(^|\.)pinterest\.(com|co\.[a-z]{2}|[a-z]{2}|com\.[a-z]{2})$/.test(h);
const isCdnHost = (h) => /^(i|v|v1|v2)\.pinimg\.com$/.test(h);

const get = (url, opts = {}) =>
  fetch(url, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000), ...opts });

const clean = (s) => s.replace(/\\u002F/gi, "/").replace(/\\\//g, "/").replace(/&amp;/g, "&");

function meta(html, name) {
  const tag = (html.match(/<meta\b[^>]*>/gi) || []).find((t) => t.includes(`"${name}"`));
  const value = tag?.match(/content="([^"]*)"/i)?.[1];
  return value ? clean(value) : null;
}

// Dari URL HLS, coba cari versi MP4-nya
async function findMp4(m3u8) {
  if (!m3u8.includes("/hls/")) return null;
  for (const q of ["720p", "expMp4"]) {
    const candidate = m3u8.replace("/hls/", `/${q}/`).replace(/(_[a-z0-9]+)?\.m3u8$/i, ".mp4");
    try {
      const r = await get(candidate, { method: "HEAD" });
      if (r.ok) return candidate;
    } catch {}
  }
  return null;
}

async function videoResult(url) {
  if (url.includes(".m3u8")) {
    return { type: "video", url: await findMp4(url), hls: url };
  }
  return { type: "video", url, hls: null };
}

async function extract(input) {
  const u = new URL(input);

  if (isCdnHost(u.hostname)) {
    return /\.(mp4|m3u8)$/i.test(u.pathname) ? videoResult(input) : { type: "photo", url: input };
  }

  const res = await get(input);
  if (!res.ok) throw Object.assign(new Error(`Pinterest HTTP ${res.status}`), { code: 502 });
  if (!isPinHost(new URL(res.url || input).hostname)) {
    throw Object.assign(new Error("Link mengarah ke luar Pinterest"), { code: 400 });
  }
  const html = await res.text();
  const title = meta(html, "og:title") || "";

  let video = meta(html, "og:video") || meta(html, "og:video:secure_url");
  if (!video && html.includes("VideoObject")) {
    const m = clean(html).match(/https:\/\/v\d*\.pinimg\.com\/videos\/[^"'\s\\]+?\.(mp4|m3u8)/i);
    video = m?.[0] || null;
  }
  if (video) return { title, ...(await videoResult(video)), thumbnail: meta(html, "og:image") };

  const image = meta(html, "og:image");
  if (!image) throw Object.assign(new Error("Media tidak ditemukan"), { code: 404 });

  // Coba ukuran asli, kalau tidak ada pakai yang tersedia
  let original = image.replace(/\/\d+x\d*(_[A-Z]+)?\//, "/originals/");
  try {
    if (!(await get(original, { method: "HEAD" })).ok) original = image;
  } catch {
    original = image;
  }
  return { title, type: "photo", url: original, thumbnail: image };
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
  if (!input) return fail(400, "Parameter url wajib diisi: /pinterest/download?url=...");

  let host = "";
  try {
    const u = new URL(input);
    if (u.protocol === "https:") host = u.hostname;
  } catch {}
  if (!isPinHost(host) && !isCdnHost(host)) return fail(400, "Bukan URL Pinterest yang valid (https)");

  try {
    const item = await extract(input);
    return res.status(200).json({ status: true, creator: "Alpay API", code: 200, input, result: [item] });
  } catch (err) {
    console.error(err);
    return fail(typeof err?.code === "number" && err.code >= 400 ? err.code : 502, err?.message || String(err));
  }
}
