# Workspace Rules — Học Tiếng Trung Cho Người Việt (Hanzi Etymology & Composition)

Mọi phiên làm việc tại workspace `d:\hoc antigravity\học tiếng Trung Quốc` BẮT BUỘC tuân thủ bộ quy tắc này cùng giao thức Global Memory V2 & MemPalace.

---

## 1. Liên Kết Bộ Nhớ Global V2 & MemPalace

- **Database toàn cục:** `d:\hoc antigravity\.agents\global_memory\global_memory.db`
- **Script quản lý:** `d:\hoc antigravity\.agents\global_memory\memory_manager.py`
- **MemPalace Wing chuẩn của workspace:** `wing_hoc_tieng_trung`
- **Rooms khuyến nghị trong Wing:**
  - `room_open_sources_crawl` (6 kho GitHub raw + 5 kho từ nguyên học thuật + Dong Chinese Top 300 Components, provenance SHA-256)
  - `room_etymology_evolution` (Tiến hóa 5 thời kỳ Giáp cốt → Kim văn → Tiểu triện → Lệ thư → Khải thư, Lục thư, kiểm chứng chéo Tiểu Học Đường / CUHK)
  - `room_components_composition` (Phân biệt 214 Bộ thủ vs 300 Bộ kiện, cây IDS CJKVI, chuỗi thanh phù >80% chữ Hình thanh, phương pháp ghép chữ & từ ghép)
  - `room_phonetics_hanviet` (Pinyin, 4 thanh điệu + thanh nhẹ, cầu nối quy luật chuyển âm Ytenx Quảng Vận ↔ Hán-Việt ↔ Phổ thông)
  - `room_ux_writing_app` (App tối giản dễ hiểu cho người Việt, Hanzi Writer tương tác nét viết, JSON chunks `<= 400 KB`, SRS)

> **Lưu ý MemPalace trên Windows:** Khi gọi `mempalace_diary_write`, truyền chuỗi **ASCII thuần** (tránh lỗi Chroma `TextInputSequence must be str` với dấu tiếng Việt).

---

## 2. Sứ Mệnh Sản Phẩm & 4 Trụ Cột Học Tập

Ứng dụng được xây dựng cho **người Việt tự học tiếng Trung từ con số 0**, với nguyên tắc tối thượng: **Đơn giản — Dễ hiểu — Đúng bản chất — Không học vẹt**.

