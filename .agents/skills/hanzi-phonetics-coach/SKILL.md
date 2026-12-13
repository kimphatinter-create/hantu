---
name: hanzi-phonetics-coach
description: Xây dựng giáo trình phát âm Pinyin, 4 thanh điệu + thanh nhẹ, hướng dẫn khẩu hình cho người Việt và bảng quy luật chuyển âm lịch sử từ Ytenx (Quảng Vận) + Unihan sang Hán-Việt.
---
# Skill: Phát Âm Chuẩn & Cầu Nối Hán-Việt (`hanzi-phonetics-coach`)

1. Với mỗi chữ Hán trong `data/curated/`, đảm bảo đầy đủ khối `pronunciation`:
   - `pinyin` (có dấu thanh chuẩn NFC, ví dụ `qīng`), `pinyin_numbered` (`qing1`), `tone` (1–5), `initial` (thanh mẫu), `final` (vận mẫu).
   - `han_viet` (âm Hán-Việt chuẩn đối chiếu Unihan `kVietnamese` & từ điển chuẩn) + `han_viet_example_vi` (từ tiếng Việt đời sống quen thuộc).
   - `vietnamese_pronunciation_tip`: hướng dẫn khẩu hình cực ngắn cho người Việt (đặc biệt các âm dễ sai: `zh/ch/sh/r`, `j/q/x`, `z/c/s`, `ü`, thanh 3).
   - `ytenx_sound_bridge`: quy luật chuyển âm lịch sử từ Quảng Vận (Ytenx) giúp người Việt đoán Pinyin từ Hán-Việt (ví dụ phụ âm đầu/vần/thanh điệu tương ứng).
2. Gắn cờ `false_friend_warning_vi` cho mọi từ ghép Hán-Việt khác nghĩa với tiếng Việt hiện đại.
3. Không bỏ sót thanh nhẹ (tone `5`) và quy tắc biến điệu thanh 3 / `一` / `不` trong giáo trình phát âm.
