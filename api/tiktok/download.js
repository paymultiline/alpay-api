const HOSTS = ["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vt.tiktok.com", "vm.tiktok.com"];
const UA = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.86 Mobile Safari/537.36";

function isTikTok(value) {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) && HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

// tikwm kadang mengembalikan path relatif
const abs = (u) => (u ? new URL(u, "https://www.tikwm.com").href : null);

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();

  const input = String(req.query.url || "").trim();
  const fail = (code, error) =>
    res.status(code).json({ status: false, creator: "Alpay API", code, input, result: null, error });

  if (req.method !== "GET") return fail(405, "Gunakan method GET");
  if (!input) return fail(400, "Parameter url wajib diisi: /tiktok/download?url=...");
  if (!isTikTok(input)) return fail(400, "Bukan URL TikTok yang valid");

  try {
    const response = await fetch("https://www.tikwm.com/api/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
      body: new URLSearchParams({ url: input, hd: "1" }),
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) return fail(502, `tikwm HTTP ${response.status}`);
    const json = await response.json();
    const d = json.data;
    if (json.code !== 0 || !d) return fail(400, json.msg || "Gagal mengambil data");

    const images = (d.images || []).map(abs);
    const isPhoto = images.length > 0;

    return res.status(200).json({
      status: true,
      creator: "Alpay API",
      code: 200,
      input,
      result: [{
        id: d.id,
        type: isPhoto ? "photo" : "video",
        title: d.title,
        duration: d.duration,
        thumbnail: abs(d.cover),
        author: {
          username: d.author?.unique_id,
          nickname: d.author?.nickname,
          avatar: abs(d.author?.avatar)
        },
        stats: {
          views: d.play_count,
          likes: d.digg_count,
          comments: d.comment_count,
          shares: d.share_count
        },
        video: isPhoto ? [] : [
          { quality: "hd", url: abs(d.hdplay) },
          { quality: "sd", url: abs(d.play) },
          { quality: "watermark", url: abs(d.wmplay) }
        ].filter((v) => v.url),
        images,
        audio: abs(d.music)
      }]
    });
  } catch (err) {
    console.error(err);
    return fail(502, err?.message || String(err));
  }
}
