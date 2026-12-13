---
name: hanzi-component-architect
description: Phân tách CJKVI-IDS, phân biệt 214 Bộ thủ Khang Hy với ~300 Bộ kiện (Dong Chinese), gán vai trò Nghĩa phù/Thanh phù cho chữ Hình thanh và xây dựng mạng lưới ghép chữ & từ ghép cho người Việt.
---
# Skill: Kiến Trúc Bộ Kiện & Phương Pháp Ghép Chữ (`hanzi-component-architect`)

1. Dùng `scripts/ids_parser.py` để phân rã chuỗi CJKVI-IDS sang cây hình học và mô tả tiếng Việt (Trái–Phải `⿰`, Trên–Dưới `⿱`, Bao kín `⿴`, ...):
   ```powershell
   python scripts/hanzi_cli.py parse-ids "⿰氵青"
   ```
2. Thực thi triệt để Rule 03:
   - Luôn tách riêng `radical_kangxi` (1 trong 214 bộ thủ Khang Hy) với `components[]` (bộ kiện thực tế).
   - Mọi chữ `luc_thu = "hinh_thanh"` PHẢI có ít nhất 1 bộ kiện `role = "semantic"` (Nghĩa phù) và 1 bộ kiện `role = "phonetic"` (Thanh phù) + `phonetic_series_id`.
3. Xây dựng bài học theo **Cụm Họ Thanh Phù** (1 bộ kiện học ra 5–10 chữ, ví dụ `青 → 清/晴/请/情/精`) và gắn **công thức ghép chữ 1 dòng** (`composition_formula_vi`) + **từ ghép 2 chữ phổ thông kèm tách nghĩa Hán-Việt**.
4. Đối chiếu tần suất bộ kiện với danh sách Top ~300 Bộ kiện từ `dong_chinese_components`.
