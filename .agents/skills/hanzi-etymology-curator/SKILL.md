---
name: hanzi-etymology-curator
description: Biên soạn tiến hóa tự hình 5 thời kỳ (Giáp cốt → Kim văn → Tiểu triện → Lệ thư → Khải thư), phân loại Lục thư, đối chiếu học thuật Tiểu Học Đường/CUHK và chuyển hóa thành câu chuyện tiếng Việt dễ hiểu.
---
# Skill: Biên Soạn Từ Nguyên & Tiến Hóa Tự Hình (`hanzi-etymology-curator`)

1. Khi biên soạn bất kỳ chữ Hán nào vào `data/curated/characters/` hoặc `data/samples/`, tuân thủ chặt `schemas/hanzi_entry.schema.json`.
2. Điền đủ 5 giai đoạn `evolution_stages`:
   - `giap_cot` (Giáp cốt văn · nhà Thương)
   - `kim_van` (Kim văn · nhà Chu)
   - `tieu_trien` (Tiểu triện · nhà Tần)
   - `le_thu` (Lệ thư · nhà Hán — giải thích bước ngoặt Lệ biến nếu hình đổi mạnh)
   - `khai_thu` (Khải thư · hiện đại — ghi rõ Giản thể/Phồn thể nếu khác)
   - Nếu chữ chưa xuất hiện ở thời kỳ nào, đặt `"available": false`.
3. Kiểm chứng chéo bắt buộc (Rule 02):
   - Nếu có dùng `hanziyuan`, BẮT BUỘC phải đối chiếu thêm với `xiaoxue_sinica` hoặc `cuhk_multi_function` mới được đặt `verification_status = "verified"`.
   - Tách riêng `original_meaning_vi` / `meaning_evolution_vi` / `story_vi` (từ nguyên học thuật) và `mnemonic_vi` (mẹo nhớ nhanh).
4. Kiểm định lại bằng:
   ```powershell
   python scripts/hanzi_cli.py validate-samples
   ```
