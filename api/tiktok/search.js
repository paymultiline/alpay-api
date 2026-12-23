// Pencarian langsung ke TikTok lewat Chromium: halaman TikTok sendiri yang membuat tanda tangan request
let browserPromise = null;
let busy = false;

async function getBrowser() {
  if (!browserPromise) {
    const { chromium } = await import("playwright");
    browserPromise = chromium.launch({
      args: ["--disable-dev-shm-usage", "--disable-blink-features=AutomationControlled"]
    }).then((b) => {
      b.on("disconnected", () => (browserPromise = null));
      return b;
    });
    browserPromise.catch(() => (browserPromise = null));
  }
  return browserPromise;
}

function toResult(v) {
  const username = v.author?.uniqueId || "";
  return {
    id: v.id,
    title: v.desc || "",
    author: v.author?.nickname || username,
    duration: v.video?.duration || 0,
    thumbnail: v.video?.cover || null,
    // Pakai link ini di /tiktok/download untuk mengambil videonya
    url: `https://www.tiktok.com/@${username}/video/${v.id}`,
    stats: {
      views: v.stats?.playCount || 0,
      likes: v.stats?.diggCount || 0,
      comments: v.stats?.commentCount || 0,
      shares: v.stats?.shareCount || 0
    }
  };
}

async function search(q, count) {
  const browser = await getBrowser();
  const context = await browser.newContext({
    userAgent: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36`,
    viewport: { width: 1280, height: 800 },
    locale: "id-ID"
  });
  try {
    const page = await context.newPage();
    // Kumpulkan hasil dari setiap respons pencarian; satu respons biasanya belasan video
    const found = new Map();
    page.on("response", async (r) => {
      if (!/\/api\/search\/(item|general)\/full/.test(r.url())) return;
      const json = await r.json().catch(() => null);
      if (!json) return;
      const items = json.item_list || (json.data || []).map((d) => d.item).filter(Boolean);
      for (const v of items) if (v?.id) found.set(v.id, toResult(v));
    });

    await page.goto(`https://www.tiktok.com/search/video?q=${encodeURIComponent(q)}`, {
      waitUntil: "domcontentloaded",
      timeout: 30000
    });

    // Gulir sampai jumlahnya cukup, berhenti kalau tidak bertambah atau kelamaan
    const deadline = Date.now() + 45000;
    let last = 0;
    let idle = 0;
    while (found.size < count && Date.now() < deadline && !(found.size && idle >= 5)) {
      await page.mouse.move(640, 500);
      await page.mouse.wheel(0, 3000);
      await page.waitForTimeout(1500);
      idle = found.size === last ? idle + 1 : 0;
      last = found.size;
    }

    if (!found.size) {
      throw new Error(`TikTok tidak mengirim hasil (kemungkinan captcha atau blokir). Judul halaman: ${await page.title()}`);
    }
    return [...found.values()].slice(0, count);
  } finally {
    await context.close();
  }
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  const q = String(req.query.q || "").trim().slice(0, 100);
  const send = (code, body) =>
    res.status(code).json({ status: code === 200, creator: "Alpay API", code, input: q, ...body });

  const count = Math.min(Math.max(parseInt(req.query.count, 10) || 20, 1), 30);

  if (!q) return send(400, { result: [], error: "Parameter q wajib diisi" });
  if (busy) return send(429, { result: [], error: "Pencarian lain sedang berjalan, coba lagi sebentar" });

  busy = true;
  try {
    const result = await search(q, count);
    return send(200, { total: result.length, result });
  } catch (err) {
    console.error(err);
    return send(502, { result: [], error: err?.message || String(err) });
  } finally {
    busy = false;
  }
}
