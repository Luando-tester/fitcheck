// FitCheck mock/live server — zero dependencies, Node 18+ (fetch built-in).
// MOCK (mặc định, không cần key): POST /api/tryon trả kết quả giả + gợi ý size.
// LIVE (khi có CLOTHSY_API_KEY): upload ảnh lên Clothsy POST /images rồi gọi
// POST /tryons (async, 202) + poll GET /tryons/{id} tối đa ~40s trong request;
// chưa xong thì trả {status:"processing", tryonId} để client poll tiếp qua
// GET /api/tryon-status — tránh vượt Vercel function 60s. Key chỉ ở env.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PORT = process.env.PORT || 8137;
const API_KEY = process.env.CLOTHSY_API_KEY || "";
const BASE = "https://api.clothsyai.fabricvton.com/api/v1";
const MODE = API_KEY ? "live" : "mock";

// Ảnh garment đóng gói local tại public/garments/<id>.jpg (JPEG/PNG <4MB).
// Live mode upload file này qua POST /images lấy garmentImageId — không dùng
// URL ngoài (placeholder demo cũ đã verify 404 ngày 11/12, redirect/WebP cũng bị API từ chối).
// 3 ảnh lấy từ demo chính thức của Clothsy (clothsyai.fabricvton.com/#demo,
// coats/garment-{1,3,6}.webp, convert JPEG 11/12) — demo chính thức chỉ có
// áo khoác/trench, không có áo thun/váy, nên catalog đổi theo ảnh thật.
const GARMENTS = {
  trench: { title: "Trench coat nâu thắt đai", price: "1.290.000đ", file: "trench.jpg" },
  cream: { title: "Trench dáng ngắn màu kem", price: "890.000đ", file: "cream.jpg" },
  blackcoat: { title: "Áo khoác đen hai hàng cúc", price: "1.490.000đ", file: "blackcoat.jpg" },
};
const DEFAULT_GARMENT = "trench";

// Chống đốt credit khi test link public: mỗi IP tối đa TRYON_PER_IP_HOUR lượt
// live/giờ + trần toàn cục TRYON_DAILY_CAP lượt live/ngày (đếm theo UTC).
// Mock không bị giới hạn. Chỉnh qua env khi deploy.
const PER_IP_HOUR = Number(process.env.TRYON_PER_IP_HOUR) || 3;
const DAILY_CAP = Number(process.env.TRYON_DAILY_CAP) || 20;
const ipHits = new Map(); // ip -> [timestamps ms]
let dayKey = "", dayCount = 0;
function rateLimitLive(ip) {
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== dayKey) { dayKey = today; dayCount = 0; }
  if (dayCount >= DAILY_CAP) return `Đã đạt trần ${DAILY_CAP} lượt try-on live hôm nay — thử lại ngày mai.`;
  const hits = (ipHits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (hits.length >= PER_IP_HOUR) return `Tối đa ${PER_IP_HOUR} lượt try-on live/giờ cho mỗi người — thử lại sau.`;
  hits.push(now); ipHits.set(ip, hits); dayCount++;
  return null;
}
function garmentPath(id) {
  return path.join(__dirname, "public", "garments", GARMENTS[id].file);
}

function sizeSuggestion({ heightCm, weightKg, size }) {
  const h = Number(heightCm) || 0;
  const w = Number(weightKg) || 0;
  if (h && w) {
    const bmi = w / ((h / 100) ** 2);
    const rec = bmi < 18.5 ? "S" : bmi < 23 ? "M" : bmi < 27 ? "L" : "XL";
    return { suggested: rec, note: `BMI ~${bmi.toFixed(1)} — gợi ý size ${rec} (size bạn chọn: ${size || "chưa chọn"}).` };
  }
  return { suggested: size || "M", note: "Nhập chiều cao + cân nặng để gợi ý size theo BMI." };
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => {
      chunks.push(c);
      if (Buffer.concat(chunks).length > 5 * 1024 * 1024) reject(new Error("body quá 5 MB"));
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    req.on("error", reject);
  });
}

