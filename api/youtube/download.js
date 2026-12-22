import { getSessionConfig, buildResult } from "../../lib/savetube.js";

const HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"];

function isYouTube(value) {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) && HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();

  const fail = (code, input, error) =>
    res.status(code).json({ status: false, creator: "Alpay API", code, input, result: null, error });

  if (req.method !== "GET") return fail(405, "", "Gunakan method GET");

  const input = String(req.query.url || "").trim();
  if (!input) return fail(400, "", "Parameter url wajib diisi: /youtube/download?url=...");
  if (!isYouTube(input)) return fail(400, input, "Bukan URL YouTube yang valid");

  try {
    const session = await getSessionConfig();
    const item = await buildResult(session, input);
    return res.status(200).json({ status: true, creator: "Alpay API", code: 200, input, result: [item] });
  } catch (err) {
    console.error(err);
    const code = err?.code >= 400 && err.code <= 599 ? err.code : 500;
    return fail(code, input, err?.message || String(err));
  }
}
