---
description: Lập trình ứng dụng web học tiếng Trung tích hợp Hanzi Writer, Xưởng Ghép Bộ Kiện tương tác, luyện phát âm Pinyin/Hán-Việt và ôn tập SRS với JSON chunks <= 400 KB.
---
# Workflow 06 — Xây Dựng App & Phòng Tập Viết Hanzi Writer

- **Phụ trách:** `hanzi-app-qa-builder` (phối hợp review UX với `hanzi-ux-pedagogy-designer`)
- **Đầu vào:** `DESIGN.md`, `SITE.md`, `data/curated/**`, `data/raw/makemeahanzi/` (hoặc `hanzi-writer-data`)

## Các bước thực thi (Windows PowerShell 5.1)

1. **Khởi tạo ứng dụng web tối giản chuẩn Vercel tại `app/` & `vercel.json`** (Vite + React + TypeScript + Tailwind CSS, ánh xạ chính xác token từ `DESIGN.md` & màn hình Stitch tại `design/stitch/`, triển khai tĩnh siêu nhanh trên Vercel Edge CDN):
   - Cài đặt `hanzi-writer` và `hanzi-writer-data` (`npm.cmd install hanzi-writer hanzi-writer-data`).
   - Đóng gói dữ liệu sạch từ `data/curated/` hoặc `data/samples/` sang `app/public/data/` thành các chunk `<= 400 KB` (`hanzi_chunk_01.json`, `components_core.json`, `sources_attribution.json`, `strokes/<char>.json`).
   - Cấu hình `vercel.json` ở thư mục gốc (`buildCommand`, `outputDirectory`, `rewrites` SPA, security headers & cache headers cho `/data/*`).
2. **Xây dựng 4 module học tập cốt lõi:**
   - **EtymologyTimeline:** Thanh trượt 5 thời kỳ Giáp cốt → Khải thư, hiển thị hình tự hình cổ + giải thích ngắn + thẻ phân biệt *Lịch sử thật* vs *Mẹo nhớ*.
   - **ComponentComposer:** Sơ đồ trực quan hóa cây IDS (`scripts/ids_parser.py` output), tô màu Nghĩa phù vs Thanh phù, và **Xưởng Ghép Chữ chọn mảnh** cho người học tự ghép thành chữ.
   - **PhoneticsHanVietCard:** Biểu đồ 4 thanh điệu + phát âm chuẩn (tốc độ 1.0x và 0.65x) + bảng cầu nối Hán-Việt & cảnh báo False Friends.
   - **HanziWritingPad:** Khung lưới chữ điền `田` dùng `hanzi-writer` tải nét cục bộ từ `/data/strokes/<char>.json` với 3 chế độ: *Xem bút thuận* → *Tô theo nét mờ* → *Tự viết kiểm tra lỗi nét*.
3. **Hệ thống ôn tập SRS nhẹ (localStorage):**
   - Lưu tiến độ từng chữ (đang học / đã nắm vững, số lần ghép đúng, số lần viết đạt) hoàn toàn cục bộ, không bắt buộc đăng nhập phức tạp.
4. **Kiểm tra build, lint & unit tests (Windows PowerShell 5.1):**
   ```powershell
   python scripts/hanzi_cli.py validate-release; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   Set-Location app; npm.cmd run typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   npm.cmd run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   npm.cmd run test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   npm.cmd run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```

## QA Gate 6
- `typecheck`, `lint`, `test`, `build` và `validate-release` PASS 100%.
- `vercel.json` hợp lệ, không có `data/raw/` trong `app/public/`, mọi tệp trong `app/public/data/` `<= 400 KB`.
- `HanziWritingPad` hoạt ảnh và chấm nét chính xác trên bộ chữ mẫu (`日`, `明`, `休`, `青`, `清`, `晴`).
- Giao diện mobile (`375px`) và desktop (`1280px`) khớp token `DESIGN.md`, sạch, thoáng, không tràn chữ.
