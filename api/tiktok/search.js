// Sumber pencarian: Rin API (apiii-xrina.my.id) oleh Rin imup
const SOURCE = "https://apiii-xrina.my.id/search/ttsearch";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  const q = String(req.query.q || "").trim().slice(0, 100);
  const count = Math.min(Math.max(parseInt(req.query.count, 10) || 20, 1), 30);
  const send = (code, body) =>
    res.status(code).json({ status: code === 200, creator: "Alpay API", code, input: q, ...body });

  if (!q) return send(400, { result: [], error: "Parameter q wajib diisi: /tiktok/search?q=..." });

  try {
    const response = await fetch(`${SOURCE}?${new URLSearchParams({ q, pages: String(count) })}`, {
      headers: { "user-agent": "AlpayAPI/1.0", "accept": "application/json" },
      signal: AbortSignal.timeout(45000)
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(json?.data)) {
      return send(502, { result: [], error: json?.message || json?.error || `Sumber HTTP ${response.status}` });
    }

    const result = json.data.slice(0, count).map((v) => ({
      id: v.id,
      type: v.video?.play ? "video" : "photo",
      title: v.description || "",
      author: v.author?.nickname || v.author?.username || null,
      duration: v.video?.duration || 0,
      thumbnail: v.video?.cover || null,
      // url = halaman TikTok; masukkan ke /tiktok/download untuk link unduhan
      url: v.url,
      video: v.video?.play || null,
      createdAt: v.createdAt || null,
      stats: {
        views: v.stats?.playCount || 0,
        likes: v.stats?.likeCount || 0,
        comments: v.stats?.commentCount || 0,
        shares: v.stats?.shareCount || 0
      }
    }));
    return send(200, { total: result.length, result });
  } catch (err) {
    console.error(err);
    return send(502, { result: [], error: err?.message || String(err) });
  }
}

