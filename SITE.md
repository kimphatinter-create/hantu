# SITE.md — Kiến Trúc & Hiến Pháp Ứng Dụng Hán Tự Gốc

## 1. Core Identity

- **Project Name:** Hán Tự Gốc — Học Tiếng Trung Cho Người Việt
- **Stitch Project ID:** `17209563000941501847` (`projects/17209563000941501847`)
- **Deployment Target:** Vercel (Static + Edge CDN via Vite/React/TypeScript, `vercel.json`)
- **Mission:** Giúp người Việt tự học tiếng Trung từ con số 0 hiểu sâu bản chất chữ Hán trong **30–60 giây mỗi chữ** thông qua 4 trụ cột: **Lịch sử hình thành 5 thời kỳ**, **Ghép Bộ kiện Nghĩa phù + Thanh phù**, **Phát âm Pinyin + Cầu nối Hán-Việt**, và **Tập viết tương tác Hanzi Writer**.
- **Target Audience:** Người Việt mới bắt đầu tự học tiếng Trung (HSK 1–3) trên cả điện thoại (`375px`) và máy tính (`1280px`), muốn hiểu logic ghép chữ thay vì chép vẹt.
- **Voice:** Đơn giản, thân thiện, tôn trọng sự thật học thuật, bình dân hóa thuật ngữ Hán học, không khoe chữ hàn lâm.

## 2. Visual Language

- **Vibe (Adjectives):** Tranquil · Paper-tactile · Pedagogically crisp
- **Design System Source of Truth:** [DESIGN.md](DESIGN.md)
- **Key Visual Metaphor:** Sổ tay Giấy Tuyên & Mực Nho hiện đại — giấy ấm (`#FAF6EE`), mực rõ (`#1C1917`), ấn đỏ chu sa (`#B91C1C`), xanh ngọc cho Nghĩa phù (`#0F766E`), cam hổ phách cho Thanh phù (`#C2410C`).

## 3. Architecture & File Structure

- **Design Assets (Stitch):**
  - `DESIGN.md` — Semantic Design System chuẩn Stitch.
  - `SITE.md` — Hiến pháp sản phẩm & Sitemap.
  - `docs/UX_PEDAGOGY.md` — Đặc tả luồng sư phạm 5 phút và kiểm duyệt tối giản.
  - `design/stitch/` — Lưu `manifest.json` + HTML/PNG tham chiếu xuất từ Stitch Canvas (`stitch.cmd download screen`).
- **Application Root (Vercel-ready):**
  - `vercel.json` — Cấu hình triển khai Vercel (buildCommand, outputDirectory, SPA rewrites, security & cache headers).
  - `app/` — Ứng dụng React + TypeScript + Vite (`src/components/`, `src/data/`, `src/hooks/`, `src/lib/`).
  - `app/public/data/` — Dữ liệu tĩnh JSON chunks `<= 400 KB` xuất từ pipeline kiểm định (`hanzi_chunk_01.json`, `components_core.json`, `sources_attribution.json`, `strokes/<char>.json`).
- **Navigation Strategy:**
  - Desktop (`>= 768px`): Thanh điều hướng trên cùng tối giản với 5 mục rõ ràng.
  - Mobile (`< 768px`): Thanh điều hướng cố định dưới đáy cho thao tác 1 tay, mỗi màn hình chỉ có 1 nút hành động chính (Primary CTA).

## 4. Live Sitemap (5 Core Screens)

- [x] **1. Hôm nay học gì (Home / Lộ trình 4 Chặng DAG):** Lộ trình 4 chặng sắp xếp theo thứ tự tiên quyết từ chữ gốc ít nét (`日/木/水`) → Hội ý (`明/林/休/好`) & 2 mảnh mẹ (`青/包`) → 2 họ Thanh phù (`清/晴/请/情/精` & `饱/抱/泡/跑`) → Từ ghép & lịch ôn SM-2 (`localStorage`).
- [x] **2. Thẻ Chữ 4 Trụ Cột (Character Studio):**
  - Lớp 1: Chữ lớn + pill Phồn thể gọn (khi khác Giản thể) + Pinyin màu thanh điệu + Hán-Việt + Nghĩa 1 dòng + Câu chuyện 2 câu.
  - Lớp 2 (4 tab có thanh dẫn bước tuần tự): *Lịch sử & Nghĩa* (5 thời kỳ) · *Ghép chữ* (SVG tô sáng nét theo bộ kiện + Inspector tại chỗ + Nghĩa phù/Thanh phù + từ ghép bấm được) · *Phát âm* (đồ thị 5 thanh + gợi ý Nhìn chữ đoán âm + Ytenx) · *Tập viết* (`hanzi-writer` 3 chế độ + viết theo bộ kiện + 7 Quy tắc bút thuận vàng + lưới nét `1 → N`).
  - Lớp 3 (thu gọn mặc định): Nguồn học thuật đối chiếu, IDS gốc, chữ dễ nhầm.