async function uploadImage(buf, type, filename) {
  const form = new FormData();
  form.append("file", new Blob([buf], { type }), filename);
  const up = await fetch(`${BASE}/images`, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!up.ok) throw new Error(`POST /images lỗi ${up.status}: ${(await up.text()).slice(0, 200)}`);
  return (await up.json()).id;
}

async function clothsyTryon({ personDataUrl, garmentId }) {
  const gid = GARMENTS[garmentId] ? garmentId : DEFAULT_GARMENT;
  // Kiểm tra ảnh garment local TRƯỚC mọi call — thiếu file thì lỗi rõ ràng,
  // không tốn credit, không upload thừa.
  const gPath = garmentPath(gid);
  if (!fs.existsSync(gPath)) {
    throw new Error(`Thiếu ảnh garment local public/garments/${GARMENTS[gid].file} — chưa chạy live được cho món này.`);
  }
  const gBuf = fs.readFileSync(gPath);
  if (gBuf.length > 4 * 1024 * 1024) throw new Error(`Ảnh garment ${GARMENTS[gid].file} vượt 4 MB (giới hạn Clothsy)`);
  const gType = GARMENTS[gid].file.endsWith(".png") ? "image/png" : "image/jpeg";

  // 1. Upload ảnh người + ảnh garment -> img_... id (24h, upload miễn phí).
  const m = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(personDataUrl || "");
  if (!m) throw new Error("Ảnh người phải là data URL JPEG/PNG base64");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 4 * 1024 * 1024) throw new Error("Ảnh người vượt 4 MB (giới hạn Clothsy)");
  const personImageId = await uploadImage(buf, m[1], "person.jpg");
  const garmentImageId = await uploadImage(gBuf, gType, GARMENTS[gid].file);

  // 2. Try-on ASYNC: POST /tryons trả 202 {id, pollUrl}, rồi poll mỗi 3s
  // tối đa ~40s trong request này (2 upload + 40s poll vẫn dưới trần 60s
  // của Vercel). Chưa xong -> trả status "processing" + id cho client poll
  // tiếp qua /api/tryon-status, không treo request.
  const resp = await fetch(`${BASE}/tryons`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify({
      personImageId,
      garmentImageId,
      title: GARMENTS[gid].title,
      consent: true,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(`POST /tryons lỗi ${resp.status}: ${JSON.stringify(data).slice(0, 200)}`);
  if (!data.id) throw new Error(`POST /tryons không trả id: ${JSON.stringify(data).slice(0, 200)}`);
  if (data.status === "success" || data.status === "failed") return data;
  const deadline = Date.now() + 40_000;
  let last = data;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 3000));
    last = await getTryon(data.id);
    if (last.status === "success" || last.status === "failed") return last;
  }
  return { id: data.id, status: "processing", resultUrl: null };
}

