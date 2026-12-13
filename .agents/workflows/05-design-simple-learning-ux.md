---
description: Thiết kế hệ thống giao diện tối giản, dễ hiểu cho người Việt với Thẻ Chữ 4 Trụ Cột, lộ trình học 5 phút/bài và trải nghiệm ghép bộ kiện + tập viết.
---
# Workflow 05 — Thiết Kế UX Tối Giản & Hệ Thống Sư Phạm (Simple-First)

- **Phụ trách:** `hanzi-ux-pedagogy-designer` (kiểm duyệt triết lý tối giản cùng `hanzi-lead`)
- **Đầu vào:** `.agents/rules/01-simplicity-vietnamese-ux.md`, `data/samples/gold_hanzi_samples.json`, `data/samples/gold_components_samples.json`

## Các bước thực thi

1. **Chốt Kiến trúc Thông tin (`SITE.md` & `docs/UX_PEDAGOGY.md`):**
   - 5 màn hình cốt lõi duy nhất (không phình to tính năng thừa):
     1. **Hôm nay học gì (Home / Lộ trình 5 phút):** 1 nút "Học ngay" dẫn vào cụm 3–5 chữ cùng họ bộ kiện + nhắc ôn tập SRS.
     2. **Thẻ Chữ 4 Trụ Cột (Character Studio):**
        - *Tab 1 — Lịch sử & Nghĩa:* Thanh trượt tiến hóa 5 thời kỳ + câu chuyện 2 câu + tách biệt nhãn *Lịch sử thật* vs *Mẹo nhớ*.
        - *Tab 2 — Ghép chữ:* Sơ đồ mảnh ghép **Nghĩa phù (xanh ngọc)** + **Thanh phù (cam ấm)** + cây họ chữ liên quan + từ ghép Hán-Việt.
        - *Tab 3 — Phát âm & Hán-Việt:* Đồ thị thanh điệu + nghe chậm/thường + mẹo đặt lưỡi + cầu nối Hán-Việt.
        - *Tab 4 — Tập viết:* Khung ô chữ điền `田` chạy **Hanzi Writer** (xem nét → tô theo → tự viết không gợi ý).
     3. **Xưởng Ghép Chữ (Component Builder Lab):** Trò chơi ghép mảnh Bộ kiện (chọn 1 Nghĩa phù + 1 Thanh phù → tạo thành chữ Hán + nghe phát âm + hiện nghĩa ngay lập tức).
     4. **Phòng Luyện Phát Âm (Pinyin & Tone Lab):** Bảng Pinyin tối giản + phân biệt cặp âm dễ nhầm cho người Việt + bảng quy luật Hán-Việt.
     5. **Kho Bộ Kiện & Nguồn Mở (300 Bộ kiện + Attribution):** Tra cứu nhanh 300 bộ kiện (tách rõ khỏi 214 bộ thủ) + trang ghi công 12 nguồn dữ liệu mở.
2. **Chốt Design System chuẩn Stitch (`DESIGN.md`):**
   - Bảng màu dịu mắt (giấy tuyên ấm `#FAF6EE` + mực đậm `#1C1917` tương phản cao WCAG AA, ấn đỏ `#B91C1C`, Nghĩa phù `#0F766E`, Thanh phù `#C2410C`), font chữ Hán chuẩn nét Khải/Tống rõ nét cho người mới, mã màu 4 thanh điệu + thanh nhẹ có nhãn ký hiệu đi kèm.
   - Ràng buộc 3 lớp hiển thị (Rule 01): không nhồi chữ trên mobile (`375px`).
3. **Thiết kế & Đồng bộ Giao diện bằng Google Stitch (`stitch.cmd`):**
   ```powershell
   stitch.cmd status --flow=design --json
   stitch.cmd upload design DESIGN.md --project <project-id> --json
   stitch.cmd generate screen --project <project-id> --device DESKTOP --title "Character Studio - 4 Pillars" --prompt "<structured prompt>" --json
   stitch.cmd download screen <screen-id> --project <project-id> -o design/stitch/character-studio-desktop.html
   stitch.cmd download screen <screen-id> --project <project-id> --format png -o design/stitch/character-studio-desktop.png
   ```
   - Lưu danh mục Project ID, Design System ID, Screen ID và đường dẫn tham chiếu vào `design/stitch/manifest.json`.

## QA Gate 5
- Có đủ `DESIGN.md` (`stitch.cmd status --flow=design --json` báo `designMd.valid = true`), `SITE.md`, `docs/UX_PEDAGOGY.md` và bản tham chiếu trong `design/stitch/`.
- Kiểm tra trên màn hình Stitch/prototype: người mới mở Thẻ Chữ thấy ngay chữ, Pinyin, Hán-Việt, nghĩa 1 dòng và 4 tab rõ ràng mà không phải cuộn tìm.
- Phân biệt màu sắc + biểu tượng rõ ràng giữa Nghĩa phù vs Thanh phù, và Lịch sử thật vs Mẹo nhớ.
