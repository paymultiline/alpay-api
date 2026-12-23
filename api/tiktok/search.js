const BASE = "https://www.tikwm.com";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36";

const abs = (u) => (u ? new URL(u, BASE).href : null);

// Proxy opsional: hanya dimuat kalau PROXY_URL di-set
let dispatcher;
if (process.env.PROXY_URL) {
  try {
    const { ProxyAgent } = await import("undici");
    dispatcher = new ProxyAgent(process.env.PROXY_URL);
  } catch (e) {
    console.warn("ProxyAgent gagal dimuat, lanjut tanpa proxy:", e.message);
  }
}

const BROWSER_HEADERS = {
  "Accept": "application/json, text/javascript, */*; q=0.01",
  "Accept-Language": "en-US,en;q=0.9",
  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
  "User-Agent": UA,
  "Sec-Fetch-Dest": "empty",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Site": "same-origin",
  "X-Requested-With": "XMLHttpRequest",
  "Origin": BASE,
  "Referer": BASE + "/",
  ...(process.env.TIKWM_COOKIE ? { Cookie: process.env.TIKWM_COOKIE } : {})
};

function mapItem(v) {
  const images = Array.isArray(v.images) ? v.images.map(abs).filter(Boolean) : [];
  const isPhoto = images.length > 0;

  return {
    id: v.video_id || v.id || null,
    type: isPhoto ? "photo" : "video",
    title: v.title || "",
    author: {
      nickname: v.author?.nickname || null,
      unique_id: v.author?.unique_id || null,
      avatar: abs(v.author?.avatar)
    },
    duration: v.duration || 0,
    thumbnail: abs(v.cover || v.origin_cover),
    video: isPhoto ? null : abs(v.play),
    watermark: isPhoto ? null : abs(v.wmplay),
    images: isPhoto ? images : [],
    audio: abs(v.music),
    stats: {
      views: v.play_count || 0,
      likes: v.digg_count || 0,
      comments: v.comment_count || 0,
      shares: v.share_count || 0,
      downloads: v.download_count || 0
    }
  };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");

  const q = String(req.query.q || "").trim().slice(0, 100);
  const count = Math.min(Math.max(parseInt(req.query.count, 10) || 20, 1), 30);
  const cursor = Math.max(parseInt(req.query.cursor, 10) || 0, 0);

  const send = (code, body) =>
    res.status(code).json({
      status: code === 200,
      creator: "Alpay API",
      code,
      input: q,
      ...body
    });

  if (!q) {
    return send(400, {
      result: [],
      error: "Parameter q wajib diisi: /tiktok/search?q=..."
    });
  }

  try {
    const opts = {
      method: "POST",
      headers: BROWSER_HEADERS,
      body: new URLSearchParams({
        keywords: q,
        count: String(count),
        cursor: String(cursor),
        web: "1",
        hd: "1"
      }),
      signal: AbortSignal.timeout(20000)
    };
    if (dispatcher) opts.dispatcher = dispatcher;

    const response = await fetch(`${BASE}/api/feed/search`, opts);
    const json = await response.json().catch(() => null);

    if (!response.ok || json?.code !== 0) {
      const hint =
        response.status === 403
          ? "TikWM menolak IP server ini. Set PROXY_URL di Fly.io secrets."
          : json?.msg || null;

      return send(502, {
        result: [],
        error: hint || `tikwm HTTP ${response.status}`
      });
    }

    const result = (json.data?.videos || []).map(mapItem);

    return send(200, {
      total: result.length,
      cursor: json.data?.cursor ?? null,
      has_more: Boolean(json.data?.hasMore),
      result
    });
  } catch (err) {
    console.error(err);
    return send(502, {
      result: [],
      error: err?.message || String(err)
    });
  }
}