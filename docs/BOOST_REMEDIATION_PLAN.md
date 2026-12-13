# Kế Hoạch Sửa Lỗi Học Thuật & Nâng Cấp Tối Ưu App `/boost` (Hán Tự Gốc)

> **Người lập:** `hanzi-fact-verifier` (phối hợp `hanzi-lead`)
> **Căn cứ kiểm toán:** `reports/audit/latest_verification_report.json` & `.md` (quét thực tế 2.500 chữ trên 4 chặng + mã nguồn `app/src/**`)
> **Nguyên tắc tối thượng:** Giao diện đẹp tối giản · Lộ trình học hợp lý · Chính xác học thuật tuyệt đối · **Chữ cổ chuẩn khảo cổ/phông cổ có giấy phép (CẤM tự sinh / vẽ SVG mô phỏng)** · **Mạng Họ Chữ Thanh Phù đầy đủ**.

---

## 1. Hiện Trạng Kiểm Toán Thực Tế (Baseline)

Chạy `python scripts/verify/run_fact_verification.py --write-report` ghi nhận **14 lỗ hổng thực tế** trên 2.500 chữ (`CRITICAL=5`, `HIGH=5`, `MEDIUM=4`):

| Mức độ | Mã lỗi | Thực trạng đo được |
|---|---|---|
| `CRITICAL` | `ANCIENT_GLYPH_SIMULATED` | `HistoricalGlyphSvg.tsx` có **128 mốc SVG vẽ tay mô phỏng** + fallback font Khải thư hiện đại cho các ô Giáp cốt / Kim văn / Tiểu triện / Lệ thư; chưa có kho tự hình khảo cổ chuẩn (`ancient_glyph_manifest.json`). |
| `CRITICAL` | `UI_HARDCODED_VERIFIED_BADGE` | `EtymologyTimeline.tsx` gắn cứng nhãn `"Lịch sử thật · Đối chiếu học thuật"` cho mọi chữ bất kể trạng thái xác minh. |
| `CRITICAL` | `UNVERIFIED_VERIFIED_CLAIM` | 200/200 chữ Chặng 1 gắn `verification_status="verified"` nhưng `sources/provenance/` chưa có tệp đối chiếu thật từ `xiaoxue_sinica` / `cuhk_multi_function` (và 174 mốc `evolution_stages` có `glyph_ref=null`). |
| `CRITICAL` | `MACHINE_TRANSLATION_DEFECTS` | 6 lỗi dịch máy nghiêm trọng đã xác nhận (`杆`, `庞`, `派`, `致`, `届`, `般`) + hàng loạt gloss dịch từ điển Anh–Trung trong Chặng 3–4. |
| `CRITICAL` | `POLYPHONES_MISSING_READINGS` | **30/30 chữ đa âm cốt lõi** (`得`, `划`, `了`, `着`, `地`, `行`, `长`, `还`, `都`, `觉`, `倒`...) thiếu trường `readings[]`; phát hiện **9 chữ mâu thuẫn trực tiếp với Pinyin từ ghép đi kèm** (`得` vs `觉得`, `划` vs `划船`, `了` vs `了解`, `都` vs `首都`, `觉` vs `睡觉`, `乐` vs `音乐`, `便` vs `方便`, `朝` vs `朝气蓬勃`, `倒` vs `倒闭`). |
| `HIGH` | `MISSING_ETYMOLOGY_WAVES_2_4` | **2.300/2.500 chữ (92%)** ở Chặng 2–4 chưa có trường `etymology`. |
| `HIGH` | `MISSING_PHONETIC_SERIES_NETWORK` | Chưa có tệp `phonetic_series_network.json`; **29 họ thanh phù năng suất cao** (`工`, `马`, `羊`, `方`, `分`, `皮`, `艮`, `且`, `交`, `主`, `肖`, `寺`...) có hàng trăm chữ trong kho 2.500 chữ chưa nối mạng họ chữ. |
| `HIGH` | `INCOMPLETE_COMPONENT_DECOMPOSITION` | **400/400 chữ Chặng 2** thiếu `ids`/cấu tạo bộ kiện; **662/1.900 chữ Chặng 3–4 (35%)** trống cả `semantic_part` lẫn `phonetic_part`. |
| `HIGH` | `MISSING_AUDIO_MP3` | **1.757/2.500 chữ** (cùng từ ghép Chặng 2–4) thiếu MP3 trong `audio_manifest.json`. |
| `HIGH` | `SRS_LIMITED_TO_CORE_200` | `HomeView.tsx` & `curriculum.ts` chỉ truyền 200 chữ Chặng 1 vào `getDueReviewChars()`, bỏ rơi 2.300 chữ Chặng 2–4. |
| `MEDIUM` | `LOW_COMPONENT_COUNT` | Mới có 120 bộ kiện (cần 250–300 bộ kiện tần suất cao theo Dong Chinese Top 300). |
| `MEDIUM` | `MISSING_EXAMPLE_SENTENCES` | 1.900 chữ Chặng 3–4 chưa có câu ví dụ ngữ cảnh. |
| `MEDIUM` | `HSK_ORDER_ANOMALY` | Chặng 1 chứa 7 chữ HSK 3+, trong khi Chặng 2–4 còn 302 chữ HSK 1–2 thông dụng. |
| `MEDIUM` | `MISSING_STROKE_INDICES_WAVES_2_4` | 2.300 chữ Chặng 2–4 thiếu `stroke_indices` để tô màu nét theo Nghĩa phù / Thanh phù. |

