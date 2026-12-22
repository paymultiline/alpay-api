import { endpoint, err, meta } from "../../lib/http.js";

export default endpoint(["snackvideo.com", "sck.io"], (html) => {
  const raw = html.match(/"contentUrl"\s*:\s*"((?:[^"\\]|\\.)+)"/)?.[1];
  const url = raw ? JSON.parse(`"${raw}"`) : meta(html, "og:video");
  if (!url) throw err("Video tidak ditemukan", 404);
  return { type: "video", title: meta(html, "og:title") || "", thumbnail: meta(html, "og:image"), url };
});
