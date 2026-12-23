const BASE = "https://id.pinterest.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0";

async function getCookies() {
  const res = await fetch(BASE + "/", {
    headers: { "user-agent": UA, "accept": "text/html", "accept-language": "en-US,en;q=0.9" },
    signal: AbortSignal.timeout(15000)
  });
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

async function search(q, count) {
  const sourceUrl = "/search/pins/?q=" + encodeURIComponent(q) + "&rs=typed";
  const data = JSON.stringify({
    options: {
      query: q, scope: "pins", rs: "typed", source_url: sourceUrl,
      page_size: count, redux_normalize_feed: true, appliedProductFilters: "---"
    },
    context: {}
  });
  const params = new URLSearchParams({ source_url: sourceUrl, data, _: String(Date.now()) });
  const res = await fetch(`${BASE}/resource/BaseSearchResource/get/?${params}`, {
    headers: {
      "user-agent": UA,
      "accept": "application/json, text/javascript, */*; q=0.01",
      "accept-language": "en-US,en;q=0.9",
      "referer": BASE + "/",
      "x-requested-with": "XMLHttpRequest",
      "x-app-version": "8048c97",
      "x-pinterest-appstate": "active",
      "x-pinterest-source-url": "/",
      "x-pinterest-pws-handler": "www/index.js",
      "cookie": await getCookies()
    },
    signal: AbortSignal.timeout(20000)
  });
  const json = await res.json().catch(() => null);
  const pins = json?.resource_response?.data?.results;
  if (!res.ok || !Array.isArray(pins)) throw new Error(`Pinterest HTTP ${res.status}`);

  return pins.filter((p) => p?.id && p.images).slice(0, count).map((p) => {
    const videos = Object.values(p.videos?.video_list || {});
    const mp4 = videos.find((v) => /\.mp4($|\?)/i.test(v.url));
    return {
      id: p.id,
      type: videos.length ? "video" : "photo",
      title: p.grid_title || p.title || "",
      description: (p.description || "").trim(),
      image: p.images.orig?.url || null,
      video: mp4?.url || videos[0]?.url || null,
      // Masukkan url ini ke /pinterest/download
      url: `https://www.pinterest.com/pin/${p.id}/`,
      author: p.pinner?.full_name || p.pinner?.username || null,
      likes: p.reaction_counts?.["1"] || 0,
      createdAt: p.created_at || null
    };
  });
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  const q = String(req.query.q || "").trim().slice(0, 100);
  const count = Math.min(Math.max(parseInt(req.query.count, 10) || 20, 1), 30);
  const send = (code, body) =>
    res.status(code).json({ status: code === 200, creator: "Alpay API", code, input: q, ...body });

  if (!q) return send(400, { result: [], error: "Parameter q wajib diisi: /pinterest/search?q=..." });

  try {
    const result = await search(q, count);
    return send(200, { total: result.length, result });
  } catch (err) {
    console.error(err);
    return send(502, { result: [], error: err?.message || String(err) });
  }
}