---

## 2. Kiến Trúc Giải Quyết 2 Yêu Cầu Trọng Tâm Nhất

### 2.1. Chữ Cổ Chuẩn Học Thuật — TUYỆT ĐỐI KHÔNG Tự Sinh Hay Vẽ SVG Mô Phỏng

**Vấn đề gốc:** `HistoricalGlyphSvg.tsx` đang dùng 128 đoạn `<path>`/`<circle>`/`<rect>` vẽ tay mô phỏng, còn lại fallback sang font Khải thư phồn thể hiện đại — dễ làm người học hiểu nhầm đó là tự hình Giáp cốt / Kim văn thật.

**Giải pháp kiến trúc bắt buộc (tuân thủ Rule 02 & Rule 04):**
1. **Loại bỏ hoàn toàn 128 đường SVG vẽ mô phỏng** khỏi `HistoricalGlyphSvg.tsx` và **cấm fallback về font Khải thư hiện đại** cho 4 mốc cổ (`giap_cot`, `kim_van`, `tieu_trien`, `le_thu`).
2. **Dùng kho tự hình khảo cổ / phông cổ chuẩn có giấy phép rõ ràng + provenance SHA-256:**
   - **Tiểu triện (小篆 — Nhà Tần):** Dùng bộ vector/phông **Thuyết Văn Giải Tự Tiểu Triện (說文小篆)** nguồn mở đã chuẩn hóa từ bản khắc cổ (như kho vector Tiểu triện chuẩn Unicode/CHISE hoặc phông Tiểu triện giấy phép mở OFL/CC-BY-SA — kiểm tra kỹ `LICENSE` trước khi đóng gói và subset WOFF2/SVG theo chặng `<= 400 KB`).
   - **Giáp cốt văn (甲骨文 — Nhà Thương) & Kim văn (金文 — Nhà Chu):** Tích hợp **bản dập / bản mô tả khảo cổ thật (拓片/摹本)** từ các kho học thuật có giấy phép tái sử dụng hợp lệ (ví dụ: kho vector khảo cổ Giáp cốt/Kim văn nguồn mở có mã hiện vật & `artifact_id`, kèm tham chiếu trực tiếp đến **Tiểu Học Đường 小學堂 — Viện Nghiên cứu Trung ương Đài Loan** và **Hán Ngữ Đa Công Năng Tự Khố — CUHK**).
   - **Lệ thư (隸書 — Nhà Hán):** Dùng phông Lệ thư bia Hán có giấy phép mở (OFL/Apache/CC) subset gọn cho 2.500 chữ.
   - **Khải thư (楷書 — Hiện đại):** Giữ nguyên SVG nét chuẩn **Make Me a Hanzi** (LGPL/Arphic).
