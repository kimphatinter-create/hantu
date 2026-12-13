# Đặc Tả UX Tối Giản & Sư Phạm 4 Trụ Cột (`UX_PEDAGOGY.md`)

- **Phụ trách:** `hanzi-ux-pedagogy-designer` (phê duyệt tối giản bởi `hanzi-lead`)
- **Công cụ thiết kế giao diện:** Google Stitch (`DESIGN.md` + `SITE.md` + `design/stitch/`)
- **Nền tảng triển khai:** Vercel (`vercel.json` + `app/`)

---

## 1. Luồng Học 5 Phút Cho Người Việt Mới Tinh

Mục tiêu: Người chưa biết một chữ Hán nào vẫn hiểu trọn vẹn **1 cụm 4–6 chữ có liên kết họ hàng** trong 5 phút, nhớ lâu nhờ hiểu gốc thay vì chép phạt:

1. **Phút 0–1 — Bắt đầu từ 1 chữ gốc trực quan (`日` Mặt trời / `青` Màu xanh):**
   - Mở màn hình **Hôm nay**, chỉ thấy **1 nút hành động chính** (*"Học ngay bài 5 phút"*).
   - Thẻ chữ mở ngay **Lớp 1**: Chữ lớn + Pinyin có màu thanh điệu + Âm Hán-Việt (*Nhật — sinh nhật*) + Nghĩa 1 dòng + Câu chuyện 2 câu.
2. **Phút 1–2 — Nhìn chữ biến hóa qua 5 thời kỳ (Tab 1: Lịch sử & Nghĩa):**
   - Kéo hoặc bấm qua 5 mốc *Giáp cốt → Kim văn → Tiểu triện → Lệ thư → Khải thư*.
   - Nếu chữ có biến dạng do Lệ biến (ví dụ `青` đổi phần dưới `丹` thành `月`), hộp **Lịch sử thật** (viền xanh ngọc) tách rạch ròi với hộp **Mẹo nhớ nhanh** (viền vàng hổ phách).
3. **Phút 2–3 — Tách mảnh & Ghép họ chữ (Tab 2: Ghép chữ & Xưởng Ghép Chữ):**
   - Thấy rõ cấu trúc hình học IDS (`⿰ Trái – Phải`, `⿱ Trên – Dưới`).
   - Mảnh **Nghĩa phù** luôn mang màu xanh ngọc (`#0F766E`) + nhãn *"Mảnh gợi nghĩa"*.
   - Mảnh **Thanh phù** luôn mang màu cam ấm (`#C2410C`) + nhãn *"Mảnh gợi âm"*.
   - Chuyển nhanh sang họ chữ liên quan: `氵 + 青 → 清 (qīng)`, `日 + 青 → 晴 (qíng)` chỉ bằng 1 chạm.
   - Bộ thủ Khang Hy chỉ hiển thị gọn ở dòng chú thích phụ (*"Bộ thủ tra từ điển giấy"*) để người học không nhầm lẫn với Bộ kiện.
4. **Phút 3–4 — Chốt phát âm & Neo Hán-Việt (Tab 3: Phát âm & Hán-Việt):**
   - Xem đường nét 4 thanh điệu + bấm nghe **Chuẩn (1.0x)** hoặc **Chậm (0.65x)**.
   - Đọc mẹo đặt lưỡi dành riêng cho người Việt (phân biệt `q` bật hơi vs `j`, `x` mềm vs `s`, `r` uốn lưỡi không rung).
   - Nhớ ngay cầu nối âm Hán-Việt từ Ytenx Quảng Vận (*Thanh mẫu Thanh `q-` ↔ Hán-Việt `th-`* như `青 Thanh`, `请 Thỉnh`).
5. **Phút 4–5 — Viết tay 3 bước trên ô chữ điền `田` (Tab 4: Tập viết):**
   - Bước 1: **Xem nét** (hoạt ảnh thứ tự nét chuẩn từ Make Me a Hanzi).
   - Bước 2: **Tô theo** (có đường nét mờ định hướng).
   - Bước 3: **Tự viết** (ẩn nét mẫu, Hanzi Writer chấm đúng/sai từng nét theo thời gian thực).
   - Hoàn thành → đánh dấu **"Đã nắm vững"** để lưu vào tiến độ SRS cục bộ (`localStorage`).

---

## 2. Quy Trình Thiết Kế Giao Diện Bằng Stitch (Workflow 05)

1. Chuẩn hóa token thiết kế trong `DESIGN.md` và kiến trúc màn hình trong `SITE.md`.
2. Kiểm tra trạng thái Stitch CLI trên Windows PowerShell:
   ```powershell
   stitch.cmd status --flow=design --json
   ```
3. Tạo hoặc chọn Stitch project, đẩy `DESIGN.md` lên Stitch Canvas:
   ```powershell
   stitch.cmd create project --title "Hán Tự Gốc — Học Tiếng Trung Cho Người Việt" --json
   stitch.cmd upload design DESIGN.md --project <project-id> --json
   ```
4. Sinh màn hình mẫu cho Desktop (`1280px`) và Mobile (`375px`) tuân thủ token `DESIGN.md`, tải HTML/PNG tham chiếu vào `design/stitch/`:
   ```powershell
   stitch.cmd generate screen --project <project-id> --device DESKTOP --title "Character Studio 4 Pillars" --prompt "<structured prompt>" --json
   stitch.cmd download screen <screen-id> --project <project-id> -o design/stitch/character-studio-desktop.html
   stitch.cmd download screen <screen-id> --project <project-id> --format png -o design/stitch/character-studio-desktop.png
   ```
5. Đối chiếu bản triển khai React tại `app/` (chạy thử cục bộ hoặc bản Preview trên Vercel) với `DESIGN.md` để bảo đảm giữ nguyên hệ màu, nhịp khoảng cách và kỷ luật 3 lớp thông tin.

---

## 3. Checklist Nghiệm Thu Tối Giản (UX QA Checklist)

- [x] Màn hình Mobile `375px`: không bị cuộn ngang (`overflow-x: hidden` an toàn), mục tiêu chạm tối thiểu `44×44px`.
- [x] Thẻ Chữ Lớp 1 hiển thị đủ 5 tín hiệu: Chữ lớn · Pinyin màu thanh điệu · Âm Hán-Việt · Nghĩa 1 dòng · Câu chuyện gốc ngắn.
- [x] Lớp 3 học thuật mặc định **đóng** (dùng `<details>` hoặc nút mở rõ ràng *"Xem sâu hơn (Học thuật & Nguồn)"*).
- [x] Mọi mã màu thanh điệu và vai trò bộ kiện đều có nhãn văn bản + biểu tượng đi kèm (không phụ thuộc màu sắc đơn thuần).
- [x] Lưu trữ đầy đủ hồ sơ bản quyền 12 nguồn dữ liệu mở trong `sources/sources_registry.json` + `app/public/data/sources_attribution.json` và trích dẫn nguồn từng chữ gọn trong ngăn Lớp 3 *"Xem sâu hơn"* (giữ màn hình chính & tab `Bộ kiện` tối giản, không rối giao diện).
