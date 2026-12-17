# FitCheck — deploy free lên Render (test link)

Chuẩn bị sẵn 17/12/2026. Host chọn: **Render free web service** —
không cần thẻ, chạy Node server thường trực (try-on sync chờ ~18–55s
nên KHÔNG dùng Vercel serverless: timeout Hobby ~10s sẽ cắt giữa
chừng). Railway Free giữ nguyên cho GhostQA + Sentinel, không thêm
service tốn $5 credits/tháng. Nhược điểm Render free: ngủ sau ~15
phút không traffic, lần vào đầu chờ dậy ~30–60s — ghi chú này vào
Devpost test link để giám khảo không tưởng link chết.

## Đã chuẩn bị sẵn (Muse)

- `render.yaml` — Blueprint: web service free, `node server.js`,
  health check `/api/health`, env `TRYON_PER_IP_HOUR=3`,
  `TRYON_DAILY_CAP=20`, `CLOTHSY_API_KEY` để trống (sync: false,
  Render hỏi lúc tạo service).
- `package.json` — start script + Node >=18, zero dependency.
- `.gitignore` — chặn .env/log lọt vào repo.
- App test mock keyless 17/12 PASS: `/api/health` mode mock, 3 ảnh
  garment 200 image/jpeg, `POST /api/tryon` mock trả size suggestion
  BMI đúng.

## Bước duy nhất cần Luân (1 lần, ~3 phút)

1. Đẩy thư mục này lên repo GitHub public (Muse làm được nếu Luân
   duyệt push; scan secret trước khi push).
2. Vào https://render.com → đăng nhập bằng GitHub → New → Blueprint
   → chọn repo FitCheck → Render đọc `render.yaml` tự tạo service.
3. Khi Render hỏi `CLOTHSY_API_KEY`: paste key Clothsy vào ô env đó
   (chỉ paste trên Render, không qua chat). Bấm Apply/Deploy.
4. Chờ deploy xong, gửi Muse URL `https://fitcheck-xxxx.onrender.com`
   — Muse tự mở test link, kiểm tra `/api/health` báo mode live,
   chạy thử 1 lượt try-on thật (1 credit), rồi điền vào Devpost draft.

Không set key thì app vẫn chạy mock (badge MOCK) — test link chỉ
tính là live khi health báo `"mode":"live"`.
