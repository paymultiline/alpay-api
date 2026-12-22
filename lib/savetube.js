import dns from "node:dns";
import crypto from "node:crypto";

dns.setDefaultResultOrder("ipv4first");

const RANDOM_CDN_URL = "https://media.savetube.vip/api/random-cdn";
const ORIGIN = "https://save-tube.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
// Key dari bundle save-tube.com. Kalau dekripsi mulai gagal, ambil ulang dari bundle situs.
const AES_KEY_HEX = process.env.SAVETUBE_KEY || "C5D58EF67A7584E4A29F6C35BBC4EB12";

const REQUEST_HEADERS = {
  "user-agent": UA,
  "accept": "application/json, text/plain, */*",
  "content-type": "application/json",
  "origin": ORIGIN,
  "referer": ORIGIN + "/",
  "accept-language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  "sec-ch-ua": "\"Google Chrome\";v=\"159\", \"Not/A)Brand\";v=\"8\", \"Chromium\";v=\"159\"",
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": "\"Windows\"",
  "sec-fetch-site": "cross-site",
  "sec-fetch-mode": "cors",
  "sec-fetch-dest": "empty"
};

const fail = (message, code) => Object.assign(new Error(message), { code });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Timeout lebih pendek dari versi CLI supaya muat di batas waktu function Vercel
async function fetchWithRetry(url, opts = {}, ms = 15000, retries = 1) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(ms) });
      return { res, body: await res.text() };
    } catch (err) {
      lastErr = err;
      if (i < retries) await sleep(1000);
    }
  }
  throw fail(`Request gagal ${url}: ${lastErr?.cause?.code || lastErr?.message}`, 502);
}

function parseJson(label, res, body) {
  try {
    return JSON.parse(body);
  } catch {
    throw fail(`${label} bukan JSON (HTTP ${res.status}): ${body.slice(0, 200)}`, res.ok ? 502 : res.status);
  }
}

export async function getSessionConfig() {
  const { res, body } = await fetchWithRetry(RANDOM_CDN_URL, {
    headers: { "user-agent": UA, "accept": "*/*", "referer": ORIGIN + "/" }
  });
  const cdn = parseJson("random-cdn", res, body).cdn;
  if (!res.ok || typeof cdn !== "string" || !cdn) throw fail("random-cdn tidak mengembalikan cdn", 502);
  return { baseUrl: `https://${cdn}` };
}

function decryptInfo(data) {
  try {
    const buf = Buffer.from(String(data).replace(/\s/g, ""), "base64");
    const decipher = crypto.createDecipheriv("aes-128-cbc", Buffer.from(AES_KEY_HEX, "hex"), buf.subarray(0, 16));
    const out = Buffer.concat([decipher.update(buf.subarray(16)), decipher.final()]);
    return JSON.parse(out.toString("utf8"));
  } catch (err) {
    throw fail(`Dekripsi gagal (key/format situs mungkin berubah): ${err.message}`, 500);
  }
}

async function post(session, path, payload) {
  const { res, body } = await fetchWithRetry(session.baseUrl + path, {
    method: "POST",
    headers: REQUEST_HEADERS,
    body: JSON.stringify(payload)
  });
  const json = parseJson(path, res, body);
  if (!res.ok || json?.status !== true) {
    throw fail(`${path} gagal: ${json?.message || body.slice(0, 200)}`, res.ok ? 400 : res.status);
  }
  return json.data;
}

async function resolveFormat(session, key, type, f) {
  const quality = String(f.quality ?? f.height);
  const out = { quality, label: f.label || "", url: f.url || null };
  for (let attempt = 0; attempt < 2 && !out.url; attempt++) {
    try {
      const data = await post(session, "/download", { downloadType: type, quality, key });
      if (!data?.downloadUrl) throw new Error("URL kosong dari /download");
      out.url = data.downloadUrl;
      delete out.error;
    } catch (err) {
      out.error = err.message;
      if (attempt === 0) await sleep(800);
    }
  }
  return out;
}

export async function buildResult(session, videoUrl) {
  const data = await post(session, "/v2/info", { url: videoUrl });
  if (!data) throw fail("/v2/info tidak mengembalikan data", 502);
  const info = decryptInfo(data);

  // Diproses paralel supaya tidak kena timeout
  const resolveAll = (type, list) =>
    Promise.all((list || []).map((f) => resolveFormat(session, info.key, type, f)));
  const [video, audio] = await Promise.all([
    resolveAll("video", info.video_formats),
    resolveAll("audio", info.audio_formats)
  ]);

  return {
    id: info.id,
    url: info.url,
    title: info.title,
    duration: info.durationLabel || (info.duration ? `${info.duration}s` : null),
    thumbnail: info.thumbnail || info.thumbnail_formats?.[0]?.url || null,
    video,
    audio
  };
}
