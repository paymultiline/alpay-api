import { endpoint, err, get } from "../../lib/http.js";

// client_id tertanam di file JS SoundCloud
async function findClientId(html) {
  const scripts = [...html.matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  for (const src of scripts.reverse()) {
    const id = (await (await get(src)).text()).match(/client_id\s*[:=]\s*"([A-Za-z0-9]{32})"/)?.[1];
    if (id) return id;
  }
  throw err("client_id SoundCloud tidak ditemukan");
}

export default endpoint(["soundcloud.com"], async (html) => {
  const json = html.match(/window\.__sc_hydration\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/)?.[1];
  const track = json && JSON.parse(json).find((x) => x.hydratable === "sound")?.data;
  if (!track) throw err("Lagu tidak ditemukan (pakai link lagu, bukan playlist)", 404);
  const stream = track.media?.transcodings?.find((t) => t.format?.protocol === "progressive");
  if (!stream) throw err("Lagu ini tidak menyediakan MP3 langsung", 404);

  const q = new URLSearchParams({ client_id: await findClientId(html) });
  if (track.track_authorization) q.set("track_authorization", track.track_authorization);
  const res = await get(`${stream.url}?${q}`);
  if (!res.ok) throw err(`SoundCloud stream HTTP ${res.status}`);
  return {
    type: "audio",
    title: track.title,
    artist: track.user?.username,
    thumbnail: track.artwork_url,
    preview: stream.snipped === true,
    url: (await res.json()).url
  };
});
