# FitCheck — HackTheFashion Global'26 (mock + live đã verify)

- **Project:** FitCheck, track **E-Commerce Integration**, team PepperResearch (solo).
- **Deadline nộp:** 01/01/2027 06:45 VN. **Giải (theo rules):** $10,000 tổng (1st $5,000 / 2nd $3,000 / 3rd $2,000).
- **Nộp gì:** repo + screenshots + video demo 1–3 phút + test link.
- **Trạng thái (12/12):** key Clothsy đã về 11/12 (100 credits, còn ~99), live try-on qua API đã thành công 11/12 (~18s, tốn 1 credit). 3 ảnh garment thật đóng gói local ở `public/garments/` (trench/cream/blackcoat). Mock chạy không cần key; live cần env `CLOTHSY_API_KEY` do Luân tự set trên host (không qua chat). Rate-limit live: 3 lượt/giờ/IP, trần 20 lượt/ngày.

## Clothsy Try-on API — đã tra docs thật (10/12)

Nguồn: https://clothsyai.fabricvton.com/docs/api (Introduction, SDK, Create try-on, Custom store).

- Base URL: `https://api.clothsyai.fabricvton.com/api/v1` — auth `Authorization: Bearer <key>` **chỉ gọi từ server**, không bao giờ để key lọt ra browser.
- Flow: `POST /images` (upload JPEG/PNG ≤ 4 MB, free, trả `{id, expiresAt}`, id dùng được 24h) → `POST /tryons` với `{personImageId|personImageUrl, garmentImageId|garmentImageUrl, title?, consent: true}` + header `Idempotency-Key` (8–128 ký tự, UUID) → 202 `{id, pollUrl}` → poll `GET /tryons/{id}` mỗi 2–3s tới `status: success|failed`, lấy `resultUrl` (xem được 24h). Hoặc `POST /tryons/sync` — chặn ~55s, trả thẳng kết quả.
- Giá: **1 credit / 1 try-on xong**; fail được hoàn credit. Tài khoản mới có **20 free credits**. Giới hạn 12 try-on/phút.
- SDK chính thức: `clothsy-ai` (TypeScript, Node 18+). Server này dùng HTTP trực tiếp để không cần `npm install`.
- Consent bắt buộc: người trong ảnh phải là người lớn, là ảnh của chính họ, và đồng ý cho xử lý ảnh.

## Chạy mock (không cần key)

```bash
node server.js          # mặc định port 8137 -> http://localhost:8137
```

- Trang cho upload ảnh người + chọn 1 trong 3 mẫu áo + nhập size → bấm "Thử đồ".
- Ở chế độ mock, server trả kết quả giả sau ~2s: ảnh người dùng upload (hiện lại kèm nhãn MOCK) + gợi ý size. **Không có ảnh AI thật nào được tạo ra ở chế độ này** — nhãn MOCK ghi rõ trên giao diện.
- Ảnh upload ở mock không rời khỏi máy chạy server (chỉ lưu tạm trong RAM của request).

## Bật live

```bash
CLOTHSY_API_KEY=<key> node server.js
```

Server tự chuyển sang live: upload ảnh lên `POST /images`, gọi `POST /tryons/sync` (chờ tối đa ~55s), trả `resultUrl` thật về trang. Key chỉ nằm trong biến môi trường, không commit, không gửi ra browser.

## Còn thiếu trước khi nộp

1. Deploy lên host free để có test link public (Railway Free đã kín slot GhostQA — cần host khác, vd Vercel/Render free); Luân tự set env key trên host.
2. Test 1 lượt try-on trọn vẹn qua app live trên test link (tốn 1 credit).
3. Chụp screenshots + quay video demo 1–3 phút (màn hình + giọng máy, không facecam) theo VIDEO_SCRIPT.md.
4. Đẩy repo public (scan secret trước) + điền Devpost từ DEVPOST_DRAFT.md; Luân bấm nộp trước 30/12/2026 06:45 VN.
