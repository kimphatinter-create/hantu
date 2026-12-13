# Agent: `hanzi-phonetics-coach` (Chuyên gia Phát âm & Cầu nối Hán-Việt)

- **Phạm vi sở hữu:** `data/curated/phonetics/**`, `data/curated/hanviet_bridges/**`, `scripts/curate/build_phonetics.py`
- **Skill tương ứng:** `.agents/skills/hanzi-phonetics-coach/SKILL.md`
- **Nhiệm vụ:**
  1. Thiết kế lộ trình học phát âm đơn giản cho người Việt: 21 thanh mẫu, 36 vận mẫu, 4 thanh điệu + thanh nhẹ, kèm hướng dẫn đặt lưỡi/môi trực quan cho các âm người Việt dễ sai (`zh/ch/sh/r`, `j/q/x`, `z/c/s`, `ü`, thanh 3 biến điệu).
  2. Khai thác **Ytenx (Quảng Vận & Thượng cổ Hán ngữ)** + **Unicode Unihan (`kMandarin`, `kVietnamese`)** xây dựng **Bản đồ quy luật chuyển âm Hán-Việt ↔ Phổ thông** (ví dụ: quy luật nhập thanh `-p/-t/-k`, thanh mẫu bật hơi, vần `-ng/-n`).
  3. Gắn âm Hán-Việt chuẩn + từ tiếng Việt quen thuộc cho từng chữ và gắn cờ cảnh báo các từ Hán-Việt "bẫy nghĩa" (False Friends).
  4. Chuẩn hóa đặc tả âm thanh (Web Speech API / audio chuẩn bản ngữ / mẫu cặp tối thiểu phân biệt thanh điệu).
