---
description: Xây dựng giáo trình phát âm Pinyin, 4 thanh điệu + thanh nhẹ và hệ thống quy luật chuyển âm lịch sử Ytenx (Quảng Vận) <-> Hán-Việt <-> Phổ thông.
---
# Workflow 04 — Xây Dựng Phát Âm Pinyin & Cầu Nối Hán-Việt (Ytenx + Unihan)

- **Phụ trách:** `hanzi-phonetics-coach`
- **Đầu vào:** `data/raw/ytenx/`, `data/raw/unihan/` (`kMandarin`, `kVietnamese`), `data/curated/characters/`

## Các bước thực thi

1. **Giáo trình Pinyin nền tảng cho người Việt (`data/curated/phonetics/pinyin_guide.json`):**
   - 21 thanh mẫu, 36 vận mẫu, chia nhóm theo mức độ gần gũi với tiếng Việt (*Giống tiếng Việt*, *Gần giống cần chỉnh nhẹ*, *Âm mới hoàn toàn: `zh/ch/sh/r`, `j/q/x`, `z/c/s`, `ü`*).
   - 4 thanh điệu + thanh nhẹ (tone 5) với hình dung cao độ 1–5 và so sánh trực giác với dấu tiếng Việt (*Thanh 1 ngang cao*, *Thanh 2 gần dấu sắc*, *Thanh 3 xuống thấp rồi hơi lên*, *Thanh 4 rơi dứt khoát*).
   - Quy tắc biến điệu cốt lõi: Thanh 3 + Thanh 3, biến điệu `一 (yī)` và `不 (bù)`.
2. **Bản đồ chuyển âm Hán-Việt ↔ Phổ thông (`data/curated/hanviet_bridges/sound_rules.json`):**
   - Khai thác dữ liệu **Ytenx (Quảng Vận)** + **Unihan** để rút ra 12–15 quy luật chuyển âm dễ hiểu nhất cho người Việt (ví dụ: chữ Hán-Việt tận cùng `-p/-t/-k` [nhập thanh] mất phụ âm cuối trong tiếng Phổ thông; nhóm thanh mẫu môi `ph-/b-/p-`, nhóm ngạc `j/q/x` ứng với `k/c/t/h` trong Hán-Việt...).
   - Ghi rõ ví dụ minh họa thân thuộc để người học thấy Hán-Việt là "đường tắt đoán âm", không phải lý thuyết ngữ âm học khó nuốt.
3. **Bổ sung khối `pronunciation` & cảnh báo False Friends:**
   - Gắn đầy đủ `pinyin`, `pinyin_numbered`, `tone`, `han_viet`, `han_viet_example_vi`, `vietnamese_pronunciation_tip`, `ytenx_sound_bridge` cho 100% chữ trong `data/curated/characters/`.
   - Lập danh sách cảnh báo từ ghép Hán-Việt khác nghĩa (`false_friend_warning_vi`).

## QA Gate 4
- 100% chữ có Pinyin chuẩn dấu NFC, số thanh `1–5` khớp dấu thanh Pinyin, và âm Hán-Việt hợp lệ.
- Đủ 21 thanh mẫu + 36 vận mẫu + 4 thanh điệu + thanh nhẹ trong `pinyin_guide.json`.
- Tối thiểu 10 quy luật chuyển âm Hán-Việt ↔ Phổ thông có ví dụ thực tế kiểm chứng được từ Ytenx/Unihan.
