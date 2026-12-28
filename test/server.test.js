const { test } = require("node:test");
const assert = require("node:assert");
const srv = require("../server.js");

test("size suggestion: BMI bands", () => {
  assert.equal(srv.sizeSuggestion({ heightCm: 170, weightKg: 50 }).suggested, "S");
  assert.equal(srv.sizeSuggestion({ heightCm: 170, weightKg: 65 }).suggested, "M");
  assert.equal(srv.sizeSuggestion({ heightCm: 170, weightKg: 72 }).suggested, "L");
  assert.equal(srv.sizeSuggestion({ heightCm: 170, weightKg: 85 }).suggested, "XL");
});
test("size suggestion: falls back to usual size without measurements", () => {
  assert.equal(srv.sizeSuggestion({ size: "L" }).suggested, "L");
  assert.equal(srv.sizeSuggestion({}).suggested, "M");
});
test("rate limit: per-IP hourly cap, other IPs unaffected", () => {
  const ip = "203.0.113.7";
  for (let i = 0; i < 3; i++) assert.equal(srv.rateLimitLive(ip), null);
  assert.match(srv.rateLimitLive(ip), /Limit of 3/);
  assert.equal(srv.rateLimitLive("203.0.113.8"), null);
});
test("clientIp: first x-forwarded-for hop wins", () => {
  const req = { headers: { "x-forwarded-for": "198.51.100.1, 10.0.0.1" }, socket: { remoteAddress: "10.0.0.2" } };
  assert.equal(srv.clientIp(req), "198.51.100.1");
  assert.equal(srv.clientIp({ headers: {}, socket: { remoteAddress: "10.0.0.2" } }), "10.0.0.2");
});
test("garments: three bundled garments with local images", () => {
  const fs = require("node:fs");
  assert.deepEqual(Object.keys(srv.GARMENTS).sort(), ["blackcoat", "cream", "trench"]);
  for (const id of Object.keys(srv.GARMENTS)) assert.ok(fs.existsSync(srv.garmentPath(id)), id);
});
test("badge: never claims LIVE from key presence alone; fallback shows SAMPLE", () => {
  const html = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "public", "index.html"), "utf8");
  assert.ok(!html.includes('b.textContent = "LIVE — real Clothsy API"'));
  assert.match(html, /Clothsy API configured/);
  assert.match(html, /SAMPLE — live API unavailable right now/);
  assert.match(html, /d\.mode === "mock-fallback"\) setBadge\("SAMPLE/);
});
