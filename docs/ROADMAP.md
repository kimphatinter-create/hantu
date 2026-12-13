# Lộ Trình Xây Dựng App Học Tiếng Trung Cho Người Việt (ROADMAP)

## Tầm nhìn
Xây dựng ứng dụng tự học tiếng Trung **đơn giản, dễ hiểu nhất có thể cho người Việt**, lấy **Lịch sử hình thành chữ & Ý nghĩa** làm gốc, **Bộ kiện & Phương pháp ghép chữ Hình thanh** làm đòn bẩy nhân tốc độ nhớ, kết hợp **Phát âm Pinyin + Cầu nối Hán-Việt** và **Tập viết tương tác Hanzi Writer**.

---

## Các Pha Triển Khai

### Pha 0 — Hạ tầng Workspace, Agents, Rules, Workflows & Bộ kiểm định (Đã khởi tạo)
- **Phụ trách:** `hanzi-lead`, `hanzi-app-qa-builder`
- **Sản phẩm:** 7 Agents + 7 Skills + 5 Rules + 7 Workflows + `sources/sources_registry.json` (12 nguồn mở) + `schemas/` + `scripts/ids_parser.py` + `scripts/hanzi_cli.py` + `scripts/workspace_validator.py` + Gold Samples + Unit Tests.

### Pha 1 — Tải & Chuẩn hóa 6 Kho GitHub Dữ liệu Mở (Workflow 01)
- **Phụ trách:** `hanzi-data-harvester`
- **Mục tiêu:** Kéo đủ Make Me a Hanzi, CJKVI-IDS, Hanzi Etymology Dict, Hanzi Writer data, Unicode Unihan, Ytenx vào `data/raw/` và sinh provenance SHA-256 + chỉ mục đối chiếu cục bộ.

### Pha 2 — Thu thập Tiến hóa Tự hình & Top 300 Bộ kiện (Workflow 02)
- **Phụ trách:** `hanzi-data-harvester`
- **Mục tiêu:** Chốt danh sách Đợt 1 (**300 Bộ kiện Dong Chinese + 300 chữ HSK 1–2 & họ thanh phù năng suất cao**), đối chiếu lịch sự Tiểu Học Đường, CUHK Đa Công Năng Tự Khố, Zi.tools, Zdic (và chỉ dùng Hanziyuan khi có đối chiếu chéo).

### Pha 3 — Biên soạn Lịch sử 5 Thời kỳ & Mạng Ghép chữ (Workflow 03)
- **Phụ trách:** `hanzi-etymology-curator`, `hanzi-component-architect`
- **Mục tiêu:**
  - Đợt 1 (MVP): 100% hoàn thiện 300 Bộ kiện + 300 chữ cốt lõi theo `hanzi_entry.schema.json` (đủ 5 thời kỳ, Nghĩa phù/Thanh phù, công thức ghép chữ, từ ghép Hán-Việt).
  - Đợt 2: Mở rộng 1.200 chữ (HSK 1–4).
  - Đợt 3: Mở rộng 3.000+ chữ thông dụng.

### Pha 4 — Giáo trình Phát âm Pinyin & Cầu nối Hán-Việt (Workflow 04)
- **Phụ trách:** `hanzi-phonetics-coach`
- **Mục tiêu:** Hoàn thiện bảng 21 thanh mẫu, 36 vận mẫu, 4 thanh điệu + thanh nhẹ, hướng dẫn âm khó cho người Việt và 12–15 quy luật chuyển âm lịch sử từ Ytenx + Unihan.

### Pha 5 — Thiết kế UX Tối giản bằng Google Stitch "1 Chữ — 1 Câu Chuyện" (Workflow 05)
- **Phụ trách:** `hanzi-ux-pedagogy-designer`
- **Mục tiêu:** Chốt `DESIGN.md`, `SITE.md`, `docs/UX_PEDAGOGY.md`, đồng bộ Design System lên **Google Stitch Canvas** và tạo màn hình mẫu tại `design/stitch/` cho 5 màn hình tối giản (Home 5 phút · Thẻ Chữ 4 Trụ Cột · Xưởng Ghép Chữ · Phòng Luyện Phát Âm · Kho Bộ Kiện & Nguồn Mở).

### Pha 6 — Xây dựng App Web Chuẩn Vercel + Phòng Tập viết Hanzi Writer (Workflow 06)
- **Phụ trách:** `hanzi-app-qa-builder`
- **Mục tiêu:** Lập trình app web nhẹ (Vite + React + TypeScript + Tailwind CSS) tại `app/` cùng `vercel.json`, tích hợp `hanzi-writer` (dữ liệu nét cục bộ Make Me a Hanzi) + Xưởng Ghép Bộ Kiện + luyện thanh điệu + SRS cục bộ, đóng gói JSON chunks `<= 400 KB`.

