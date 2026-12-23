const BASE = "https://www.tikwm.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0";

const abs = (u) => (u ? new URL(u, BASE).href : null);

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");

  const q = String(req.query.q || "").trim().slice(0, 100);
  const count = Math.min(Math.max(parseInt(req.query.count, 10) || 12, 1), 30);
  const cursor = Math.max(parseInt(req.query.cursor, 10) || 0, 0);
  const send = (code, body) =>
    res.status(code).json({ status: code === 200, creator: "Alpay API", code, input: q, ...body });

  if (!q) return send(400, { result: [], error: "Parameter q wajib diisi: /tiktok/search?q=..." });

  try {
    const params = new URLSearchParams({ keywords: q, count: String(count), cursor: String(cursor), web: "1", hd: "1" });
    const mobile = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.86 Mobile Safari/537.36";
    // Dua cara permintaan: kalau yang pertama ditolak (403), coba yang kedua
    const attempts = [
      () => fetch(`${BASE}/api/feed/search`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": mobile },
        body: params,
        signal: AbortSignal.timeout(20000)
      }),
      () => fetch(`${BASE}/api/feed/search?${params}`, {
        headers: { "Accept": "application/json", "User-Agent": UA, "Referer": BASE + "/" },
        signal: AbortSignal.timeout(20000)
      })
    ];
    let response;
    for (const attempt of attempts) {
      response = await attempt();
      if (response.status !== 403) break;
    }
    const json = await response.json().catch(() => null);
    if (!response.ok || json?.code !== 0) {
      return send(502, { result: [], error: json?.msg || `tikwm HTTP ${response.status}` });
    }

    const result = (json.data?.videos || []).map((v) => ({
      id: v.video_id || v.id || null,
      title: v.title || "",
      author: v.author?.nickname || v.author?.unique_id || null,
      duration: v.duration || 0,
      thumbnail: abs(v.cover),
      video: abs(v.play),
      watermark: abs(v.wmplay),
      audio: abs(v.music),
      stats: {
        views: v.play_count || 0,
        likes: v.digg_count || 0,
        comments: v.comment_count || 0,
        shares: v.share_count || 0,
        downloads: v.download_count || 0
      }
    }));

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
