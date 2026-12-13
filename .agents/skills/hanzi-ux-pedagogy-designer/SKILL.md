---
name: hanzi-ux-pedagogy-designer
description: Thiết kế giao diện tối giản bằng Google Stitch cho người Việt tự học tiếng Trung với 4 trụ cột (Lịch sử & Nghĩa, Ghép bộ kiện, Phát âm & Hán-Việt, Tập viết Hanzi Writer) và bài học 5 phút.
---
# Skill: Thiết Kế UX Tối Giản & Stitch Design (`hanzi-ux-pedagogy-designer`)

1. Tuân thủ nghiêm Rule 01 (Simple-First UX):
   - Tối đa 3 lớp thông tin hiển thị ngay trên màn hình; phần học thuật chuyên sâu mặc định thu gọn.
   - Bắt buộc dùng nhãn tiếng Việt bình dân song song thuật ngữ Hán học (*Mảnh gợi nghĩa*, *Mảnh gợi âm*, *Vẽ lại sự vật*, *Ghép 2 hình*).
2. Chuẩn hóa **Thẻ Chữ 4 Trụ Cột**:
   - Tab 1 (mặc định mở): **Lịch sử & Ý nghĩa** — thanh trượt 5 thời kỳ Giáp cốt → Khải thư + 2 câu giải thích gốc.
   - Tab 2: **Ghép chữ** — mảnh Nghĩa phù (màu xanh ngọc `#0F766E`) + mảnh Thanh phù (màu cam ấm `#C2410C`) + cây họ chữ + bài tập ghép mảnh.
   - Tab 3: **Phát âm & Hán-Việt** — đồ thị 4 thanh điệu + nút nghe chuẩn/chậm + cầu nối Hán-Việt.
   - Tab 4: **Tập viết** — ô chữ điền `田` tích hợp hoạt ảnh nét & quiz tự vẽ `hanzi-writer`.
3. Mã màu thanh điệu nhất quán toàn app (Thanh 1: đỏ/cam, Thanh 2: xanh lá, Thanh 3: xanh dương, Thanh 4: tím, Thanh nhẹ: xám trung tính) và luôn có nhãn chữ/ký hiệu đi kèm cho người mù màu.
4. Thiết kế & đồng bộ bằng **Google Stitch CLI** (`stitch.cmd` trên Windows PowerShell 5.1):
   - Soạn `DESIGN.md` (6 phần chuẩn Stitch), `SITE.md` (5 màn hình + lộ trình) và `docs/UX_PEDAGOGY.md`.
   - Kiểm tra hợp lệ `DESIGN.md` (`stitch.cmd status --flow=design --json`), đồng bộ thiết kế (`stitch.cmd upload design DESIGN.md --project <id>`), sinh màn hình Desktop `1280px` & Mobile `375px` (`stitch.cmd generate screen`) và lưu bản tham chiếu tại `design/stitch/` trước khi bàn giao cho `hanzi-app-qa-builder`.