3. **Manifest tự hình cổ minh bạch (`app/public/data/ancient_glyph_manifest.json`, `<= 400 KB`):**
   - Mỗi chữ & mỗi mốc cổ phải khai báo rõ:
     ```json
     {
       "char": "日",
       "stages": {
         "giap_cot": {
           "asset_type": "archaeological_tracing_svg",
           "asset_url": "/data/ancient_glyphs/giap_cot/65E5.svg",
           "source_id": "xiaoxue_sinica",
           "artifact_ref": "甲骨文合集 #...",
           "license": "Academic Citation / CC-BY",
           "verified_at": "2026-12-XX"
         }
       }
     }
     ```
4. **Quy tắc Fallback Trung Thực:** Nếu một chữ hoặc một thời kỳ chưa có tư liệu khảo cổ chuẩn đã đối chiếu, UI **KHÔNG được vẽ giả hay hiện chữ hiện đại** — thay vào đó hiển thị khung trung thực *"Chưa có tư liệu khảo cổ đối chiếu"* + nút tra cứu trực tiếp sang trang chữ tương ứng tại **Tiểu Học Đường (xiaoxue.iis.sinica.edu.tw)** và **CUHK (humanum.arts.cuhk.edu.hk)**.
5. **Sửa nhãn UI trong `EtymologyTimeline.tsx`:** Hiển thị huy hiệu động theo đúng `verification_status`:
   - `verified` (chỉ được phép khi có tệp provenance thực từ `xiaoxue_sinica`/`cuhk_multi_function`): *"Đã đối chiếu học thuật"* (xanh ngọc).
   - `cross_checked`: *"Đã đối chiếu nguồn mở"* (xanh lam).
   - `ai_drafted` / `needs_review`: *"Bản nháp từ nguyên · Đang chờ đối chiếu"* (hổ phách).

### 2.2. Xây Dựng Mạng Họ Chữ Thanh Phù (`Phonetic Series Network`)

**Vấn đề gốc:** Hiện mới có 3 họ nhỏ ở Chặng 1 (`青`, `包`, `马/巴`), trong khi kiểm toán trên 2.500 chữ phát hiện **29 họ thanh phù năng suất cao** (như `工`: 13 chữ, `分`: 11 chữ, `羊`: 10 chữ, `皮`: 9 chữ, `方`: 9 chữ, `肖`, `莫`, `且`, `艮`, `交`, `主`, `寺`, `古`, `可`, `令`, `每`, `兆`, `反`, `平`, `中`, `申`, `台`, `也`, `占`, `周`, `各`, `合`) đang bị đứt gãy liên kết.

**Giải pháp kiến trúc:**
1. **Dữ liệu `app/public/data/phonetic_series_network.json` (`<= 400 KB`):**
   - Tối thiểu **30 họ thanh phù năng suất cao** phủ 300–500 chữ Hình thanh trên cả 4 chặng.
   - Mỗi nút họ chữ gồm:
     - `series_id`, `phonetic_stem` (ví dụ `方`), `stem_pinyin` (`fāng`), `stem_han_viet` (`Phương`), `stem_meaning_vi` (`vuông, phương hướng`).
     - `sound_pattern_vi`: Giải thích quy luật giữ âm / đổi thanh điệu + cầu nối Hán-Việt (ví dụ: *Họ 方: giữ vần `-ang`, đổi thanh mẫu `f/p/b`, Hán-Việt `Phương / Phòng / Phóng / Phỏng`*).
     - `members[]`: Danh sách chữ trong kho 2.500 chữ (`放`, `访`, `房`, `防`, `仿`, `妨`, `旁`, `芳`...) kèm `semantic_radical` (mảnh gợi nghĩa phân biệt từng chữ), `pinyin`, `han_viet`, `meaning_vi`, `wave`, `hsk_level`.
