import http from "node:http";
import youtube from "./api/youtube/download.js";
import youtubeSearch from "./api/youtube/search.js";
import tiktok from "./api/tiktok/download.js";
import tiktokSearch from "./api/tiktok/search.js";
import instagram from "./api/instagram/download.js";
import pinterest from "./api/pinterest/download.js";
import pinterestSearch from "./api/pinterest/search.js";
import spotify from "./api/spotify/download.js";
import facebook from "./api/facebook/download.js";
import capcut from "./api/capcut/download.js";
import twitter from "./api/twitter/download.js";
import threads from "./api/threads/download.js";
import mediafire from "./api/mediafire/download.js";
import snackvideo from "./api/snackvideo/download.js";
import soundcloud from "./api/soundcloud/download.js";


const routes = {
  "/youtube/download": youtube,
  "/youtube/search": youtubeSearch,
  "/tiktok/download": tiktok,
  "/tiktok/search": tiktokSearch,
  "/instagram/download": instagram,
  "/pinterest/download": pinterest,
  "/pinterest/search": pinterestSearch,
  "/spotify/download": spotify,
  "/facebook/download": facebook,
  "/capcut/download": capcut,
  "/twitter/download": twitter,
  "/threads/download": threads,
  "/mediafire/download": mediafire,
  "/snackvideo/download": snackvideo,
  "/soundcloud/download": soundcloud
};

const server = http.createServer(async (req, res) => {
  // Alamat aneh (mis. "//") tidak boleh mematikan server
  let u;
  try {
    u = new URL("http://localhost" + req.url);
  } catch {
    res.statusCode = 400;
    return res.end("Permintaan tidak valid");
  }

  // Samakan bentuk req/res dengan function Vercel
  req.query = Object.fromEntries(u.searchParams);
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(body));
  };

  if (u.pathname === "/") {
    return res.status(200).json({ status: true, creator: "Alpay API", endpoints: Object.keys(routes) });
  }
  const handler = routes[u.pathname];
  if (!handler) return res.status(404).json({ status: false, code: 404, error: "Endpoint tidak ditemukan" });

  try {
    await handler(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ status: false, code: 500, error: "Kesalahan server" });
  }
});

server.listen(process.env.PORT || 8080, "0.0.0.0", () => console.log("Alpay API jalan"));
import http from "node:http";
import youtube from "./api/youtube/download.js";
import youtubeSearch from "./api/youtube/search.js";
import tiktok from "./api/tiktok/download.js";
import tiktokSearch from "./api/tiktok/search.js";
import instagram from "./api/instagram/download.js";
import pinterest from "./api/pinterest/download.js";
import pinterestSearch from "./api/pinterest/search.js";
import spotify from "./api/spotify/download.js";
import facebook from "./api/facebook/download.js";
import capcut from "./api/capcut/download.js";
import twitter from "./api/twitter/download.js";
import threads from "./api/threads/download.js";
import mediafire from "./api/mediafire/download.js";
import snackvideo from "./api/snackvideo/download.js";
import soundcloud from "./api/soundcloud/download.js";


const routes = {
  "/youtube/download": youtube,
  "/youtube/search": youtubeSearch,
  "/tiktok/download": tiktok,
  "/tiktok/search": tiktokSearch,
  "/instagram/download": instagram,
  "/pinterest/download": pinterest,
  "/pinterest/search": pinterestSearch,
  "/spotify/download": spotify,
  "/facebook/download": facebook,
  "/capcut/download": capcut,
  "/twitter/download": twitter,
  "/threads/download": threads,
  "/mediafire/download": mediafire,
  "/snackvideo/download": snackvideo,
  "/soundcloud/download": soundcloud
};

const server = http.createServer(async (req, res) => {
  // Alamat aneh (mis. "//") tidak boleh mematikan server
  let u;
  try {
    u = new URL("http://localhost" + req.url);
  } catch {
    res.statusCode = 400;
    return res.end("Permintaan tidak valid");
  }

  // Samakan bentuk req/res dengan function Vercel
  req.query = Object.fromEntries(u.searchParams);
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(body));
  };

  if (u.pathname === "/") {
    return res.status(200).json({ status: true, creator: "Alpay API", endpoints: Object.keys(routes) });
  }
  const handler = routes[u.pathname];
  if (!handler) return res.status(404).json({ status: false, code: 404, error: "Endpoint tidak ditemukan" });

  try {
    await handler(req, res);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ status: false, code: 500, error: "Kesalahan server" });
  }
});

server.listen(process.env.PORT || 8080, "0.0.0.0", () => console.log("Alpay API jalan"));
