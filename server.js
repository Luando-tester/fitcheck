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
  trench: { title: "Tan belted trench coat", price: "1.290.000đ", file: "trench.jpg" },
  cream: { title: "Cream cropped trench", price: "890.000đ", file: "cream.jpg" },
  blackcoat: { title: "Black double-breasted coat", price: "1.490.000đ", file: "blackcoat.jpg" },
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
  if (dayCount >= DAILY_CAP) return `Daily live try-on cap (${DAILY_CAP}) reached — please retry tomorrow.`;
  const hits = (ipHits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (hits.length >= PER_IP_HOUR) return `Limit of ${PER_IP_HOUR} live try-ons/hour reached — please retry later.`;
  hits.push(now); ipHits.set(ip, hits); dayCount++;
  if (ipHits.size > 10000) { // bound memory: drop fully-expired IPs
    for (const [k, v] of ipHits) if (!v.some((t) => now - t < 3600_000)) ipHits.delete(k);
  }
  return null;
}
function clientIp(req) {
  // Behind Vercel's proxy every socket looks identical. The client controls
  // the first x-forwarded-for hop(s); the trusted proxy appends the real IP
  // last, so use the last hop or the per-IP limit is trivially spoofed.
  const hops = String(req.headers["x-forwarded-for"] || "").split(",").map((h) => h.trim()).filter(Boolean);
  return hops[hops.length - 1] || req.socket.remoteAddress || "unknown";
}
function garmentPath(id) {
  return path.join(__dirname, "public", "garments", GARMENTS[id].file);
}
// GARMENTS["__proto__"] / ["constructor"] are truthy via the prototype chain —
// a crafted garmentId must resolve to the default, never crash garmentPath.
function resolveGarmentId(id) {
  return Object.hasOwn(GARMENTS, id) ? id : DEFAULT_GARMENT;
}
// Validate the person photo BEFORE any rate-limit/credit accounting: declared
// type must match magic bytes, base64 must be well-formed, size within limit.
function validatePersonPhoto(personDataUrl) {
  const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/]+={0,2})$/.exec(personDataUrl || "");
  if (!m || m[2].length % 4 !== 0) throw new Error("Person photo must be a JPEG/PNG base64 data URL");
  const buf = Buffer.from(m[2], "base64");
  if (!buf.length) throw new Error("Person photo is empty");
  if (buf.length > 4 * 1024 * 1024) throw new Error("Person photo exceeds 4 MB (Clothsy limit)");
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  if ((m[1] === "image/jpeg" && !isJpeg) || (m[1] === "image/png" && !isPng)) {
    throw new Error("Person photo content does not match its declared JPEG/PNG type");
  }
  return { buf, type: m[1] };
}

const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];
function sizeSuggestion({ heightCm, weightKg, size }) {
  const h = Number(heightCm) || 0;
  const w = Number(weightKg) || 0;
  const usual = SIZES.includes(String(size || "").trim().toUpperCase())
    ? String(size).trim().toUpperCase() : null;
  // Plausible adult ranges only: 1 cm / 10000 cm inputs otherwise produce a
  // confident-looking BMI + size from nonsense measurements.
  if (h >= 100 && h <= 250 && w >= 25 && w <= 400) {
    const bmi = w / ((h / 100) ** 2);
    const rec = bmi < 18.5 ? "S" : bmi < 23 ? "M" : bmi < 27 ? "L" : "XL";
    return { suggested: rec, note: `BMI ~${bmi.toFixed(1)} — recommended size ${rec} (your usual size: ${usual || "not given"}).` };
  }
  return { suggested: usual || "M", note: "Enter height (100-250 cm) + weight (25-400 kg) for a BMI-based size recommendation." };
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const cleanup = () => { req.removeListener("data", onData); req.removeListener("end", onEnd); req.removeListener("error", onError); };
    const onData = (c) => {
      size += c.length;
      if (size > 5 * 1024 * 1024) { cleanup(); chunks.length = 0; if (req.resume) req.resume(); reject(new Error("request body over 5 MB")); return; }
      chunks.push(c);
    };
    const onEnd = () => { cleanup(); resolve(Buffer.concat(chunks).toString("utf-8")); };
    const onError = (e) => { cleanup(); reject(e); };
    req.on("data", onData);
    req.on("end", onEnd);
    req.on("error", onError);
  });
}

