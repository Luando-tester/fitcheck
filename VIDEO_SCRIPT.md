# FitCheck — kịch bản demo video 1–3 phút

Quay màn hình + giọng máy tiếng Anh, không facecam, không giọng thật.
Mục tiêu ~2 phút. Cảnh **[MOCK OK]** quay được ngay không cần key;
cảnh **[NEEDS KEY]** cần server live (key đã về 11/12, Luân set env trên host). Quay 1 lượt liên tục ở chế độ
live là tốt nhất; các cảnh mock chỉ để tập khung hình trước.

Chuẩn bị trước khi quay:
- Ảnh người mẫu hợp lệ (người lớn, chính diện, toàn thân, ≤4 MB) — dùng
  ảnh stock có quyền dùng hoặc ảnh Luân tự chụp không lộ mặt cũng được.
- Ảnh sản phẩm thật cho 3 garment: ĐÃ đóng gói local `public/garments/{trench,cream,blackcoat}.jpg` (11/12).
- Server chạy live, badge hiện "LIVE — Clothsy API thật".
- Số đo mẫu cố định: cao 170, nặng 65, size thường mặc M → BMI ~22.5 →
  gợi ý M (khớp size thường mặc, câu chuyện sạch).

## Cảnh 1 — Vấn đề (0:00–0:20) [MOCK OK]

Hình: trang FitCheck, lia chậm qua 3 garment + giá.
Giọng máy:
> "Buying clothes online means guessing twice: how will this look on me,
> and which size should I order? Wrong guesses become returns. FitCheck
> answers both questions in one step."

## Cảnh 2 — Upload + consent (0:20–0:45) [MOCK OK khung hình, quay thật khi live]

Hình: chọn ảnh, preview hiện, tick ô consent, nút "Thử đồ" sáng lên.
Giọng máy:
> "The shopper uploads their own photo and confirms consent — eighteen
> plus, their own picture, permission to process. No consent, no try-on.
> The button stays disabled until both are there."

## Cảnh 3 — Chọn đồ + nhập số đo (0:45–1:05) [MOCK OK]

Hình: chọn trench coat nâu thắt đai 1.290.000đ, nhập 170 / 65 / M.
Giọng máy:
> "Pick a garment, enter height, weight, and your usual size. FitCheck
> turns that into a size recommendation, shown right next to the result."

## Cảnh 4 — Try-on live (1:05–1:40) [NEEDS KEY]

Hình: bấm "Thử đồ", dòng trạng thái "Đang gọi Clothsy", chờ thật (sync
tối đa ~55s — nếu chờ lâu, cắt jump-cut có ghi chú thời gian thật, không
giả vờ nhanh). Kết quả AI hiện ra, nhãn AI-generated.
Giọng máy:
> "One click sends the photo through our server to the Clothsy AI try-on
> API. The API key never reaches the browser. And here is the shopper,
> wearing the jacket — labeled as AI-generated, as it should be."

## Cảnh 5 — Gợi ý size + quyết định mua (1:40–2:00) [NEEDS KEY cho ảnh thật]

Hình: zoom dòng gợi ý size dưới ảnh kết quả (BMI ~22.5 → size M).
Giọng máy:
> "Below the image: BMI about 22.5, recommended size M — matching the
> size they usually wear. How it looks, and which size to order, in one
> confident answer."

## Cảnh 6 — Kết / e-commerce fit (2:00–2:20) [MOCK OK]

Hình: quay lại toàn trang, badge LIVE, 3 garment.
Giọng máy:
> "FitCheck is built to drop into a product page: zero-dependency
> server, server-side keys, honest mock mode for development. Fewer
> guesses, fewer returns. That's FitCheck."

Tổng lời thoại ~230 từ ≈ 1:50–2:10 tuỳ tốc độ giọng máy + thời gian chờ
try-on (jump-cut nếu cần). Trong giới hạn 1–3 phút.

## Screenshot cần chụp (cho Devpost gallery)

1. [NEEDS KEY] Ảnh kết quả try-on thật cạnh ảnh gốc (before/after) —
   ảnh bìa gallery.
2. [NEEDS KEY] Toàn trang ở chế độ LIVE với kết quả + gợi ý size hiện rõ.
3. [MOCK OK] Bước upload + consent, nút bị disable trước khi tick
   (chứng minh consent gate).
4. [MOCK OK] Chọn garment + nhập số đo.
5. [MOCK OK] Badge MOCK vs LIVE (chứng minh không giả kết quả AI) —
   chụp cả 2 trạng thái nếu được.
6. [NEEDS KEY] Kết quả try-on thứ hai với garment khác (trench kem hoặc
   áo khoác đen) để gallery có đa dạng — tốn thêm 1 credit.
