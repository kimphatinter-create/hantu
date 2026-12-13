---
description: Biên soạn tri thức trọng tâm #1 (Lịch sử 5 thời kỳ & Ý nghĩa) và trọng tâm #2 (Bộ kiện Nghĩa phù/Thanh phù & Phương pháp ghép chữ) cho người Việt.
---
# Workflow 03 — Biên Soạn Lịch Sử Chữ, Ý Nghĩa & Phương Pháp Ghép Chữ

- **Phụ trách:** `hanzi-etymology-curator` (Trọng tâm #1) + `hanzi-component-architect` (Trọng tâm #2)
- **Đầu vào:** `data/normalized/`, `schemas/hanzi_entry.schema.json`, `schemas/component_entry.schema.json`

## Các bước thực thi

1. **Xây dựng kho Bộ kiện cốt lõi (`hanzi-component-architect`):**
   - Tạo `data/curated/components/components_core.json` cho ~300 bộ kiện nền tảng (gắn rõ `is_kangxi_radical`, nghĩa gốc, hình ảnh cổ, vai trò chủ đạo `semantic`/`phonetic`/`both`, các biến thể hình viết như `水 ↔ 氵`, `心 ↔ 忄`, `手 ↔ 扌`, `人 ↔ 亻`).
2. **Biên soạn tiến hóa 5 thời kỳ & Ý nghĩa (`hanzi-etymology-curator`):**
   - Với mỗi chữ mục tiêu, tổng hợp dữ liệu từ `hanzi_etymology_dict`, `xiaoxue_sinica`, `cuhk_multi_function`, `zi_tools`, `zdic` (và đối chiếu chéo nếu có dùng `hanziyuan`).
   - Viết bằng tiếng Việt tối giản (Rule 01):
     - `evolution_stages`: đủ 5 mốc `giap_cot → kim_van → tieu_trien → le_thu → khai_thu` (ghi rõ `"available": false` nếu chữ ra đời muộn).
     - `original_meaning_vi`: 1 câu ngắn chỉ rõ nghĩa gốc ban đầu.
     - `meaning_evolution_vi`: hành trình chuyển từ nghĩa gốc sang nghĩa dùng ngày nay.
     - `story_vi`: câu chuyện ngắn 1–2 câu dễ nhớ ngay lần đầu.
     - `mnemonic_vi`: chỉ điền khi chữ bị Lệ biến/Giản hóa quá khác hình gốc — tách rõ khỏi từ nguyên thật.
3. **Dựng cây IDS & Mạng Ghép chữ Hình thanh (`hanzi-component-architect`):**
   - Chạy `scripts/ids_parser.py` phân tách cấu trúc hình học sang tiếng Việt (Trái–Phải, Trên–Dưới, Bao quanh...).
   - Gắn vai trò từng bộ kiện (`semantic` Nghĩa phù / `phonetic` Thanh phù / `iconic` / `distinguishing`).
   - Gom cụm **Họ Thanh phù** tại `data/curated/phonetic_series/` (ví dụ họ `青`: `清 · 晴 · 请 · 情 · 精`) và viết công thức `composition_formula_vi` + `compound_words[]` (từ ghép 2 chữ kèm tách nghĩa Hán-Việt).
4. **Kiểm định tự động:**
   ```powershell
   python scripts/hanzi_cli.py validate-samples
   python -m unittest discover -s tests -v
   ```

## QA Gate 3
- 100% bản ghi pass `schemas/hanzi_entry.schema.json` và `schemas/component_entry.schema.json`.
- 0% bản ghi có `verification_status == "verified"` mà chỉ dẫn nguồn `hanziyuan`.
- 100% chữ `luc_thu == "hinh_thanh"` có đủ ít nhất 1 `semantic` + 1 `phonetic` + `phonetic_series_id`.
- 100% chuỗi IDS hợp lệ qua `scripts/ids_parser.py`.
