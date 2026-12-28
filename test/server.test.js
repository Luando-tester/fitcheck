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
test("clientIp: last (proxy-appended) x-forwarded-for hop wins", () => {
  const req = { headers: { "x-forwarded-for": "198.51.100.1, 10.0.0.1" }, socket: { remoteAddress: "10.0.0.2" } };
  assert.equal(srv.clientIp(req), "10.0.0.1");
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

// BUG 1: sizeSuggestion accepts negative measurements and produces impossible BMI values.
// Negative weight gives a negative BMI (< 18.5) so it always returns "S" with a
// note that reads e.g. "BMI ~-22.5" — a physically impossible value presented as fact.
test("size suggestion: rejects non-positive height or weight", () => {
  // negative weight -> negative BMI -> wrong size + misleading note
  const negW = srv.sizeSuggestion({ heightCm: 170, weightKg: -65 });
  assert.notEqual(negW.suggested, "S",
    "negative weight must not compute BMI; got: " + JSON.stringify(negW));
  assert.ok(!/BMI ~-?[0-9]/.test(negW.note),
    "note must not claim a BMI value for negative weight; got: " + negW.note);
  // negative height -> sign cancelled in (h/100)^2 so BMI looks valid but input is nonsense
  const negH = srv.sizeSuggestion({ heightCm: -170, weightKg: 65 });
  assert.ok(!/BMI ~-?[0-9]/.test(negH.note),
    "note must not claim a BMI value for negative height; got: " + negH.note);
  // zero height would divide-by-zero; already guarded by existing `if (h && w)` path
});

// BUG 2: clientIp() trusts the first x-forwarded-for hop, which the client controls.
// On Vercel the actual client IP is appended last; reading the first hop lets a single
// attacker rotate fake IPs and exhaust the per-IP hourly limit and the daily cap.
test("clientIp: uses last x-forwarded-for hop (proxy-appended), not first (client-controlled)", () => {
  // Vercel appends the real IP as the rightmost hop:  "<spoofed>, <real>"
  const req = {
    headers: { "x-forwarded-for": "1.2.3.4, 198.51.100.99" },
    socket: { remoteAddress: "10.0.0.1" },
  };
  assert.equal(srv.clientIp(req), "198.51.100.99",
    "clientIp must return the last XFF hop, not the client-supplied first hop");
});

test("rate limit: spoofed x-forwarded-for first hop cannot bypass per-IP cap", () => {
  // With the fixed clientIp (last hop), rotating the FIRST hop must not circumvent limits.
  // Simulate 4 requests that all share the same last-hop (real) IP but differ in first hop.
  const makeReq = (firstHop, lastHop) => ({
    headers: { "x-forwarded-for": `${firstHop}, ${lastHop}` },
    socket: { remoteAddress: "10.0.0.1" },
  });
  const realIp = "198.51.100.42";
  // First 3 must pass (PER_IP_HOUR = 3 in test env, same module-level state)
  // We use a fresh IP not seen by prior tests to avoid cross-test contamination.
  for (let i = 0; i < 3; i++) {
    const result = srv.rateLimitLive(srv.clientIp(makeReq("5.5.5." + i, realIp)));
    assert.equal(result, null, `request ${i + 1} should be allowed`);
  }
  // 4th request with a *different* first hop but the same last (real) IP must be blocked.
  const blocked = srv.rateLimitLive(srv.clientIp(makeReq("9.9.9.9", realIp)));
  assert.match(blocked, /Limit of 3/, "4th request from same real IP must be rate-limited even with a spoofed first hop");
});

// BUG 3: readBody() continued accumulating chunks after rejecting (> 5 MB);
// the 'data' listener was never removed, so the 5 MB check was not a memory ceiling.
test("readBody: stops accumulating / removes data listener after 5 MB limit", async () => {
  const { EventEmitter } = require("node:events");
  const fakeReq = new EventEmitter();
  const p = srv.readBody(fakeReq);
  fakeReq.emit("data", Buffer.alloc(3 * 1024 * 1024));
  fakeReq.emit("data", Buffer.alloc(3 * 1024 * 1024)); // crosses limit -> reject
  assert.equal(fakeReq.listenerCount("data"), 0, "data listener must be removed after limit exceeded");
  await assert.rejects(p, /over 5 MB/);
});
test("readBody: resolves normal body", async () => {
  const { EventEmitter } = require("node:events");
  const fakeReq = new EventEmitter();
  const p = srv.readBody(fakeReq);
  fakeReq.emit("data", Buffer.from('{"ok":'));
  fakeReq.emit("data", Buffer.from("true}"));
  fakeReq.emit("end");
  assert.equal(await p, '{"ok":true}');
});
