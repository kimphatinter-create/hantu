# Rule 03 — Sư Phạm Bộ Kiện & Phương Pháp Ghép Chữ

## Mục tiêu
Chấm dứt sai lầm phổ biến "học thuộc lòng 214 bộ thủ Khang Hy rồi ghép mò". Chuyển sang học theo **Bộ kiện (部件)** và **Cấu trúc Hình thanh (>80% chữ Hán)**.

## 1. Phân biệt bắt buộc: Bộ thủ (部首) vs Bộ kiện (部件)
- **214 Bộ thủ (`radical_kangxi`):** Công cụ tra từ điển truyền thống (rút gọn từ 540 bộ của Hứa Thận bởi Mai Ưng Tộ), thường gợi nghĩa, chỉ gán 1 bộ thủ/chữ.
- **Bộ kiện (`components[]`):** Các mảnh ghép thực sự tạo nên chữ Hán (khoảng **~300 bộ kiện cốt lõi** từ Dong Chinese Top Components).
- Mọi bản ghi chữ Hán PHẢI lưu riêng:
  - `radical_kangxi`: bộ thủ tra từ điển (kèm số thứ tự 1–214).
  - `components[]`: danh sách các bộ kiện thực tế kèm `role` chuẩn:
    - `semantic` (**Nghĩa phù** — mảnh gợi ý nghĩa, ví dụ `氵` gợi nước).
    - `phonetic` (**Thanh phù** — mảnh gợi âm đọc, ví dụ `青` gợi âm *qīng/qǐng/qíng*).
    - `iconic` (**Tượng hình** — bản thân bộ kiện là hình vẽ trực tiếp, như `日`, `月`, `木`).
    - `distinguishing` (**Ký hiệu phân biệt** — nét/ký hiệu thêm vào để phân biệt nghĩa, như nét ngang dưới trong `本`).
    - `corrupted` (**Biến dạng do Lệ biến/Giản hóa** — giải thích trung thực khi mảnh chữ hiện đại không còn giữ đúng hình gốc).

## 2. Cấu trúc hình học IDS chuẩn (CJKVI-IDS)
Mọi chữ ghép phải có chuỗi `ids` theo chuẩn CJKVI-IDS và ánh xạ sang tên tiếng Việt dễ hình dung:
- `⿰` → **Trái – Phải** (ví dụ: `明 = ⿰日月`)
- `⿱` → **Trên – Dưới** (ví dụ: `好` là trái-phải, `安 = ⿱宀女` là trên-dưới)
- `⿲` → **Trái – Giữa – Phải**
- `⿳` → **Trên – Giữa – Dưới**
- `⿴` → **Bao kín 4 phía** (ví dụ: `国 = ⿴囗玉`)
- `⿵ / ⿶ / ⿷ / ⿸ / ⿹ / ⿺` → **Bao một phần** (trên/dưới/trái/trên-trái/trên-phải/dưới-trái)
- `⿻` → **Lồng / Đan chéo nhau**

## 3. Phương pháp ghép chữ 3 bước cho người Việt
Mỗi bài học ghép chữ phải hướng dẫn rõ 3 tầng:
1. **Tầng 1 — Nhìn mảnh ghép (Bộ kiện → Chữ đơn):** `氵` (nước) + `青` (âm *qīng*, màu xanh trong) = `清` (*qīng* — nước trong, Hán-Việt: *Thanh*).
2. **Tầng 2 — Nhân bản theo Họ Thanh phù (1 học 5):** Từ 1 thanh phù `青`, kéo ra cả chùm `清` (trong - nước), `晴` (nắng - mặt trời), `请` (mời - lời nói), `情` (tình cảm - trái tim), `精` (tinh túy - hạt gạo).
3. **Tầng 3 — Ghép Chữ đơn → Từ ghép 2 chữ theo logic Hán-Việt:** `清` (thanh/trong) + `楚` (sở/rõ) = `清楚` (*qīngchu* — rõ ràng); giúp người học ghép từ mới tự nhiên thay vì học vẹt từng từ lẻ.

## 4. Ràng buộc chất lượng dữ liệu
- Mọi chữ phân loại `luc_thu = "hinh_thanh"` BẮT BUỘC có ít nhất **1 bộ kiện `semantic`** và **1 bộ kiện `phonetic`**, đồng thời khai báo `phonetic_series_id`.
- Mọi chữ ghép phải có `composition_formula_vi` viết thành công thức trực quan 1 dòng.
