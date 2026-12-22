// Diadaptasi dari "SpotiDown Downloader" oleh Rin imup
// https://whatsapp.com/channel/0029Vb8SClgHQbRwhvyMDo0m
const BASE = "https://spotidown.app";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

const fail400 = (message, code = 502) => Object.assign(new Error(message), { code });

const decode = (s) => s
  .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const textOf = (s = "") => decode(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  return m ? decode(m[1] ?? m[2]) : null;
};

function createSession() {
  const jar = new Map();
  let lang = "en";

  async function request(path, fields) {
    const headers = {
      "User-Agent": UA,
      "Accept": fields ? "application/json, text/plain, */*" : "text/html",
      "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
      "Referer": BASE + "/",
      "Origin": BASE
    };
    if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

    let body;
    if (fields) {
      body = new FormData();
      for (const [k, v] of Object.entries(fields)) body.append(k, String(v ?? ""));
    }

    const res = await fetch(BASE + path, {
      method: fields ? "POST" : "GET",
      headers,
      body,
      signal: AbortSignal.timeout(15000)
    });
    for (const raw of res.headers.getSetCookie()) {
      const pair = raw.split(";")[0];
      const i = pair.indexOf("=");
      if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1));
    }
    return { status: res.status, text: await res.text() };
  }

  async function json(path, fields) {
    const { status, text } = await request(path, fields);
    try {
      return JSON.parse(text);
    } catch {
      throw fail400(`spotidown ${path} bukan JSON (HTTP ${status})`);
    }
  }

  return {
    async warmup() {
      const { text } = await request("/");
      const tag = text.match(/<[^>]*id=["']form-language["'][^>]*>/i)?.[0];
      lang = (tag && attr(tag, "value")) || "en";
    },
    // Setiap aksi butuh request_token dulu
    async action(path, fields) {
      const base = { lang, ...fields };
      const t = await json(`${path}/token`, base);
      if (t.error || !t.token) throw fail400(t.message || "Gagal mengambil token");
      const r = await json(path, { ...base, request_token: t.token });
      if (r.error || typeof r.data !== "string") throw fail400(r.message || "spotidown mengembalikan error");
      return r.data;
    }
  };
}

function formFields(html) {
  const form = html.match(/<form\b[^>]*submitspurl[^>]*>([\s\S]*?)<\/form>/i)?.[1];
  if (!form) return null;
  const fields = {};
  for (const tag of form.match(/<input\b[^>]*>/gi) || []) {
    const name = attr(tag, "name");
    if (name) fields[name] = attr(tag, "value") || "";
  }
  return fields;
}

function links(html) {
  const found = new Map();
  for (const m of html.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi)) {
    const href = attr(m[1], "href");
    if (!href || href === "#" || /^(javascript|mailto):/i.test(href)) continue;
    let u;
    try {
      u = new URL(href, BASE);
    } catch {
      continue;
    }
    if (/(^|\.)spotify\.com$/.test(u.hostname)) continue;
    if (u.pathname === "/premium.html") continue;
    if (u.hostname === "spotidown.app" && u.pathname === "/") continue;
    found.set(u.href, { label: textOf(m[2]) || "Download", url: u.href });
  }
  return [...found.values()];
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
  if (!input) return fail(400, "Parameter url wajib diisi: /spotify/download?url=...");

  let valid = false;
  try {
    const u = new URL(input);
    valid = u.hostname === "open.spotify.com" && /^\/(intl-[a-z-]+\/)?track\/[A-Za-z0-9]+/.test(u.pathname);
  } catch {}
  if (!valid) return fail(400, "Gunakan link lagu: https://open.spotify.com/track/...");

  try {
    const session = createSession();
    await session.warmup();
    const info = await session.action("/action", { url: input });

    const fields = formFields(info);
    const page = fields ? await session.action("/action/track", fields) : info;
    const downloads = links(page);
    if (!downloads.length) return fail(404, "Link unduh tidak ditemukan");

    const img = info.match(/<img\b[^>]*>/i)?.[0];
    return res.status(200).json({
      status: true,
      creator: "Alpay API",
      code: 200,
      input,
      result: [{
        title: textOf(info.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1]),
        artist: textOf(info.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]),
        thumbnail: img ? attr(img, "src") : null,
        downloads
      }]
    });
  } catch (err) {
    console.error(err);
    return fail(typeof err?.code === "number" ? err.code : 502, err?.message || String(err));
  }
}