2. **Giao diện Bản đồ Mạng Họ Chữ (tích hợp trong tab `Ghép chữ` & liên kết từ `Thẻ chữ` + `/boost`):**
   - Bấm vào 1 thanh phù gốc ở tâm (ví dụ `方`) → bung mạng các chữ cùng họ theo nhánh Nghĩa phù (`攵` đánh/thả → `放`, `讠` lời nói → `访`, `户` cửa nhà → `房`, `阝` bờ đê → `防`, `亻` người → `仿`).
   - Hỗ trợ **1 chạm thêm cả họ chữ vào lịch ôn SM-2** và luyện bài tập **"Đoán nhanh nghĩa từ mảnh Nghĩa phù"** (nhìn `氵+青` vs `讠+青` vs `忄+青`).

---

## 3. Lộ Trình Sửa Lỗi & Nâng Cấp `/boost` Theo 4 Pha

### Pha P0 — Chữa Cháy Học Thuật & Trung Thực Dữ Liệu (Ưu tiên tuyệt đối — Chặn lỗi hiểu sai)
- **Mục tiêu:** Đưa số lỗi `CRITICAL` của `hanzi-fact-verifier` từ `5` về `0`.
- **Hạng mục:**
  1. **Sửa dịch máy Chặng 3–4 (`hanzi-etymology-curator`):** Rà và sửa 6 lỗi đã xác nhận (`杆`, `庞`, `派`, `致`, `届`, `般`) + soát toàn bộ ~300 chữ tần suất cao & hư từ Chặng 3–4 bằng pipeline kiểm định ngữ nghĩa Việt chuẩn (loại bỏ dịch word-by-word từ CC-CEDICT).
  2. **Thêm mô hình chữ đa âm `readings[]` (`hanzi-phonetics-coach` + `hanzi-app-qa-builder`):** Cập nhật schema và dữ liệu cho tối thiểu **30 chữ đa âm cốt lõi** (`得`, `划`, `了`, `着`, `地`, `行`, `长`, `还`, `都`, `觉`, `倒`...) kèm ngữ cảnh dùng từng âm và ví dụ đi kèm; hiển thị rõ bộ chọn âm đọc trên Thẻ chữ & `/boost`.
  3. **Trung thực hóa `verification_status` & Huy hiệu UI (`hanzi-etymology-curator` + `hanzi-app-qa-builder`):** Hạ các bản ghi chưa có provenance thực từ `verified` → `needs_review` / `cross_checked`, sửa `EtymologyTimeline.tsx` hiển thị nhãn động theo trạng thái thật.
  4. **Dừng giả lập chữ cổ (`hanzi-app-qa-builder` + `hanzi-data-harvester`):** Gỡ 128 SVG vẽ tay mô phỏng + gỡ fallback font hiện đại khỏi `HistoricalGlyphSvg.tsx`, dựng khung tải `ancient_glyph_manifest.json` và fallback trung thực có link Tiểu Học Đường / CUHK.
- **QA Gate P0:** `python scripts/verify/run_fact_verification.py --strict` đạt `CRITICAL = 0`.

