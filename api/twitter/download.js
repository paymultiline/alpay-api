const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HOSTS = ["twitter.com", "www.twitter.com", "mobile.twitter.com", "x.com", "www.x.com"];

const fail400 = (message, code) => Object.assign(new Error(message), { code });

// Endpoint publik yang dipakai untuk menampilkan tweet tersemat
async function getTweet(id) {
  const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  const res = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&token=${token}&lang=en`, {
    headers: { "user-agent": UA, "accept": "application/json" },
    signal: AbortSignal.timeout(15000)
  });
  if (res.status === 404) throw fail400("Tweet tidak ditemukan", 404);
  if (!res.ok) throw fail400(`Twitter HTTP ${res.status}`, 502);
  const data = await res.json();
  if (data.__typename === "TweetTombstone") throw fail400("Tweet dibatasi atau sudah dihapus", 404);
  return data;
}

function toMedia(m) {
  if (m.type === "photo") {
    return { type: "photo", url: `${m.media_url_https}?name=orig`, thumbnail: m.media_url_https };
  }
  const variants = (m.video_info?.variants || [])
    .filter((v) => v.content_type === "video/mp4")
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))
    .map((v) => ({
      quality: v.url.match(/\/(\d+x\d+)\//)?.[1] || "default",
      url: v.url
    }));
  return {
    type: m.type === "animated_gif" ? "gif" : "video",
    url: variants[0]?.url || null,
    thumbnail: m.media_url_https,
    variants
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
  if (!input) return fail(400, "Parameter url wajib diisi: /twitter/download?url=...");

  let id = null;
  try {
    const u = new URL(input);
    if (HOSTS.includes(u.hostname)) id = u.pathname.match(/\/status\/(\d+)/)?.[1];
  } catch {}
  if (!id) return fail(400, "Gunakan link tweet: https://x.com/user/status/...");

  try {
    const tweet = await getTweet(id);
    const media = (tweet.mediaDetails || []).map(toMedia);
    if (!media.length) return fail(404, "Tweet ini tidak punya foto atau video");

    return res.status(200).json({
      status: true,
      creator: "Alpay API",
      code: 200,
      input,
      result: [{
        id,
        text: tweet.text || "",
        author: { username: tweet.user?.screen_name, name: tweet.user?.name },
        total: media.length,
        media
      }]
    });
  } catch (err) {
    console.error(err);
    return fail(typeof err?.code === "number" ? err.code : 502, err?.message || String(err));
  }
}