### Pha 7 — QA Học thuật, Bản quyền & Phát hành lên Vercel (Workflow 07)
- **Phụ trách:** `hanzi-app-qa-builder`, `hanzi-lead`
- **Mục tiêu:** PASS 100% kiểm định học thuật (từ nguyên, bộ kiện, phát âm), kiểm toán bản quyền 12 nguồn mở, kiểm thử mobile/desktop đối chiếu `DESIGN.md` và phát hành Preview/Production qua **Vercel**.

---

## Tổng Lộ Trình Thành Thạo Giao Tiếp Đời Sống Tại Trung Quốc (200 → 600 → 1.200 → 2.500 Chữ)

Để người Việt (đặc biệt là người học nhanh) có thể **nói, đọc, hiểu, viết câu và sinh hoạt bình thường tại Trung Quốc**, hệ thống mở rộng theo 4 chặng năng lực tích lũy kết hợp **Tab Ghép câu & Tăng tốc (`/boost`)**:

| Chặng | Vốn chữ tích lũy | Độ phủ đời sống | Năng lực giao tiếp thực tế | Trạng thái trong App |
|---|---|---|---|---|
| **Chặng 1 — Nền móng Sinh tồn** | **200 chữ** (30 ngày) | ~58% | Chào hỏi, số đếm, xưng hô, ăn uống/đi lại cơ bản, nắm 5 thời kỳ tự hình & 120 bộ kiện | **Đã hoàn thiện 100%** (`hanzi_chunk_01..08.json`) |
| **Chặng 2 — Đời sống Thực chiến** | **600 chữ** (+400 chữ Boost) | ~80% | Quán ăn, trà sữa, mặc cả, tàu điện/taxi, hỏi đường, thuê nhà/ship hàng, thanh toán WeChat/Alipay, hiệu thuốc, kết bạn, công sở + 8 khung ghép câu thực chiến | **Đã hoàn thiện 100% tại `/boost`** (`boost_vocab_chunk_01..02.json` + `sentence_builder.json` + 671 file nét viết) |
| **Chặng 3 — Sống tự lập tại TQ** | **1.200 chữ** (+600 chữ HSK 4) | ~91% | Hợp đồng thuê nhà, ngân hàng, phỏng vấn, họp công việc, đọc thực đơn/app Taobao/Meituan/Didi, viết tin nhắn đoạn dài | Kế hoạch Wave 3 (3 chunks `<= 400 KB`: Công sở · Thủ tục · Xã hội) |
| **Chặng 4 — Thành thạo bản xứ** | **2.500 chữ** (+1.300 chữ HSK 5–6) | ~98% | Đọc báo, xem phim không phụ đề, hiểu thành ngữ đời sống, giao tiếp tự nhiên mọi chủ đề | Kế hoạch Wave 4 (Mở rộng theo 300 Bộ kiện & Họ Thanh phù) |

### Phương Pháp Ghép Chữ Thành Câu Đời Sống ("Hiểu Đúng, Không Hiểu Sai")
Thay vì sa lầy vào thuật ngữ ngữ pháp hàn lâm, `/boost` tập trung vào **8 khung ghép ý thực chiến** và **5 nguyên tắc sống còn tránh hiểu ngược cho người Việt**:
1. **Khi nào + Ở đâu đứng TRƯỚC hành động:** `Ai + Khi nào + Ở đâu + Làm gì` (`我今天在饭馆吃饭`).
2. **Cái mô tả / Chủ sở hữu đứng TRƯỚC `的`:** Ngược chiều tiếng Việt (`我的热茶`, `这家店的菜`).
3. **Phân biệt `不` (không muốn / thói quen) vs `没` (chưa làm / không có):** `我不吃` (từ chối) ≠ `我没吃` (chưa ăn, đang đói!).
4. **Hỏi 5W1H đặt đúng chỗ câu trả lời — không gắn `吗`:** `请问洗手间在哪儿？`, `这个多少钱？`.
5. **Tránh bẫy nghĩa ngược:** `打八折` = trả 80% (giảm 20%), `不错` = khá ngon/ổn, `酒店` = khách sạn, `吃药` = uống thuốc.

### Tốc Độ Cho Người Học Nhanh
- **Nhịp bền bỉ (7 chữ/ngày · 15 phút):** 30 ngày đạt 200 chữ → 86 ngày đạt 600 chữ → ~172 ngày đạt 1.200 chữ.
- **Học nhanh (15 chữ/ngày · 30–40 phút):** 14 ngày đạt 200 chữ → 40 ngày đạt 600 chữ → **80 ngày sống tự lập 1.200 chữ**.
- **Tăng tốc thực chiến (25 chữ/ngày · 60 phút):** 24 ngày đạt 600 chữ → **48 ngày chạm mốc 1.200 chữ**.

