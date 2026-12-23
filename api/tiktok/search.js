const TIKSAVE_URL = process.env.TIKSAVE_API_URL || "";
const TIKSAVE_KEY = process.env.TIKSAVE_API_KEY || "";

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

  if (!TIKSAVE_URL) {
    return send(500, {
      result: [],
      error: "TIKSAVE_API_URL belum di-set di Fly.io secrets"
    });
  }

  try {
    const url = new URL(TIKSAVE_URL);
    url.searchParams.set("q", q);
    url.searchParams.set("count", String(count));
    url.searchParams.set("cursor", String(cursor));

    const headers = { Accept: "application/json" };
    if (TIKSAVE_KEY) headers["Authorization"] = `Bearer ${TIKSAVE_KEY}`;

    const response = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(20000)
    });

    const json = await response.json().catch(() => null);

    if (!response.ok || !json) {
      return send(502, {
        result: [],
        error: json?.error || json?.message || `HTTP ${response.status}`
      });
    }

    const raw = Array.isArray(json)
      ? json
      : json.data || json.result || json.videos || [];

    const result = raw.slice(0, count).map((v) => {
      const images = Array.isArray(v.images) ? v.images.filter(Boolean) : [];
      const isPhoto = images.length > 0;

      return {
        id: v.id || v.video_id || null,
        type: isPhoto ? "photo" : "video",
        title: v.title || v.desc || "",
        author: {
          nickname: v.author?.nickname || v.author || null,
          unique_id: v.author?.unique_id || v.unique_id || null,
          avatar: v.author?.avatar || null
        },
        duration: v.duration || 0,
        thumbnail: v.cover || v.thumbnail || null,
        video: isPhoto ? null : (v.play || v.video || null),
        watermark: isPhoto ? null : (v.wmplay || null),
        images: isPhoto ? images : [],
        audio: v.music || v.audio || null,
        stats: {
          views: v.play_count ?? v.views ?? 0,
          likes: v.digg_count ?? v.likes ?? 0,
          comments: v.comment_count ?? v.comments ?? 0,
          shares: v.share_count ?? v.shares ?? 0
        }
      };
    });

    return send(200, {
      total: result.length,
      cursor: cursor + result.length,
      has_more: raw.length >= count,
      result
    });
  } catch (err) {
    return send(502, {
      result: [],
      error: err?.message || String(err)
    });
  }
}