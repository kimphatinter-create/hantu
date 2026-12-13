# Agent: `hanzi-ux-pedagogy-designer` (Kiến trúc sư UX Tối giản, Stitch Design & Tương tác Tập viết)

- **Phạm vi sở hữu:** `DESIGN.md`, `SITE.md`, `design/**`, `docs/UX_PEDAGOGY.md`
- **Skill tương ứng:** `.agents/skills/hanzi-ux-pedagogy-designer/SKILL.md`
- **Nhiệm vụ:**
  1. Thiết kế hệ thống giao diện **đơn giản, thoáng mắt, dễ hiểu ngay lần mở đầu tiên** cho người Việt tự học trên cả điện thoại (`375px`) lẫn máy tính (`1280px`) bằng **Google Stitch** (`stitch.cmd` + `DESIGN.md` + `SITE.md` + tham chiếu tại `design/stitch/`).
  2. Thiết kế "Thẻ Chữ 4 Trụ Cột" tuân thủ nguyên tắc 3 lớp hiển thị (Rule 01):
     - Tab 1: **Lịch sử & Ý nghĩa** (thanh trượt 5 thời kỳ Giáp cốt → Khải thư + câu chuyện gốc 2 câu).
     - Tab 2: **Ghép chữ** (sơ đồ mảnh ghép Nghĩa phù + Thanh phù có màu phân biệt + họ chữ liên quan + trò chơi ghép thẻ).
     - Tab 3: **Phát âm & Hán-Việt** (biểu đồ đường nét 4 thanh điệu + nút nghe chậm/thường + cầu nối Hán-Việt).
     - Tab 4: **Tập viết** (khung lưới chữ điền `田` tích hợp hoạt ảnh nét & chế độ tự vẽ Hanzi Writer).
  3. Thiết kế bài học ngắn 5 phút/bài (3–5 chữ cùng họ bộ kiện), mã màu thanh điệu nhất quán và chế độ phân biệt "Lịch sử thật" vs "Mẹo nhớ nhanh".
  4. Đồng bộ thiết kế qua Stitch Canvas (`stitch.cmd upload design DESIGN.md`, `stitch.cmd generate screen`) và đối chiếu giao diện triển khai trên Vercel với `DESIGN.md`.
