import { TikSaveClient } from "tiksave-api";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");

  const q = String(req.query.q || "").trim().slice(0, 100);
  const count = Math.min(Math.max(parseInt(req.query.count, 10) || 20, 1), 30);
  const cursor = Math.max(parseInt(req.query.cursor, 10) || 0, 0);

  const send = (code, body) =>
    res.status(code).json({
      status: code === 200,
      creator: "Alpay API",
      code,
      input: q,
      ...body
    });

  if (!q) {
    return send(400, {
      result: [],
      error: "Parameter q wajib diisi: /tiktok/search?q=..."
    });
  }

  try {
    // Inisialisasi client. Mode free (tanpa API key) akan memakai kuota harian per IP.
    const client = new TikSaveClient();

    // Jalankan pencarian video & foto secara paralel.
    // Gunakan .catch agar jika salah satu gagal (mis. kuota), yang lain tetap tampil.
    const [videoRes, photoRes] = await Promise.all([
      client.searchVideo(q, { count, cursor }).catch((e) => {
        console.error("searchVideo:", e?.message);
        return { data: [] };
      }),
      client.searchPhoto(q, { count, cursor }).catch((e) => {
        console.error("searchPhoto:", e?.message);
        return { data: [] };
      })
    ]);

    const videoItems = videoRes?.data || [];
    const photoItems = photoRes?.data || [];

    // Gabungkan hasil. (Jika ingin memisahkan, tambahkan field "source".)
    const combined = [...videoItems, ...photoItems].slice(0, count);

    // Mapping ke format respons Alpay API yang konsisten.
    // Catatan: nama field di bawah mengikuti struktur umum TikSave.
    // Jika ada perbedaan setelah uji coba, sesuaikan nama properti (mis. video_id, play, dll).
    const result = combined.map((v) => {
      const images = Array.isArray(v.images) ? v.images.filter(Boolean) : [];
      const isPhoto = images.length > 0;

      return {
        id: v.video_id || v.id || null,
        type: isPhoto ? "photo" : "video",
        title: v.title || v.desc || "",
        author: {
          nickname: v.author?.nickname || null,
          unique_id: v.author?.unique_id || v.author?.uniqueId || null,
          avatar: v.author?.avatar || v.author?.avatar_url || null
        },
        duration: v.duration || 0,
        thumbnail: v.cover || v.thumbnail || null,
        video: isPhoto ? null : (v.play || v.play_url || null),
        watermark: isPhoto ? null : (v.wmplay || v.watermark || null),
        images: isPhoto ? images : [],
        audio: v.music || v.audio || null,
        stats: {
          views: v.play_count ?? v.views ?? 0,
          likes: v.digg_count ?? v.likes ?? 0,
          comments: v.comment_count ?? v.comments ?? 0,
          shares: v.share_count ?? v.shares ?? 0
        }
      };
    });

    return send(200, {
      total: result.length,
      cursor: cursor + result.length,
      has_more: combined.length >= count,
      quota_remaining: client.lastQuota?.remaining ?? "unknown",
      result
    });
  } catch (err) {
    console.error(err);
    return send(502, {
      result: [],
      error: err?.message || String(err)
    });
  }
}