const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";

const SITES = {
  video: { base: "https://www.youtube.com", clientName: "WEB", id: "1" },
  music: { base: "https://music.youtube.com", clientName: "WEB_REMIX", id: "67" }
};

const text = (o) => o?.simpleText || o?.runs?.map((r) => r.text || "").join("") || o?.content || null;
const thumb = (list) => list?.at(-1)?.url || null;

// Versi client dan visitorData diambil dari halaman utama
async function session(site) {
  const res = await fetch(site.base + "/", {
    headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" },
    signal: AbortSignal.timeout(15000)
  });
  const html = await res.text();
  const version = html.match(/"INNERTUBE_CONTEXT_CLIENT_VERSION":"([^"]+)"/)?.[1];
  const visitor = html.match(/"VISITOR_DATA":"([^"]+)"/)?.[1] || html.match(/"visitorData":"([^"]+)"/)?.[1] || "";
  if (!version) throw new Error(`Konfigurasi YouTube tidak ditemukan (HTTP ${res.status})`);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return { version, visitor, cookie };
}

async function innertube(site, query) {
  const s = await session(site);
  const res = await fetch(`${site.base}/youtubei/v1/search?prettyPrint=false`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "accept-language": "en-US,en;q=0.9",
      "origin": site.base,
      "referer": site.base + "/",
      "user-agent": UA,
      "x-youtube-client-name": site.id,
      "x-youtube-client-version": s.version,
      "x-goog-visitor-id": s.visitor,
      ...(s.cookie ? { cookie: s.cookie } : {})
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: site.clientName, clientVersion: s.version, visitorData: s.visitor,
          hl: "en", gl: "ID", timeZone: "Asia/Jakarta", utcOffsetMinutes: 420
        }
      },
      query
    }),
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`YouTube search HTTP ${res.status}`);
  return res.json();
}

function parseVideos(data) {
  const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const items = sections.flatMap((s) => s.itemSectionRenderer?.contents || []);
  return items.map((i) => i.videoRenderer).filter((v) => v?.videoId).map((v) => ({
    id: v.videoId,
    type: "video",
    title: text(v.title),
    channel: text(v.longBylineText) || text(v.ownerText),
    duration: v.lengthText?.simpleText || null,
    views: v.viewCountText?.simpleText || null,
    publishedTime: v.publishedTimeText?.simpleText || null,
    thumbnail: thumb(v.thumbnail?.thumbnails),
    url: `https://www.youtube.com/watch?v=${v.videoId}`
  }));
}

function parseMusic(data) {
  const sections = data?.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
  const items = sections
    .flatMap((s) => s.musicShelfRenderer?.contents || s.itemSectionRenderer?.contents || [])
    .map((e) => e.musicResponsiveListItemRenderer)
    .filter(Boolean);

  return items.map((item) => {
    const cols = (item.flexColumns || [])
      .map((c) => text(c.musicResponsiveListItemFlexColumnRenderer?.text))
      .filter(Boolean);
    const id = item.playlistItemData?.videoId
      || item.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId;
    if (!id) return null;
    const parts = (cols[1] || "").split(" • ");
    return {
      id,
      type: parts[0]?.toLowerCase() || "unknown",
      title: cols[0] || null,
      subtitle: cols.slice(1).join(" • "),
      thumbnail: thumb(item.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails),
      url: `https://music.youtube.com/watch?v=${id}`
    };
  }).filter(Boolean);
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  const q = String(req.query.q || "").trim().slice(0, 100);
  const type = req.query.type === "music" ? "music" : "video";
  const count = Math.min(Math.max(parseInt(req.query.count, 10) || 20, 1), 30);
  const send = (code, body) =>
    res.status(code).json({ status: code === 200, creator: "Alpay API", code, input: q, ...body });

  if (!q) return send(400, { result: [], error: "Parameter q wajib diisi: /youtube/search?q=..." });

  try {
    const data = await innertube(SITES[type], q);
    const result = (type === "music" ? parseMusic : parseVideos)(data).slice(0, count);
    return send(200, { type, total: result.length, result });
  } catch (err) {
    console.error(err);
    return send(502, { result: [], error: err?.message || String(err) });
  }
}