### Pha P1 — Lấp Đầy 2 Trụ Cột Cốt Lõi (Lịch sử chữ + Mạng Họ Chữ & Bộ Kiện)
- **Mục tiêu:** Đưa độ phủ "hiểu chữ từ bản chất" từ 8% (200 chữ) lên **100% kho 2.500 chữ**.
- **Hạng mục:**
  1. **Kho Chữ Cổ Chuẩn Đợt 1 (`hanzi-data-harvester` + `hanzi-etymology-curator`):** Tải và kiểm duyệt giấy phép bộ vector **Tiểu triện (說文小篆)** + **Lệ thư** + **Giáp cốt/Kim văn khảo cổ** cho 200 chữ Chặng 1 trước, tiếp đến 400 chữ Chặng 2, ghi đầy đủ `sources/provenance/` SHA-256 và `ancient_glyph_manifest.json`.
  2. **Từ nguyên rút gọn cho 2.300 chữ Chặng 2–4 (`hanzi-etymology-curator`):** Khai thác khung từ `hanzi_etymology_dict` + Unihan (đã nằm trong 12 nguồn) để sinh `etymology_compact` (`luc_thu`, `original_meaning_vi`, `meaning_evolution_vi`, `verification_status`) chia chunk `<= 400 KB`.
  3. **Bổ sung cấu tạo bộ kiện & Mở rộng 250–300 Bộ Kiện (`hanzi-component-architect`):**
     - Điền `ids`, `semantic_part`, `phonetic_part` cho 400 chữ Chặng 2 và 662 chữ Chặng 3–4 đang trống (dùng `cjkvi_ids` + `makemeahanzi`).
     - Mở rộng `components_core.json` từ 120 → **280 bộ kiện** (chuẩn Dong Chinese Top 300).
     - Xây dựng `app/public/data/phonetic_series_network.json` (**30+ họ thanh phù**) + giao diện **Bản đồ Mạng Họ Chữ** tương tác + mở rộng Xưởng Ghép Chữ ra toàn bộ 2.500 chữ.

### Pha P2 — Lộ Trình Học Hợp Lý, SRS Toàn Kho & Giao Diện Đẹp (`/boost` 2.0)
- **Mục tiêu:** Trải nghiệm học mượt, không ngợp, nhớ sâu toàn bộ 2.500 chữ, giao diện chuẩn hệ thiết kế Stitch (`DESIGN.md`).
- **Hạng mục:**
  1. **Mở rộng SM-2 SRS cho cả 2.500 chữ (`hanzi-app-qa-builder`):** Nâng cấp `useSrsProgress.ts`, `curriculum.ts`, `HomeView.tsx` để lịch ôn SM-2 + nút chấm điểm (`Quên / Khó / Nhớ / Quá dễ`) hoạt động đồng nhất trên Chặng 1–4; cập nhật bộ đếm tiến độ thực (`X / 2.500` + tách theo chặng) và thêm nút **Xuất / Nhập tiến độ (JSON)** tránh mất dữ liệu khi đổi máy.
  2. **Tái sắp xếp lộ trình & Nhịp học ngày (`hanzi-ux-pedagogy-designer` + `hanzi-lead`):**
     - Rà 7 chữ HSK 3+ ở Chặng 1 và 302 chữ HSK 1–2 đang rơi sang Chặng 2–4 để xếp lại lộ trình tăng dần tự nhiên (giữ nguyên tính liên kết họ chữ).
     - Chia nhỏ các chủ đề Chặng 3–4 (60–130 chữ) thành **Nhiệm vụ ngày (8–10 chữ/ngày · 15 phút)** tương tự Chặng 1 để người học không bị ngợp.
     - Đổi mô tả Chặng 1 trung thực hơn (*"30 ngày nắm 200 chữ nền móng & giao tiếp sinh tồn"*).
  3. **Nâng cấp Giao diện `/boost` theo Stitch (`hanzi-ux-pedagogy-designer` + `hanzi-app-qa-builder`):**
     - Tối ưu phân cấp thị giác 3 lớp tối giản (Rule 01): Thẻ chữ gọn, khung trưng bày chữ cổ mang thẩm mỹ cổ trang trang nhã (giấy tuyên chỉ + ấn triện đỏ chu sa + nguồn trích dẫn rõ ràng), chuyển tab mượt trên mobile/desktop.
     - Thêm chế độ **Tập viết theo trí nhớ (Active Recall)** ẩn nét mờ và bổ sung `stroke_indices` tô màu nét theo Nghĩa phù/Thanh phù cho Chặng 2–4.

