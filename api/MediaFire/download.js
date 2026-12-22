import { endpoint, err, decode, meta } from "../../lib/http.js";

export default endpoint(["mediafire.com"], (html) => {
  const button = (html.match(/<a\b[^>]*>/gi) || []).find((t) => t.includes('id="downloadButton"'));
  if (!button) throw err("Tombol download tidak ditemukan (file dihapus, privat, atau captcha)", 404);
  const scrambled = button.match(/data-scrambled-url="([^"]+)"/)?.[1];
  const url = scrambled
    ? Buffer.from(scrambled, "base64").toString("utf8")
    : decode(button.match(/href="([^"]+)"/)?.[1] || "");
  if (!url.startsWith("https://")) throw err("Link file tidak ditemukan", 404);
  return {
    type: "file",
    title: meta(html, "og:title") || "",
    size: html.match(/Download\s*\(([\d.,]+\s?[KMGT]?B)\)/i)?.[1] || null,
    url
  };
});