- [x] **3. Xưởng Ghép Chữ (Component Builder Lab):** Ghép tương tác Mảnh gợi nghĩa (xanh ngọc) + Mảnh gợi âm/mảnh thứ 2 (cam ấm) để tạo thành chữ ghép, hỗ trợ mở sẵn mảnh qua `/composer?piece=...`.
- [x] **4. Phòng Luyện Phát Âm 5 Chặng (Pinyin, Hán-Việt & Nhìn Chữ Đoán Âm):** Thanh điệu + 20 cặp thanh + 3 biến điệu, 21 thanh mẫu, 36 vận mẫu + bẫy Pinyin, 12 quy luật chuyển âm Ytenx ↔ Hán-Việt, và mô-đun *Nhìn chữ đoán âm*.
- [x] **5. Kho Bộ Kiện (Components Library):** Tra cứu 120 bộ kiện cốt lõi (tách rõ 86 Bộ thủ Khang Hy thông dụng vs 34 Bộ kiện Dong Chinese / Thanh phù KHÔNG phải bộ thủ như `包, 巴, 可, 丁, 巳`, tìm kiếm không dấu/số bộ Khang Hy, lọc vai trò & 6 chủ đề, nghe mô tả tiếng Việt và nút *Ghép thử* sang Xưởng Ghép Chữ; hồ sơ bản quyền 12 nguồn mở lưu tại `sources/` và `sources_attribution.json` theo Rule 04 để giữ giao diện học gọn sạch).

## 5. The Roadmap (Backlog)

### High Priority (Phase 5–6 Foundation)
- [x] Khởi tạo `DESIGN.md`, `SITE.md`, `docs/UX_PEDAGOGY.md` và đồng bộ dự án thiết kế trên Stitch Canvas.
- [x] Xây dựng ứng dụng web 5 màn hình tại `app/` với dữ liệu chuẩn hóa `<= 400 KB` và dữ liệu nét cục bộ Make Me a Hanzi cho `hanzi-writer`.
- [x] Cấu hình `vercel.json`, kiểm định đầy đủ `typecheck`, `lint`, `test`, `build` và bộ validator Python.

### Medium Priority (Expansion — Batch 1 MVP 300 Chữ)
- [ ] Chạy Workflow 01–04 để mở rộng từ bộ mẫu chuẩn sang 300 Bộ kiện + 300 chữ HSK 1–2 (chia chunk `<= 400 KB`).
- [ ] Bổ sung âm thanh ghi âm chuẩn bản xứ (CDN/edge static audio) làm lớp nâng cấp cho Web Speech API.
- [ ] Triển khai Vercel Preview cho mỗi nhánh tính năng và chạy Stitch Review đối chiếu ảnh chụp thực tế với `DESIGN.md`.

### Low Priority (Polish & Scale)
- [ ] Chế độ ôn tập SRS tự động theo lịch quên (SM-2 nhẹ) với xuất/nhập tiến độ JSON.
- [ ] Mở rộng Đợt 2 (1.200 chữ HSK 1–4) và Đợt 3 (3.000+ chữ thông dụng).

## 6. Creative Freedom & Guardrails

- **Allowed:** Tối ưu hoạt ảnh chuyển đổi mượt mà nhẹ nhàng, minh họa SVG tự hình trực quan cho 5 thời kỳ, cải thiện trải nghiệm chạm tay trên mobile `375px`.
- **Forbidden (Hard Guardrails):**
  1. Không được gộp *Mẹo nhớ nhanh* vào *Lịch sử thật* (vi phạm Rule 02).
  2. Không được nhầm lẫn *214 Bộ thủ Khang Hy* thành *Bộ kiện tạo chữ* (vi phạm Rule 03).
  3. Không được đóng gói dữ liệu thô `data/raw/` hoặc tệp JSON `> 400 KB` vào `app/public/data/` (vi phạm Rule 04).
  4. Không thêm bảng tra phức tạp hay thuật ngữ Hán học không có nhãn tiếng Việt bình dân ở Lớp 1 (vi phạm Rule 01).
