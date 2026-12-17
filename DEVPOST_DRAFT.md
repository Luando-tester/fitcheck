# FitCheck — Devpost draft (HackTheFashion Global'26)

> Track: E-Commerce Integration · Solo · Deadline 01/01/2027 06:45 VN
> Cập nhật 12/12: live try-on đã verify 11/12. Xoá phần tự chấm ở cuối trước khi nộp; còn thiếu screenshot/video/test link (xem SUBMISSION_CHECKLIST.md).

## Elevator pitch

FitCheck lets shoppers see a garment on their own photo *and* get a size
recommendation in the same step — attacking the two reasons people return
clothes bought online: "it didn't look like that on me" and "wrong size."

## Inspiration

Online fashion returns are mostly a fit-confidence problem. Product photos
show the garment on a model, size charts are abstract numbers, and the
shopper is left guessing twice: how will this look on *my* body, and which
size should I order? Virtual try-on solves the first guess; almost nobody
pairs it with the second. FitCheck combines Clothsy AI try-on with an
instant size suggestion so the shopper gets one confident answer instead
of two separate guesses.

## What it does

A single-page shopping experience, built the way a store would embed it on
a product page:

1. **Upload your photo** — JPEG/PNG up to 4 MB, with an explicit consent
   step (18+, your own photo, consent to processing). The try-on button
   stays disabled until both photo and consent are present.
2. **Pick a garment** — three demo products with prices (tan belted trench
   1,290,000đ, cream cropped trench 890,000đ, black double-breasted coat
   1,490,000đ; garment photos from Clothsy's official demo, bundled
   locally so the catalog never depends on a hotlinked URL).
3. **Enter height, weight, and your usual size** — FitCheck computes a
   BMI-based size recommendation (S/M/L/XL) and shows it next to the
   try-on result, so "how it looks" and "which size to order" arrive
   together.
4. **See yourself wearing it** — the server sends the photo to the Clothsy
   Try-on API and returns the AI-generated result image, labeled as
   AI-generated. In live testing on 11 Dec, one real try-on completed
   end-to-end in about 18 seconds.

The app also runs in a clearly-labeled **mock mode** with no API key: the
full flow works, the size suggestion is real, and the UI states plainly
that no AI image was generated. That made the whole experience buildable
and testable before API access arrived.

## How we built it

- **Zero-dependency Node.js server** (Node 18+, built-in `http` and
  `fetch` — no `npm install`, nothing to break on a free host).
- **Server-side Clothsy integration**: the API key lives only in an
  environment variable and never reaches the browser. The server uploads
  the shopper's photo via `POST /images`, then calls `POST /tryons/sync`
  with a UUID `Idempotency-Key` (safe retries, no double-charged credits)
  and `consent: true`, and returns the result URL to the page.
- **Mock/live auto-switch**: presence of `CLOTHSY_API_KEY` flips the same
  codebase from mock to live; a `/api/health` endpoint reports the mode
  and the UI badge shows MOCK or LIVE so nobody mistakes a mock result
  for a real one.
- **Guardrails from the API contract**: 4 MB image cap enforced in the
  browser and again on the server, request body size limit, API errors
  surfaced to the shopper instead of hanging.
- **Privacy by default**: in mock mode the photo never leaves the
  browser; in live mode it goes browser → our server → Clothsy, and is
  not stored by FitCheck.

## Challenges we ran into

- **API access timing**: the Clothsy key was requested on day one but
  arrived days later, so the entire experience had to be built and
  verified against the documented API contract first — hence the
  mock/live design, which turned out to be a feature: the demo can never
  silently fake a result.
- **Consent and safety UX**: try-on of a real person's photo needs the
  consent gate to be unmissable but not annoying — solved by tying it
  directly to enabling the try-on button.
- **Honest sizing**: BMI alone is a crude size predictor. We present it
  as a suggestion next to the shopper's usual size rather than an
  authoritative answer, and the roadmap replaces it with per-brand size
  charts.

## Accomplishments that we're proud of

- A complete, honest try-on shopping flow — upload, consent, garment
  pick, size suggestion, result — in one small codebase with zero
  dependencies.
- The mock/live architecture: identical UX with or without API access,
  and a UI that never passes a mock off as AI output.
- A verified live try-on: real person photo + trench coat through the Clothsy API, result image returned in ~18 seconds for exactly 1 credit (11 Dec), with rate limits (3/hour/IP, 20/day) so a public test link cannot drain the credit balance.

## What we learned

- Pairing try-on with sizing changes the product story: the output is not
  a fun image, it's a purchase decision with both uncertainties reduced.
- Building against a documented API contract before the key arrives is
  viable if the mock is honest about what it is.
- Live testing surfaced real contract details the docs alone did not: demo garment URLs can 404, the API does not accept WebP garment images (JPEG/PNG only), and sync try-on latency (~18s) is fine without async polling.

## What's next for FitCheck

- Real product catalog integration (garment photos + per-brand size
  charts replacing the BMI heuristic).
- Before/after comparison slider and an "add to cart — size M" call to
  action to close the loop from confidence to checkout.
- Embeddable widget version for existing storefronts (the E-Commerce
  Integration track's natural endpoint), with per-store API keys kept
  server-side.
- Async try-on with progress (poll `GET /tryons/{id}`) instead of the
  blocking sync call, for slow connections.

## Built With

Node.js (zero dependencies), vanilla HTML/CSS/JavaScript, Clothsy AI
Try-on API.

---

## TỰ CHẤM THAM KHẢO — XOÁ TRƯỚC KHI NỘP

Rules không công bố weights (chưa verify được bảng điểm chính thức), nên
chấm theo tiêu chí hackathon thời trang/e-commerce thông thường. Đây là
điểm tự chấm của Muse, không phải điểm giám khảo.

| Tiêu chí | Điểm | Điểm yếu | Cách sửa rẻ nhất |
|---|---|---|---|
| Innovation | 5/10 | Try-on + gợi ý size là combo hợp lý nhưng không mới; BMI là heuristic thô | Đóng khung "fit confidence": hiện size gợi ý ngay cạnh ảnh kết quả + hướng dẫn khi nằm giữa 2 size; thêm slider before/after |
| Technical execution | 7/10 | Live try-on đã verify 11/12 (~18s, 1 credit), ảnh garment thật đóng gói local, rate-limit chống đốt credit, mock test lại 12/12 pass (health + 3 ảnh 200) — nhưng chưa test trọn vẹn qua UI trên test link public | Deploy free + 1 lượt live qua app + screenshot kết quả |
| UX/design | 5.5/10 | Consent rõ, garment là ảnh thật, nhưng giao diện plain, ảnh garment 240px hơi mờ, UI tiếng Việt | UI tiếng Anh (hoặc song ngữ), loading có tiến trình, before/after slider |
| Business / e-commerce fit | 7/10 | Đánh đúng đau trả hàng/sai size, có giá, câu chuyện widget nhúng store rõ; chưa có cart/checkout | Thêm CTA "Add to cart — size M" (mock cũng được) + khung giảm returns, KHÔNG bịa số liệu |
| Presentation | 4/10 hiện tại → 7 đạt được | Chưa có screenshot kết quả thật, chưa video | Quay video theo VIDEO_SCRIPT.md sau khi live, screenshot kết quả thật |

**Tổng ~5.9/10 hiện tại (chấm lại 12/12 sau live test).** Điểm yếu lớn
nhất giờ là Presentation: chưa có screenshot kết quả thật, video, và test
link public. Đó là 3 việc còn lại trước mốc 30/12, không cần thêm tính năng.