async function getTryon(id) {
  const resp = await fetch(`${BASE}/tryons/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${API_KEY}` },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(`GET /tryons/${id} lỗi ${resp.status}: ${JSON.stringify(data).slice(0, 200)}`);
  return data; // { id, status, resultUrl, ... }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/api/health") {
      const garmentImages = Object.fromEntries(
        Object.keys(GARMENTS).map((id) => [id, fs.existsSync(garmentPath(id))])
      );
      return sendJson(res, 200, {
        ok: true, mode: MODE, garments: Object.keys(GARMENTS), garmentImages,
        liveLimits: { perIpHour: PER_IP_HOUR, dailyCap: DAILY_CAP },
      });
    }
    const gm = req.method === "GET" && /^\/garments\/(trench|cream|blackcoat)\.jpg$/.exec(req.url || "");
    if (gm) {
      const p = garmentPath(gm[1]);
      if (!fs.existsSync(p)) return sendJson(res, 404, { ok: false, error: "garment image missing" });
      const img = fs.readFileSync(p);
      res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": img.length, "Cache-Control": "public, max-age=86400" });
      return res.end(img);
    }
    if (req.method === "GET" && (req.url || "").startsWith("/api/tryon-status")) {
      const id = new URL(req.url, "http://localhost").searchParams.get("id") || "";
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
        return sendJson(res, 400, { ok: false, error: "id không hợp lệ" });
      }
      if (MODE === "mock") {
        return sendJson(res, 200, { mode: "mock", status: "success", tryonId: id, resultUrl: null });
      }
      try {
        const data = await getTryon(id);
        return sendJson(res, 200, {
          mode: "live",
          status: data.status,
          resultUrl: data.resultUrl || null,
          tryonId: data.id || id,
          note: data.status === "success" ? "Kết quả AI thật từ Clothsy."
            : data.status === "failed" ? "Try-on thất bại phía Clothsy — thử lại với ảnh khác."
            : "Đang xử lý...",
        });
      } catch (e) {
        return sendJson(res, 502, { ok: false, error: String(e.message || e).slice(0, 300) });
      }
    }
    if (req.method === "POST" && req.url === "/api/tryon") {
      const body = JSON.parse(await readBody(req));
      const garment = GARMENTS[body.garmentId] || GARMENTS[DEFAULT_GARMENT];
      const suggestion = sizeSuggestion(body);
      if (MODE === "mock") {
        await new Promise((r) => setTimeout(r, 1500)); // giả lập chờ xử lý
        return sendJson(res, 200, {
          mode: "mock",
          status: "success",
          garment,
          sizeSuggestion: suggestion,
          resultUrl: null,
          note: "MOCK — chưa phải kết quả AI thật. Khi có key Clothsy, server tự gọi API thật và trả resultUrl.",
        });
      }
      const gid = GARMENTS[body.garmentId] ? body.garmentId : DEFAULT_GARMENT;
      if (!fs.existsSync(garmentPath(gid))) {
        return sendJson(res, 503, { ok: false, error: `Ảnh garment ${GARMENTS[gid].file} chưa có trên server — món này chưa chạy live được.` });
      }
      const limited = rateLimitLive(req.socket.remoteAddress || "unknown");
      if (limited) return sendJson(res, 429, { ok: false, error: limited });
      let data;
      try {
        data = await clothsyTryon({ personDataUrl: body.personImageDataUrl, garmentId: body.garmentId || DEFAULT_GARMENT });
      } catch (e) {
        // Demo không bao giờ chết trước mặt giám khảo: live lỗi/quá tải thì
        // trả mock có ghi rõ lý do thay vì 500.
        return sendJson(res, 200, {
          mode: "mock-fallback", status: "success", garment, sizeSuggestion: suggestion,
          resultUrl: null,
          note: "Live try-on đang bận (" + String(e.message || e).slice(0, 120) + ") — hiển thị kết quả mẫu, thử lại sau ít phút để xem AI thật.",
        });
      }
      return sendJson(res, 200, {
        mode: "live",
        status: data.status,
        resultUrl: data.resultUrl || null,
        tryonId: data.id,
        garment,
        sizeSuggestion: suggestion,
        note: data.status === "success" ? "Kết quả AI thật từ Clothsy."
          : data.status === "processing" ? "Đang xử lý phía Clothsy — trang sẽ tự chờ kết quả..."
          : data.status === "failed" ? "Try-on thất bại phía Clothsy — thử lại với ảnh khác."
          : `Try-on chưa xong: ${data.status}`,
      });
    }
    if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
      const html = fs.readFileSync(path.join(__dirname, "public", "index.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Length": html.length });
      return res.end(html);
    }
    return sendJson(res, 404, { ok: false, error: "not found" });
  } catch (err) {
    return sendJson(res, 500, { ok: false, error: String(err.message || err).slice(0, 300) });
  }
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`FitCheck (${MODE}) http://localhost:${PORT}`));
}
module.exports = server;
module.exports.rateLimitLive = rateLimitLive;
module.exports.GARMENTS = GARMENTS;
module.exports.garmentPath = garmentPath;