4 trụ cột bắt buộc phải có mặt đầy đủ trong kiến trúc dữ liệu và giao diện:
1. **Lịch sử hình thành chữ & Ý nghĩa (Trọng tâm #1):** Thấy tận mắt chữ biến đổi qua 5 thời kỳ (`Giáp cốt văn → Kim văn → Tiểu triện → Lệ thư → Khải thư`), hiểu **nghĩa gốc ban đầu** và **vì sao nghĩa mở rộng đến hôm nay**.
2. **Mặt chữ & Phương pháp ghép chữ theo Bộ kiện (Trọng tâm #2):** Không học vẹt 214 bộ thủ rời rạc; tách chữ theo **Bộ kiện (部件)** gồm **Nghĩa phù** (gợi nghĩa) + **Thanh phù** (gợi âm) và hình học **IDS** (trái-phải, trên-dưới, bao quanh...) để học 1 họ chữ ra 5–10 chữ liên quan.
3. **Phát âm & Cầu nối Hán-Việt:** Học Pinyin chuẩn, 4 thanh điệu + thanh nhẹ, hướng dẫn khẩu hình cho người Việt, kết hợp quy luật chuyển âm từ **Ytenx (Quảng Vận)** để tận dụng kho âm Hán-Việt có sẵn của người Việt.
4. **Cách viết tương tác:** Hoạt ảnh bút thuận và bài kiểm tra tập viết trực tiếp dựa trên **Make Me a Hanzi (SVG)** + thư viện **Hanzi Writer**, kèm 7 quy tắc bút thuận dễ nhớ.

---

## 3. Bộ 5 Quy Tắc Bắt Buộc (`.agents/rules/`)

Chi tiết đầy đủ nằm trong `.agents/rules/` — tóm tắt các bất biến không được vi phạm:

1. **Tối giản cho người Việt** (`.agents/rules/01-simplicity-vietnamese-ux.md`):
   - Mỗi thẻ học chỉ hiển thị tối đa 3 lớp thông tin ngay lập tức; chi tiết hàn lâm (âm Thượng cổ Baxter-Sagart, nguyên văn Thuyết văn) nằm ở ngăn mở rộng "Xem sâu hơn".
   - Mọi thuật ngữ Hán học (*Tượng hình, Hội ý, Hình thanh, Thanh phù, Nghĩa phù*) đều phải có nhãn tiếng Việt bình dân đi kèm.
2. **Chuẩn học thuật Từ nguyên** (`.agents/rules/02-etymology-academic-integrity.md`):
   - **Tách rạch ròi** giữa `original_meaning_vi` (từ nguyên có căn cứ khảo cổ/học thuật) và `mnemonic_vi` (mẹo nhớ trực quan nếu chữ đã biến dạng quá xa). **Cấm tuyệt đối** bịa đặt từ nguyên giả rồi gắn mác lịch sử.
   - Dữ liệu từ `hanziyuan.net` (Richard Sears) **KHÔNG BAO GIỜ** được dùng làm nguồn duy nhất để kết luận từ nguyên — BẮT BUỘC đối chiếu chéo với **Tiểu Học Đường (小學堂)** hoặc **Hán Ngữ Đa Công Năng Tự Khố (CUHK)** trước khi đặt `verification_status = "verified"`.
3. **Sư phạm Bộ kiện & Ghép chữ** (`.agents/rules/03-component-composition-pedagogy.md`):
   - Luôn phân tách `radical_kangxi` (1 trong 214 bộ thủ tra từ điển) với `components[]` (các bộ kiện thực sự cấu tạo chữ theo CJKVI-IDS & Dong Chinese).
   - Mọi chữ thuộc loại `hinh_thanh` (Hình thanh — >80% chữ Hán) BẮT BUỘC chỉ rõ ít nhất 1 bộ kiện `semantic` (nghĩa phù) và 1 bộ kiện `phonetic` (thanh phù) + liên kết vào `phonetic_series`.
4. **Crawl Lịch sự, Bản quyền & Provenance** (`.agents/rules/04-crawling-licensing-provenance.md`):
   - Ưu tiên tuyệt đối tải trực tiếp 6 kho **GitHub raw datasets** (Make Me a Hanzi, CJKVI-IDS, Hanzi Etymology Dict, Unihan, Ytenx, Hanzi Writer) trước khi đụng đến web scraping.
   - Web crawler cho 5 kho từ nguyên & Dong Chinese bắt buộc dùng `User-Agent` định danh rõ, tôn trọng `robots.txt`, `rate_limit_s >= 1.5s`, lưu cache cục bộ tại `data/raw/` (không đưa kho thô nặng lên production), và ghi tệp provenance SHA-256 tại `sources/provenance/`.
   - Mọi tệp JSON phục vụ frontend trong `app/public/data/` phải `<= 400 KB`.
5. **Kỹ thuật Windows PowerShell 5.1 & QA Gate** (`.agents/rules/05-engineering-windows-qa.md`):
   - PowerShell 5.1: Không dùng `&&` hay `||`; dùng `;` và kiểm tra `$LASTEXITCODE`. Gọi rõ `python`, `npm.cmd`, `npx.cmd`.
   - Mọi tệp văn bản/JSON bắt buộc chuẩn hóa **UTF-8 (không BOM) + Unicode NFC** (bảo toàn ký tự IDS `U+2FF0–U+2FFF`, chữ Hán BMP & Extension B+, dấu thanh Pinyin & dấu tiếng Việt).
   - Không chuyển pha workflow khi QA Gate chưa PASS 100%.
   - **Tự động phát hành Vercel:** Sau khi hoàn tất chỉnh sửa app/dữ liệu và QA Gate PASS, tự động chạy `cmd /c "npx.cmd --yes vercel deploy --prod --yes --logs < NUL"` và kiểm tra lại live URL (`https://han-tu-goc.vercel.app`) mà không cần hỏi lại người dùng.

---

## 4. Danh Sách 8 Agent & Ranh Giới Sở Hữu File

Mỗi agent có hồ sơ tại `.agents/agents/<id>.md` và skill tương ứng tại `.agents/skills/<id>/SKILL.md`:

| Agent | Phạm vi sở hữu file | Vai trò chính |
|---|---|---|
| `hanzi-lead` | `AGENTS.md`, `.agents/**`, `docs/ROADMAP.md`, `docs/DATA_PIPELINE_AND_PEDAGOGY.md` | Điều phối 7 pha, EGM 3-Tier Triage, bảo vệ tính tối giản & QA Gate, đồng bộ MemPalace |
| `hanzi-data-harvester` | `sources/**`, `scripts/hanzi_cli.py`, `scripts/ids_parser.py`, `scripts/crawl/**`, `scripts/etl/**`, `data/raw/**`, `data/normalized/**` | Crawl & ETL 6 kho GitHub raw + 5 kho từ nguyên + Dong Chinese, provenance SHA-256 |
| `hanzi-etymology-curator` | `schemas/**`, `data/curated/etymology/**`, `data/curated/characters/**`, `data/samples/**`, `scripts/curate/build_etymology.py` | Biên soạn tiến hóa 5 thời kỳ, Lục thư, đối chiếu Tiểu Học Đường/CUHK, câu chuyện nghĩa dễ hiểu |
| `hanzi-component-architect` | `data/curated/components/**`, `data/curated/composition_trees/**`, `data/curated/phonetic_series/**`, `scripts/curate/build_components.py` | Phân rã IDS, tách Bộ thủ vs 300 Bộ kiện, xây mạng Nghĩa phù/Thanh phù & phương pháp ghép chữ |
| `hanzi-phonetics-coach` | `data/curated/phonetics/**`, `data/curated/hanviet_bridges/**`, `scripts/curate/build_phonetics.py` | Pinyin, 4 thanh điệu + thanh nhẹ, quy luật chuyển âm Ytenx ↔ Hán-Việt ↔ Phổ thông |
| `hanzi-ux-pedagogy-designer` | `DESIGN.md`, `SITE.md`, `design/**`, `docs/UX_PEDAGOGY.md` | Thiết kế UI/UX tối giản 4 trụ cột bằng **Google Stitch** (`stitch.cmd`), luồng học 5 phút/bài, trải nghiệm tập viết & ghép thẻ |
| `hanzi-app-qa-builder` | `app/**`, `vercel.json`, `tests/**`, `scripts/workspace_validator.py`, `scripts/audit/**` | Code app web triển khai **Vercel** + tích hợp `hanzi-writer` + SRS + bộ test tự động & audit trước phát hành |
| `hanzi-fact-verifier` | `scripts/verify/**`, `reports/audit/**`, `docs/BOOST_REMEDIATION_PLAN.md` | Kiểm toán độc lập (Red-Team), săn lỗi dịch máy/đa âm/chữ cổ mô phỏng/thiếu mạng họ chữ & xác minh thật trước phát hành |

---

## 5. Phân Luồng EGM 3-Tier Triage

- **Cấp 1 — Patch / Sửa nhỏ (`<= 100` dòng, `< 3` file):** Agent chủ sở hữu sửa trực tiếp + chạy test liên quan.
- **Cấp 2 — 1 Module / Crawler / Bộ bài học (`3–8` file):** Chốt schema/đầu ra trước khi viết code, chạy QA Gate của pha tương ứng.
- **Cấp 3 — Kiến trúc App / Hợp nhất dữ liệu lớn (> 500 chữ hoặc UI toàn app):** `hanzi-lead` chốt đặc tả → kiểm tra mù điểm học thuật/UX → triển khai song song theo ranh giới file của từng agent → `hanzi-app-qa-builder` chạy kiểm định toàn trình.