### Pha P3 — Nghe – Nói – Đọc – Viết Thực Chiến (Giao Tiếp Đời Sống)
- **Mục tiêu:** Đạt năng lực nghe–nói–đọc–viết thực tế khi sống tại Trung Quốc.
- **Hạng mục:**
  1. **Âm thanh & Luyện nghe phân biệt (`hanzi-phonetics-coach` + `hanzi-app-qa-builder`):**
     - Sinh gói MP3 tách nạp theo chặng (lazy-load) cho 1.757 chữ Chặng 3–4 + từ ghép + câu ví dụ.
     - Bổ sung quy tắc **Thanh nhẹ (轻声)** và **Nhi hóa (儿化)** vào Phòng Luyện Phát Âm; tăng bài "Nhìn chữ đoán âm" từ 16 → 200+ câu sinh động theo SRS.
     - Thêm bài **Luyện nghe phân biệt cặp âm dễ nhầm** (`zh/z`, `q/ch`, `ü/u`, `-n/-ng`) và **Nghe chép (Dictation)** (giữ ứng dụng nhẹ, không tích hợp ghi âm / Web Speech Recognition / so sánh Pitch Contour).
  2. **Mở rộng `/boost` Ghép câu & Đọc hiểu (`hanzi-phonetics-coach` + `hanzi-ux-pedagogy-designer` + `hanzi-app-qa-builder`):**
     - Bổ sung **15 khung ngữ pháp tần suất cao**: Thể (`过`, `着`, `在…呢`, `了` kép), Bổ ngữ (`得`, kết quả `听懂/做完`, xu hướng `拿出来/走进去`, khả năng `听不懂`), Cấu trúc (`是…的`, `把`/`被` mở rộng, câu hỏi `呢/吧/还是/是不是`).
     - Thêm **Bảng 30 lượng từ thông dụng** (`个, 本, 杯, 张, 件, 条, 位, 辆...`).
     - Thêm **Câu ví dụ ngữ cảnh cho 1.900 chữ Chặng 3–4**, **Đoạn đọc hiểu đời sống ngắn** (tin nhắn WeChat, thực đơn, biển báo, thông báo) và **Bài dịch Việt → Trung có gợi ý phản hồi**.

---

## 4. Phân Công 8 Agent & Cơ Chế Nghiệm Thu Chéo

| Pha | Agent thực thi chính | Agent kiểm toán độc lập (Veto Gate) | Lệnh nghiệm thu bắt buộc |
|---|---|---|---|
| **P0** | `hanzi-etymology-curator`, `hanzi-phonetics-coach`, `hanzi-app-qa-builder`, `hanzi-data-harvester` | `hanzi-fact-verifier` | `python scripts/verify/run_fact_verification.py --write-report --strict` |
| **P1** | `hanzi-data-harvester`, `hanzi-etymology-curator`, `hanzi-component-architect`, `hanzi-app-qa-builder` | `hanzi-fact-verifier` | `validate-workspace` + `validate-samples` + `validate-release` + `run_fact_verification.py --strict` |
| **P2** | `hanzi-ux-pedagogy-designer`, `hanzi-app-qa-builder`, `hanzi-lead` | `hanzi-fact-verifier` | Python `unittest` + `npm.cmd run typecheck; lint; test; build` + `run_fact_verification.py --strict` |
| **P3** | `hanzi-phonetics-coach`, `hanzi-ux-pedagogy-designer`, `hanzi-app-qa-builder` | `hanzi-fact-verifier` | Toàn bộ QA Gate 7 (`.agents/workflows/07-qa-academic-and-release.md`) |

> **Quy tắc bất biến:** Không bất kỳ pha nào được đánh dấu hoàn thành nếu `hanzi-fact-verifier` chưa chạy lại trên dữ liệu & mã nguồn thực tế và xác nhận mã lỗi tương ứng đã biến mất trong `reports/audit/latest_verification_report.json`.
