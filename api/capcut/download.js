const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const isCapCut = (h) => /(^|\.)capcut\.(com|net)$/.test(h);

const decodeHtml = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&quot;/g, '"').replace(/&amp;/g, "&");

function meta(html, name) {
  const tag = (html.match(/<meta\b[^>]*>/gi) || []).find((t) => t.includes(`"${name}"`));
  const value = tag?.match(/content="([^"]*)"/i)?.[1];
  return value ? decodeHtml(value) : null;
}

// Nilai URL di dalam JSON halaman, masih ter-escape (\u002F, \/)
function jsonUrl(html, keys) {
  for (const key of keys) {
    const m = html.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)+)"`));
    if (!m) continue;
    try {
      const value = JSON.parse(`"${m[1]}"`);
      if (value.startsWith("https://")) return value;
    } catch {}
  }
  return null;
}

async function extract(input) {
  const res = await fetch(input, {
    headers: { "user-agent": UA, "accept": "text/html", "accept-language": "en-US,en;q=0.9" },
    signal: AbortSignal.timeout(15000)
  });
  if (!isCapCut(new URL(res.url || input).hostname)) {
    throw Object.assign(new Error("Link mengarah ke luar CapCut"), { code: 400 });
  }
  if (!res.ok) throw new Error(`CapCut HTTP ${res.status}`);
  const html = await res.text();

  const tag = html.match(/<video\b[^>]*\ssrc="([^"]+)"/i)?.[1];
  const video = jsonUrl(html, ["contentUrl", "videoUrl", "video_url"])
    || meta(html, "og:video")
    || (tag ? decodeHtml(tag) : null);
  if (!video) throw Object.assign(new Error("Video tidak ditemukan di halaman CapCut"), { code: 404 });

  return {
    title: meta(html, "og:title") || "",
    type: "video",
    thumbnail: meta(html, "og:image") || jsonUrl(html, ["coverUrl", "cover_url"]),
    video
  };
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
  if (!input) return fail(400, "Parameter url wajib diisi: /capcut/download?url=...");

  let valid = false;
  try {
    const u = new URL(input);
    valid = u.protocol === "https:" && isCapCut(u.hostname);
  } catch {}
  if (!valid) return fail(400, "Bukan URL CapCut yang valid (https)");

  try {
    const item = await extract(input);
    return res.status(200).json({ status: true, creator: "Alpay API", code: 200, input, result: [item] });
  } catch (err) {
    console.error(err);
    return fail(typeof err?.code === "number" ? err.code : 502, err?.message || String(err));
  }
}
