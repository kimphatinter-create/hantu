# Rule 01 — Triết Lý Tối Giản & Dễ Hiểu Cho Người Việt (Simple-First UX)

## Mục tiêu
Người Việt tự học tiếng Trung từ con số 0 có thể hiểu **1 chữ Hán mới trong vòng 30–60 giây** mà không bị ngợp bởi thuật ngữ Hán học nặng nề hay bảng tra dày đặc.

## Các quy tắc bắt buộc

1. **Nguyên tắc 3 lớp hiển thị (Progressive Disclosure):**
   - **Lớp 1 (Nhìn là hiểu — luôn hiển thị):** Chữ lớn + Pinyin (có màu theo 4 thanh điệu) + Âm Hán-Việt + Nghĩa tiếng Việt ngắn gọn (1 dòng) + Hình ảnh/câu chuyện gốc 1–2 câu.
   - **Lớp 2 (Tương tác chính — 4 tab rõ ràng):**
     1. *Lịch sử & Nghĩa* (dòng thời gian 5 chữ cổ → hiện đại + vì sao có nghĩa này).
     2. *Ghép chữ* (bóc tách bộ kiện Nghĩa phù + Thanh phù + từ ghép quen thuộc).
     3. *Phát âm* (nghe mẫu + so sánh khẩu hình Việt–Trung + quy luật Hán-Việt).
     4. *Tập viết* (hoạt ảnh nét viết + tự vẽ bằng Hanzi Writer).
   - **Lớp 3 (Mở rộng cho người thích đào sâu — mặc định thu gọn):** Nguyên văn *Thuyết văn giải tự*, âm Thượng cổ (Baxter-Sagart / Quảng Vận), ghi chú khảo cổ học.

2. **Bình dân hóa thuật ngữ học thuật:**
   - KHÔNG chỉ viết trần trụi "Hình thanh", "Hội ý", "Tượng hình", "Thanh phù", "Nghĩa phù".
   - LUÔN đi kèm nhãn trực quan tiếng Việt:
     - *Tượng hình (象形)* → **"Vẽ lại sự vật"**
     - *Chỉ sự (指事)* → **"Vẽ ký hiệu trừu tượng"**
     - *Hội ý (會意)* → **"Ghép 2 hình tạo nghĩa mới"**
     - *Hình thanh (形聲)* → **"1 phần gợi NGHĨA + 1 phần gợi ÂM"**
     - *Nghĩa phù* → **"Mảnh gợi nghĩa"**
     - *Thanh phù* → **"Mảnh gợi âm"**

3. **Tận dụng siêu năng lực Hán-Việt của người Việt:**
   - Mọi chữ và từ ghép PHẢI có âm Hán-Việt chuẩn (nếu có) kèm 1 từ tiếng Việt đời sống quen thuộc để neo trí nhớ (ví dụ: `明` *Minh* — như trong *bình minh, thông minh*; `清` *Thanh* — như trong *thanh khiết, nước trong*).
   - Cảnh báo rõ những từ **Hán-Việt "bẫy nghĩa" (False Friends)** khi nghĩa tiếng Trung hiện đại khác nghĩa tiếng Việt (ví dụ: `便宜` *tiện nghi* trong tiếng Trung nghĩa là *rẻ*).

4. **Chống nhồi nhét (Cognitive Load Cap):**
   - Mỗi bài học ngắn chỉ gồm **3–5 chữ cùng họ bộ kiện** hoặc **1 bộ kiện + 4 chữ con**, hoàn thành trong **5 phút**.
   - Mỗi màn hình chỉ có **1 nút hành động chính (Primary CTA)** duy nhất.

5. **Quy chuẩn Thiết kế Giao diện bằng Google Stitch (Design-First):**
   - Mọi màn hình mới hoặc chỉnh sửa giao diện lớn PHẢI tuân thủ **`DESIGN.md`** (nguồn chân lý màu sắc, typography, spacing, độ bo góc và quy tắc 3 lớp) và **`SITE.md`** (kiến trúc 5 màn hình).
   - Phác thảo, đồng bộ hoặc kiểm duyệt màn hình mẫu qua **Stitch CLI** (`stitch.cmd upload design DESIGN.md`, `stitch.cmd generate screen`, lưu tham chiếu tại `design/stitch/`) trước khi hoàn thiện code UI React tại `app/`.
   - Kiểm tra cả 2 khung hình chuẩn **Desktop `1280px`** và **Mobile `375px`** để bảo đảm Lớp 1 và 4 tab trụ cột hiển thị gọn trên màn hình đầu tiên mà không tràn chữ.

6. **Văn phong tiếng Việt tự nhiên & Chuẩn chạm tối thiểu:**
   - **Cấm văn phong AI-slop:** Không dùng nhãn changelog hoặc từ thổi phồng trong giao diện và dữ liệu học (`(MỚI)`, `(Nâng cấp)`, `Siêu tự nhiên`, `Khung vàng`, `Thực chiến`, `Bật ngay`, `100% hiểu ngay`). Mô tả mọi mẫu chữ, bộ kiện và mẫu câu bằng tiếng Việt bình dị, trực tiếp và chỉ rõ khi nào dùng, cách ghép từng bước.
   - **Chuẩn vùng chạm tương tác:** Mọi nút hoặc chip có thể bấm (`<button>`, `<a>`) trên cả Desktop lẫn Mobile phải giữ `min-h-[36px]` trở lên (ưu tiên `44px` cho nút hành động chính); không dùng badge `20–24px` làm nút tương tác.
