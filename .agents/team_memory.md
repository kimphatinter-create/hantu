# Team Memory — Workspace Học Tiếng Trung Quốc Cho Người Việt

## Trạng thái khởi tạo
- **Workspace:** `d:\hoc antigravity\học tiếng Trung Quốc`
- **MemPalace Wing:** `wing_hoc_tieng_trung`
- **Giai đoạn hiện tại:** Pha 5–6 Nền tảng hoàn chỉnh — Đã đồng bộ hệ thiết kế **Google Stitch** (`DESIGN.md`, `SITE.md`, `docs/UX_PEDAGOGY.md`, Stitch Project `17209563000941501847`, Design System `d353a6b2c2ff429d9d87c3801373b641`, 2 màn hình mẫu tải về `design/stitch/`) và xây dựng ứng dụng web chuẩn **Vercel** (`vercel.json` + `app/` React/Vite/TS/Tailwind + `hanzi-writer` cục bộ + 5 màn hình học tập).

## Quyết định kiến trúc đã chốt
1. **7 Agents chuyên trách** tách rõ ranh giới file: `hanzi-lead`, `hanzi-data-harvester`, `hanzi-etymology-curator`, `hanzi-component-architect`, `hanzi-phonetics-coach`, `hanzi-ux-pedagogy-designer`, `hanzi-app-qa-builder`.
2. **12 nguồn dữ liệu cốt lõi** đăng ký tại `sources/sources_registry.json`:
   - 6 kho GitHub mở (Make Me a Hanzi, CJKVI-IDS, Hanzi Etymology Dict, Hanzi Writer, Unicode Unihan, Ytenx).
   - 5 cơ sở dữ liệu tiến hóa tự hình & từ nguyên (Tiểu Học Đường, Hán Ngữ Đa Công Năng Tự Khố CUHK, Zi.tools, Zdic, Chinese Etymology/hanziyuan.net).
   - 1 nguồn sư phạm bộ kiện (Dong Chinese – Top 300 Components).
3. **2 Bất biến học thuật cốt lõi:**
   - `hanziyuan.net` luôn bị đánh dấu `requires_cross_verification = true`; mọi bản ghi dùng nó phải được đối chiếu Tiểu Học Đường hoặc CUHK trước khi đạt trạng thái `verified`.
   - Phân tách triệt để 214 Bộ thủ Khang Hy (`radical_kangxi`) với ~300 Bộ kiện thực tế (`components[]`: `semantic` / `phonetic` / `iconic` / `distinguishing`).
4. **Lộ trình biên soạn theo từng đợt (MVP trước, mở rộng sau):**
   - Đợt 1 (MVP): 300 Bộ kiện nền tảng + 300 chữ cốt lõi (HSK 1–2 + các họ thanh phù năng suất cao như 青/包/马/方/主).
   - Đợt 2: Mở rộng 1.200 chữ (HSK 1–4).
   - Đợt 3: Mở rộng 3.000+ chữ thông dụng.

## Bước tiếp theo ưu tiên
- Chạy Workflow `01-crawl-open-datasets.md` & `02-harvest-etymology-components.md` để mở rộng dữ liệu từ bộ mẫu sang Đợt 1 MVP (300 Bộ kiện + 300 chữ HSK 1–2) rồi chạy lại `python scripts/hanzi_cli.py export-app-data`.
- Khi sẵn sàng phát hành lên Vercel: chạy `npx.cmd vercel login`, `npx.cmd vercel link`, rồi `npx.cmd vercel build; npx.cmd vercel deploy --prebuilt` (Preview) và `--prod` (Production).
