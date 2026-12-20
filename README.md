# FitCheck — AI Virtual Try-On with Size Recommendation

**HackTheFashion Global'26 · E-Commerce Integration track · Solo entry**
Live demo: https://fitcheck-one-teal.vercel.app · Video: https://youtu.be/569hS-m2upU

FitCheck lets a shopper see a garment on their own photo **and** get a size
recommendation in the same step — attacking the two reasons people return
clothes bought online: "it didn't look like that on me" and "wrong size."
The result card closes the loop with an "Add to cart — size M" action using
the recommended size.

## How it works

1. Upload your photo (JPEG/PNG ≤ 4 MB) and tick the consent gate
   (18+, your own photo, consent to processing). The try-on button stays
   disabled until both are present.
2. Pick one of three demo garments (photos bundled locally, never hotlinked).
3. Enter height, weight and your usual size — FitCheck computes a BMI-based
   size suggestion (S/M/L/XL) shown next to the try-on result.
4. The server sends the photo to the **Clothsy AI Try-on API** and returns the
   AI-generated result, labeled as AI-generated. Real try-ons completed
   end-to-end in ~18s (11 Dec) and 22.9s through the deployed site (17 Dec).

## Architecture

- **Zero-dependency Node.js server** (Node 18+, built-in `http`/`fetch` —
  no `npm install`, nothing to break on a free host).
- **Server-side Clothsy integration**: the API key lives only in an
  environment variable and never reaches the browser. Flow:
  `POST /images` (person + garment upload) → `POST /tryons` with a UUID
  `Idempotency-Key` (safe retries, no double-charged credits) and
  `consent: true` → poll `GET /tryons/{id}`. The server answers
  asynchronously (`processing` + client polling via `/api/tryon-status`) so a
  20–60s try-on never hangs on one long request or a serverless timeout.
- **Honest mock/live modes**: without `CLOTHSY_API_KEY` the same codebase runs
  in clearly-labeled mock mode (full flow, real size suggestion, UI states
  plainly that no AI image was generated). `/api/health` reports the mode.
  If live try-on is busy, the demo shows a labeled sample result with the
  reason instead of an error page.
- **Credit guardrails**: live try-ons are rate-limited per shopper IP
  (3/hour, via `x-forwarded-for` behind the host proxy) with a 20/day global
  cap, so a public test link cannot drain the credit balance.
- **Privacy**: in mock mode the photo never leaves the browser; in live mode
  it goes browser → this server → Clothsy and is not stored by FitCheck.

## Run it

```bash
node server.js            # mock mode, http://localhost:8137
CLOTHSY_API_KEY=... node server.js   # live mode
npm test                  # unit tests (size suggestion, rate limit, client IP)
```

## Roadmap

Per-brand size charts replacing the BMI heuristic, before/after comparison
slider, real catalog integration, and an embeddable widget for storefronts
with per-store keys kept server-side.

## License

MIT — see [LICENSE](LICENSE). Garment photos are from Clothsy's official demo.
