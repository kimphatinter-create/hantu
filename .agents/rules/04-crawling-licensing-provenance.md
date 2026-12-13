# Rule 04 — Crawl Lịch Sự, Bản Quyền & Truy Xuất Nguồn (Provenance)

## Mục tiêu
Khai thác tối đa 12 nguồn dữ liệu mở miễn phí một cách hợp pháp, ổn định, có thể tái lập (reproducible), không làm quá tải máy chủ học thuật và không vi phạm bản quyền.

## 1. Thứ tự ưu tiên thu thập (GitHub-First)
1. **Ưu tiên số 1 — 6 Kho GitHub dữ liệu thô miễn phí (Tải trực tiếp / git clone / raw HTTPS):**
   - `skishore/makemeahanzi` (SVG nét viết, phân rã, gợi ý từ nguyên — LGPL/Arphic Public License cho graphics + MIT/Apache cho code/dict theo LICENSE của repo).
   - `cjkvi/cjkvi-ids` (Chuỗi IDS ~89.000 chữ — GPL/CC-BY-SA).
   - `lbm364dl/hanzi-etymology-dict` (Tổng hợp 16 nguồn mở, Lục thư, cổ âm).
   - `chanind/hanzi-writer` & `hanzi-writer-data` (MIT — thư viện JS tập viết + JSON nét).
   - `unicode-org/unihan-database` (Unicode License — chuẩn 102.000+ chữ, bộ thủ Khang Hy, giản-phồn, `kMandarin`, `kVietnamese`).
   - `BYVoid/ytenx` (Dữ liệu âm vận lịch sử Quảng Vận & Thượng cổ Hán ngữ).
2. **Ưu tiên số 2 — 6 Kho Web học thuật & sư phạm (Crawl lịch sự có chọn lọc theo danh sách chữ mục tiêu):**
   - `xiaoxue.iis.sinica.edu.tw` (Tiểu Học Đường — Viện Nghiên cứu Trung ương Đài Loan)
   - `humanum.arts.cuhk.edu.hk` (Hán Ngữ Đa Công Năng Tự Khố — CUHK)
   - `zi.tools` (字統網)
   - `zdic.net` (汉典)
   - `hanziyuan.net` (Chinese Etymology — có mở mã nguồn trên GitHub)
   - `dong-chinese.com/dictionary/topComponents` (Top ~300 Bộ kiện)

## 2. Kỷ luật Crawl lịch sự (Polite Crawling Policy)
- Mọi script web crawler BẮT BUỘC:
  - Dùng `User-Agent` định danh rõ ràng (ví dụ: `HanziVNResearchBot/1.0 (+educational-noncommercial)`).
  - Kiểm tra và tuân thủ `robots.txt` của tên miền đích.
  - Giới hạn tốc độ `rate_limit_s >= 1.5` giây/request (`>= 2.0s` với các máy chủ đại học/viện nghiên cứu như Sinica & CUHK).
  - **Không bao giờ** crawl toàn bộ hàng chục nghìn trang không cần thiết — chỉ truy vấn theo danh sách mục tiêu (`target_chars.txt`: Đợt 1 = 300 bộ kiện + 300 chữ cốt lõi) và **cache kết quả cục bộ** tại `data/raw/`.
  - Hỗ trợ cờ `--dry-run` để kiểm tra danh sách URL và kế hoạch tải mà không gửi request thật.

## 3. Tường lửa Bản quyền & Truy xuất Nguồn (Provenance)
- **Tầng nội bộ (`data/raw/`, `data/normalized/`):** Lưu bản tải thô, chỉ dùng cục bộ để đối chiếu & biên soạn. KHÔNG commit hoặc đóng gói nguyên văn trang web học thuật có bản quyền vào bundle frontend.
- **Tầng công khai (`data/curated/`, `app/public/data/`):**
  - Chứa dữ liệu cấu trúc mở (Unicode Unihan, IDS, Make Me a Hanzi SVG/Hanzi Writer theo đúng điều khoản license & ghi công rõ ràng tại trang *Nguồn dữ liệu & Bản quyền* trong app).
  - Mọi bài giải thích tiếng Việt trong `data/curated/` PHẢI được **biên soạn mới hoàn toàn** bằng tiếng Việt trên cơ sở tổng hợp đối chiếu nhiều nguồn học thuật + đính kèm trường `sources[]` trích dẫn minh bạch.
- **Provenance bắt buộc:** Mỗi lượt tải từ nguồn ngoài phải sinh tệp `sources/provenance/<source_id>.json` ghi rõ `source_id`, `fetched_at_utc`, `url`, `license`, `sha256`, `record_count`.
- **Giới hạn kích thước bundle:** Mọi tệp JSON phục vụ web trong `app/public/data/` phải `<= 400 KB` (chia chunk theo nhóm chữ / bộ kiện).
