import { endpoint, meta, decode } from "../../lib/http.js";

export default endpoint(["snackvideo.com", "sck.io"], (html) => {
  // Buka escape JSON (\u002F dan \/) supaya URL bisa dicari
  const text = html.replace(/\\u002F/gi, "/").replace(/\\u0026/gi, "&").replace(/\\\//g, "/");
  const found = text.match(/"contentUrl"\s*:\s*"(https:[^"]+)"/)?.[1]
    || meta(html, "og:video")
    || text.match(/<video\b[^>]*\ssrc="(https:[^"]+)"/i)?.[1]
    || text.match(/https:\/\/[^"'\s<>\\]+?\.mp4[^"'\s<>\\]*/i)?.[0];

  if (!found) {
    // Potongan halaman untuk dianalisis kalau masih gagal
    const clue = [...text.matchAll(/mp4|m3u8|main_?mv|photoUrl|playUrl|videoUrl/gi)]
      .slice(0, 4)
      .map((m) => text.slice(Math.max(0, m.index - 60), m.index + 120));
    throw Object.assign(new Error(`Video tidak ditemukan. Petunjuk: ${JSON.stringify(clue)}`), { code: 404 });
  }

  return { type: "video", title: meta(html, "og:title") || "", thumbnail: meta(html, "og:image"), url: decode(found) };
});
