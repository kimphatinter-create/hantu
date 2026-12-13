# Kiến Trúc Dữ Liệu 12 Nguồn Mở & Sư Phạm 4 Trụ Cột

## 1. Bản đồ Đấu nối 12 Nguồn Dữ Liệu → 4 Trụ Cột Học Tập

| Trụ cột trong App | Nguồn dữ liệu mở chính | Giá trị mang lại cho người Việt |
|---|---|---|
| **1. Lịch sử hình thành chữ & Ý nghĩa** *(Ưu tiên #1)* | `Tiểu Học Đường (Sinica)` · `CUHK Đa Công Năng Tự Khố` · `Hanzi Etymology Dict` · `Zi.tools` · `Zdic` · `Hanziyuan` *(bắt buộc đối chiếu chéo)* | Hiểu tận gốc chữ biến đổi qua 5 thời kỳ (*Giáp cốt → Kim văn → Tiểu triện → Lệ thư → Khải thư*), hiểu nghĩa gốc & lý do chuyển nghĩa thay vì học vẹt. |
| **2. Mặt chữ & Phương pháp ghép chữ** *(Ưu tiên #2)* | `CJKVI-IDS` · `Dong Chinese Top 300 Components` · `Make Me a Hanzi` · `Unicode Unihan` · `Zi.tools` | Phân biệt rõ **214 Bộ thủ** vs **~300 Bộ kiện**, tách rạch ròi **Nghĩa phù** (gợi nghĩa) + **Thanh phù** (gợi âm) để học 1 bộ kiện đẻ ra 5–10 chữ Hình thanh, rồi ghép thành từ đôi theo Hán-Việt. |
| **3. Phát âm & Cầu nối Hán-Việt** | `Ytenx (Quảng Vận)` · `Unicode Unihan (kMandarin, kVietnamese)` · `Zdic` | Nắm chắc Pinyin + 4 thanh điệu + thanh nhẹ, sửa lỗi khẩu hình đặc thù của người Việt, tận dụng quy luật chuyển âm lịch sử từ vốn từ Hán-Việt sẵn có. |
| **4. Cách viết tương tác** | `Make Me a Hanzi (SVG)` · `Hanzi Writer` | Xem hoạt ảnh thứ tự nét chuẩn, tô theo nét mờ, tự viết kiểm tra bút thuận trực tiếp trong app web/mobile. |

---

## 2. Luồng Dữ Liệu (ETL Pipeline)

```text
[6 Kho GitHub Mở] + [6 Kho Web Từ nguyên/Bộ kiện (Polite Cache)]
                          │
                          ▼
              data/raw/  (Local Only + SHA-256 Provenance)
                          │  hanzi-data-harvester (scripts/hanzi_cli.py, ids_parser.py)
                          ▼
            data/normalized/  (UTF-8 NFC, chỉ mục chữ + IDS + Unihan + Ytenx)
                          │
        ┌─────────────────┼─────────────────┐
        ▼                 ▼                 ▼
hanzi-etymology   hanzi-component    hanzi-phonetics
   -curator         -architect           -coach
 (5 thời kỳ +     (300 Bộ kiện +     (Pinyin + Ytenx
  kiểm chứng)     IDS + Hình thanh)   ↔ Hán-Việt)
        └─────────────────┼─────────────────┘
                          ▼
       data/curated/  (Validate 100% qua schemas/ & workspace_validator.py)
                          │
                          ▼  hanzi-app-qa-builder (chunk <= 400 KB) + Stitch (DESIGN.md)
    app/public/data/  ──► Ứng dụng học tối giản 4 Trụ Cột + Hanzi Writer ──► Vercel Edge CDN (`vercel.json`)
```

---

## 3. Ví dụ Minh họa Phương pháp Học 1 Cụm Chữ (Họ Thanh Phù `青`)

Thay vì học rời rạc từng chữ rồi quên, người Việt học theo đúng chuỗi:
1. **Hiểu gốc 1 bộ kiện `青` (*qīng* — Hán-Việt: *Thanh*):** Trên là cây non mọc (`生`), dưới là giếng khoáng chất màu xanh ngọc (`丹`) → nghĩa gốc là màu xanh tươi của cỏ cây/ngọc bích.
2. **Nhân bản 5 chữ Hình thanh trong 3 phút** (*1 mảnh gợi NGHĨA + `青` gợi ÂM*):
   - `氵` (nước) + `青` → **`清`** (*qīng* · *Thanh*): Nước trong (*thanh khiết*).
   - `日` (mặt trời) + `青` → **`晴`** (*qíng* · *Tình*): Trời nắng quang đãng (*tình lãng*).
   - `讠` (lời nói) + `青` → **`请`** (*qǐng* · *Thỉnh*): Mời, xin (*thỉnh cầu*).
   - `忄` (trái tim) + `青` → **`情`** (*qíng* · *Tình*): Tình cảm (*tình yêu*).
   - `米` (hạt gạo) + `青` → **`精`** (*jīng* · *Tinh*): Gạo giã kỹ → tinh hoa (*tinh thần*).
3. **Ghép thành từ đôi quen thuộc:** `请坐` (thỉnh tọa = mời ngồi), `晴天` (tình thiên = ngày nắng), `清楚` (thanh sở = rõ ràng).
4. **Tập viết 30 giây:** Viết quen khung `青` 1 lần là viết đúng bút thuận cho cả 5 chữ chỉ cần đổi mảnh bên trái!