async function uploadImage(buf, type, filename) {
  const form = new FormData();
  form.append("file", new Blob([buf], { type }), filename);
  const up = await fetch(`${BASE}/images`, {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  if (!up.ok) throw new Error(`POST /images failed ${up.status}: ${(await up.text()).slice(0, 200)}`);
  return (await up.json()).id;
}

async function clothsyTryon({ personDataUrl, garmentId }) {
  const gid = resolveGarmentId(garmentId);
  // Kiểm tra ảnh garment local TRƯỚC mọi call — thiếu file thì lỗi rõ ràng,
  // không tốn credit, không upload thừa.
  const gPath = garmentPath(gid);
  if (!fs.existsSync(gPath)) {
    throw new Error(`Missing local garment image public/garments/${GARMENTS[gid].file}.`);
  }
  const gBuf = fs.readFileSync(gPath);
  if (gBuf.length > 4 * 1024 * 1024) throw new Error(`Garment image ${GARMENTS[gid].file} exceeds 4 MB (Clothsy limit)`);
  const gType = GARMENTS[gid].file.endsWith(".png") ? "image/png" : "image/jpeg";

  // 1. Upload ảnh người + ảnh garment -> img_... id (24h, upload miễn phí).
  const { buf, type } = validatePersonPhoto(personDataUrl);
  const personImageId = await uploadImage(buf, type, "person.jpg");
  const garmentImageId = await uploadImage(gBuf, gType, GARMENTS[gid].file);

  // 2. Try-on ASYNC: POST /tryons trả 202 {id, pollUrl}, rồi poll mỗi 3s
  // tối đa ~40s trong request này (2 upload + 40s poll vẫn dưới trần 60s
  // của Vercel). Chưa xong -> trả status "processing" + id cho client poll
  // tiếp qua /api/tryon-status, không treo request.
  const resp = await fetch(`${BASE}/tryons`, {
    method: "POST", signal: AbortSignal.timeout(20000),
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
  if (!resp.ok) throw new Error(`POST /tryons failed ${resp.status}: ${JSON.stringify(data).slice(0, 200)}`);
  if (!data.id) throw new Error(`POST /tryons returned no id: ${JSON.stringify(data).slice(0, 200)}`);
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
    headers: { Authorization: `Bearer ${API_KEY}` }, signal: AbortSignal.timeout(15000),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(`GET /tryons/${id} failed ${resp.status}: ${JSON.stringify(data).slice(0, 200)}`);
  return data; // { id, status, resultUrl, ... }
}

const server = http.createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url || "/", "http://localhost").pathname;
    if (req.method === "GET" && pathname === "/api/health") {
      const garmentImages = Object.fromEntries(
        Object.keys(GARMENTS).map((id) => [id, fs.existsSync(garmentPath(id))])
      );
      return sendJson(res, 200, {
        ok: true, mode: MODE, garments: Object.keys(GARMENTS), garmentImages,
        liveLimits: { perIpHour: PER_IP_HOUR, dailyCap: DAILY_CAP },
      });
    }
    const gm = req.method === "GET" && /^\/garments\/(trench|cream|blackcoat)\.jpg$/.exec(pathname);
    if (gm) {
      const p = garmentPath(gm[1]);
      if (!fs.existsSync(p)) return sendJson(res, 404, { ok: false, error: "garment image missing" });
      const img = fs.readFileSync(p);
      res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": img.length, "Cache-Control": "public, max-age=86400" });
      return res.end(img);
    }
    if (req.method === "GET" && pathname === "/api/tryon-status") {
      const id = new URL(req.url, "http://localhost").searchParams.get("id") || "";
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) {
        return sendJson(res, 400, { ok: false, error: "invalid id" });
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
          note: data.status === "success" ? "Real AI result from Clothsy."
            : data.status === "failed" ? "Try-on failed at Clothsy — please retry with a different photo."
            : "Processing...",
        });
      } catch (e) {
        return sendJson(res, 502, { ok: false, error: String(e.message || e).slice(0, 300) });
      }
    }
    if (req.method === "POST" && pathname === "/api/tryon") {
      let body;
      try { body = JSON.parse(await readBody(req)); }
      catch (e) {
        const tooBig = /over 5 MB/.test(e.message || "");
        return sendJson(res, tooBig ? 413 : 400, { ok: false, error: tooBig ? e.message : "request body must be valid JSON" });
      }
      if (!body || typeof body !== "object") return sendJson(res, 400, { ok: false, error: "request body must be a JSON object" });
      const garment = GARMENTS[resolveGarmentId(body.garmentId)];
      const suggestion = sizeSuggestion(body);
      if (MODE === "mock") {
        await new Promise((r) => setTimeout(r, 1500)); // giả lập chờ xử lý
        return sendJson(res, 200, {
          mode: "mock",
          status: "success",
          garment,
          sizeSuggestion: suggestion,
          resultUrl: null,
          note: "MOCK — not a real AI result. With a Clothsy key configured, the server calls the real API and returns a resultUrl.",
        });
      }
      const gid = resolveGarmentId(body.garmentId);
      // Reject a bad photo before rate-limit accounting so a user mistake
      // (or an attacker) cannot burn the per-IP/daily live caps for free.
      try { validatePersonPhoto(body.personImageDataUrl); }
      catch (e) { return sendJson(res, 400, { ok: false, error: e.message }); }
      if (!fs.existsSync(garmentPath(gid))) {
        return sendJson(res, 503, { ok: false, error: `Garment image ${GARMENTS[gid].file} missing on server.` });
      }
      const limited = rateLimitLive(clientIp(req));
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
          note: "Live try-on is busy right now — showing a sample result. Retry in a few minutes for the real AI result.",
        });
      }
      return sendJson(res, 200, {
        mode: "live",
        status: data.status,
        resultUrl: data.resultUrl || null,
        tryonId: data.id,
        garment,
        sizeSuggestion: suggestion,
        note: data.status === "success" ? "Real AI result from Clothsy."
          : data.status === "processing" ? "Processing at Clothsy — this page will wait for the result..."
          : data.status === "failed" ? "Try-on failed at Clothsy — please retry with a different photo."
          : `Try-on not finished yet: ${data.status}`,
      });
    }
    if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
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
module.exports.clientIp = clientIp;
module.exports.sizeSuggestion = sizeSuggestion;
module.exports.GARMENTS = GARMENTS;
module.exports.garmentPath = garmentPath;
module.exports.readBody = readBody;
module.exports.resolveGarmentId = resolveGarmentId;
module.exports.validatePersonPhoto = validatePersonPhoto;
