const BASE = "https://www.tikwm.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0";

const abs = (u) => (u ? new URL(u, BASE).href : null);

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");

  const q = String(req.query.q || "").trim().slice(0, 100);
  const count = Math.min(Math.max(parseInt(req.query.count, 10) || 20, 1), 30);
  const cursor = Math.max(parseInt(req.query.cursor, 10) || 0, 0);
  const send = (code, body) =>
    res.status(code).json({ status: code === 200, creator: "Alpay API", code, input: q, ...body });

  if (!q) return send(400, { result: [], error: "Parameter q wajib diisi: /tiktok/search?q=..." });

  try {
    const response = await fetch(`${BASE}/api/feed/search`, {
      method: "POST",
      headers: {
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "User-Agent": UA,
        "X-Requested-With": "XMLHttpRequest",
        "Origin": BASE,
        "Referer": BASE + "/"
      },
      body: new URLSearchParams({
        keywords: q,
        count: String(count),
        cursor: String(cursor),
        web: "1",
        hd: "1"
      }),
      signal: AbortSignal.timeout(20000)
    });

    const json = await response.json().catch(() => null);
    if (!response.ok || json?.code !== 0) {
      return send(502, { result: [], error: json?.msg || `tikwm HTTP ${response.status}` });
    }

    const result = (json.data?.videos || []).map((v) => {
      const images = Array.isArray(v.images) ? v.images.map(abs).filter(Boolean) : null;
      const isPhoto = Boolean(images && images.length);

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
        // video post
        video: isPhoto ? null : abs(v.play),
        watermark: isPhoto ? null : abs(v.wmplay),
        // photo post (slideshow)
        images: images || [],
        audio: abs(v.music),
        stats: {
          views: v.play_count || 0,
          likes: v.digg_count || 0,
          comments: v.comment_count || 0,
          shares: v.share_count || 0,
          downloads: v.download_count || 0
        }
      };
    });

    return send(200, {
      total: result.length,
      cursor: json.data?.cursor ?? null,
      has_more: Boolean(json.data?.hasMore),
      result
    });
  } catch (err) {
    console.error(err);
    return send(502, { result: [], error: err?.message || String(err) });
  }
}