export const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
export const err = (message, code = 502) => Object.assign(new Error(message), { code });
export const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;/gi, "'").replace(/&amp;/g, "&");
export const meta = (html, name) => {
  const tag = (html.match(/<meta\b[^>]*>/gi) || []).find((t) => t.includes(`"${name}"`));
  const v = tag?.match(/content="([^"]*)"/i)?.[1];
  return v ? decode(v) : null;
};
export const ringkas = (url, status, html) => ({ url, status, panjang: html.length, judul: html.match(/<title[^>]*>([^<]{0,120})/i)?.[1] || null });
export const get = (url) =>
  fetch(url, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" }, signal: AbortSignal.timeout(15000) });

// Bungkus standar: validasi domain (https) dan format respons Alpay API
export const endpoint = (domains, run) => async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  const input = String(req.query.url || "").trim();
  const send = (code, body) => res.status(code).json({ status: code === 200, creator: "Alpay API", code, input, ...body });
  const allowed = (value) => {
    try {
      const u = new URL(value);
      return u.protocol === "https:" && domains.some((d) => u.hostname === d || u.hostname.endsWith("." + d));
    } catch {
      return false;
    }
  };
  if (!allowed(input)) return send(400, { result: null, error: `Gunakan link https dari: ${domains.join(", ")}` });
  let debug;
  try {
    const page = await get(input);
    if (!allowed(page.url || input)) throw err("Link mengarah ke domain lain", 400);
    if (!page.ok) throw err(`Sumber HTTP ${page.status}`);
    const html = await page.text();
    debug = ringkas(page.url, page.status, html);
    return send(200, { result: [await run(html, input)] });
  } catch (e) {
    console.error(e);
    return send(typeof e?.code === "number" ? e.code : 502, { result: null, error: e?.message || String(e), debug });
  }
};
