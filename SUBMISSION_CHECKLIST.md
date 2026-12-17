# FitCheck — checklist nộp HackTheFashion Global'26

Deadline cứng: **01/01/2027 06:45 VN**. Mốc 2-day rule: gói sẵn sàng
trước **30/12/2026 06:45 VN**. Giải theo rules $10,000 tổng
(1st $5,000 / 2nd $3,000 / 3rd $2,000) — trang chính ghi $5,000,
rules thắng thế, nhưng đừng hứa chắc con số nào trong bài nộp.
Yêu cầu nộp: repo + screenshots + demo video 1–3 phút + test link.

## Bước 1 — Key vào Secure Vault [LUÂN] ✅ XONG 11/12

- [x] Luân paste key Clothsy (đã về email 11/12, 100 credits) vào link
      Secure Vault Muse đã gửi. Không gửi key qua chat.
- [x] Muse xác nhận connector custom.clothsy đã nối (không đọc/hiện key).
      Helper: `~/workspace/custom-connectors/custom.clothsy/bin/clothsy.py`
      (upload/tryon/poll, key qua surrogate, không lộ key).

## Bước 2 — Gắn key, test live [MUSE] ✅ AUTH + LIVE TEST XONG 11/12

- [x] Auth verified miễn phí: upload ảnh qua helper trả 201 + img id
      (key đúng, placement Bearer đúng). Upload không tốn credit.
- [x] Test live đúng 1 try-on thành công 11/12 (~18 giây, tốn 1/100
      credits, còn ~99): ảnh người + garment trench coat lấy từ demo
      chính thức clothsyai.fabricvton.com, convert JPEG, upload lấy id.
      Try-on id `574b139a-9a11-42c1-8be6-99f60b6d03ba`, resultUrl
      (sống 24h, poll lại lấy link mới):
      https://api.clothsyai.fabricvton.com/i/Y214aXNjamRzMDQya3A5MGVyZ2Zjcjl5bS4xNzk3MDY3ODQ2.7pDCFCZEvnozMVKNViSdLJDxb72
- [x] Xác nhận 3 URL garment placeholder (`clothsyai.fabricvton.com/demo/*.jpg`)
      đều 404 — chết thật, đừng dùng. Garment mẫu chính thức sống ở
      `clothsyai.fabricvton.com/tryon/coats/garment-1.webp` (WebP, phải
      convert JPEG/PNG trước khi upload; API không nhận WebP).
- [x] Thay 3 garment placeholder: XONG 11/12 chiều — server không
      còn dùng URL demo 404; garment đóng gói local
      `public/garments/{tee,dress,jacket}.jpg`, live mode upload file qua
      `POST /images` lấy `garmentImageId`, UI hiện ảnh thật (thiếu file
      thì fallback ô màu + live trả 503 rõ ràng, không tốn credit).
      3 file ảnh thật đã đóng gói 11/12 ~18:30: lấy từ demo chính thức
      clothsyai.fabricvton.com/#demo (coats/garment-{1,3,6}.webp → JPEG
      240px, 12–16KB/file) thành public/garments/{trench,cream,blackcoat}.jpg.
      Demo chính thức CHỈ có 6 mẫu áo khoác/trench (verify live 11/12:
      tops/dresses/jackets đều 404) nên catalog đổi từ tee/dress/jacket
      sang 3 trench/coat, tên + giá demo cập nhật khớp ở server/UI/draft/
      video script. Test mock 11/12: /api/health garmentImages cả 3 true,
      3 route ảnh 200 image/jpeg, mock try-on OK. Ảnh nhỏ 240px — đủ cho
      API (garment-1 đã chạy live thành công) nhưng screenshot gallery sẽ
      hơi mờ; muốn nét hơn thì thay ảnh sản phẩm độ phân giải cao sau.
- [ ] Chạy server với `CLOTHSY_API_KEY` từ vault, kiểm tra `/api/health`
      báo mode live, badge UI hiện LIVE. Lưu ý: key trong Vault chỉ đi
      qua surrogate của connector, server FitCheck deploy ngoài cần key
      dạng env — Luân tự set env trên host, không qua chat.
- [ ] Test try-on qua app tối đa vài credits: 1 lần áo khoác (cảnh
      chính video), 1 lần garment thứ hai (screenshot gallery), giữ
      phần còn lại cho quay video + judges test. Latency thật đã đo
      ~18 giây/try-on sync. Điền placeholder trong DEVPOST_DRAFT.md.
- [x] Sync endpoint chạy tốt (~18s < giới hạn ~45s), chưa cần async.
      Helper tự poll nếu nhận 202.
- [ ] Kiểm tra key không lọt ra browser/log/repo (grep trước khi push).

## Bước 3 — Deploy free lấy test link [MUSE, Luân tạo acc nếu host đòi]

- [ ] Chọn host free còn slot (Railway Free đã kín GhostQA — Vercel/Render
      free hoặc tương đương). Server zero-dependency, chỉ cần env
      `CLOTHSY_API_KEY` + `PORT`.
- [x] Rate-limit chống đốt credit: XONG 11/12 chiều — live mode giới
      hạn 3 lượt/giờ/IP (`TRYON_PER_IP_HOUR`) + trần 20 lượt/ngày toàn
      cục (`TRYON_DAILY_CAP`), mock không giới hạn; đã test: lượt 4
      trong giờ bị chặn 429, IP khác vẫn qua. Deploy public live được,
      ghi rõ trong Devpost test link là live có rate-limit.
- [ ] Mở test link từ ngoài, chạy thử 1 lượt trọn vẹn.

## Bước 4 — Screenshot + video [MUSE]

- [ ] Chụp 6 screenshot theo danh sách cuối VIDEO_SCRIPT.md.
- [ ] Quay video theo VIDEO_SCRIPT.md (~2 phút, màn hình + giọng máy,
      không facecam). Cảnh try-on quay live thật; chờ lâu thì jump-cut
      ghi chú thời gian thật.
- [ ] Upload YouTube bằng donguyenthanhluan123@gmail.com, để Public,
      kiểm tra link mở được không cần đăng nhập.

## Bước 5 — Repo + Devpost [MUSE chuẩn bị, LUÂN nộp]

- [ ] Đẩy repo public: code + README (cập nhật trạng thái live, bỏ ghi
      chú "key chưa về"), không chứa key/dataset thừa. Chạy scan secret
      trước khi push.
- [ ] Điền Devpost từ DEVPOST_DRAFT.md: xoá phần tự chấm, điền hết
      placeholder `[TODO after key: ...]`, gắn repo + screenshots +
      video + test link, track E-Commerce Integration.
- [ ] Rà lại toàn bộ yêu cầu nộp trên trang hackathon trước khi bấm nộp
      (repo/screenshots/video 1–3 phút/test link) — check kỹ, không nộp
      theo trí nhớ.
- [ ] Luân bấm nộp trước 30/12/2026 06:45 VN (mốc 2-day), chậm nhất
      01/01/2027 06:45 VN. Chụp/xác nhận email submission thành công.

## Rủi ro đã biết

- URL garment demo placeholder đã verify 404 ngày 11/12 → Bước 2 thay
  ảnh thật trước mọi test qua app, đừng đốt credit vào URL chết.
- Test link public đốt credits → quyết định rate-limit/mock ở Bước 3.
- Giải thưởng $5,000 vs $10,000 chưa thống nhất → không ghi số tiền
  giải trong bài nộp.
