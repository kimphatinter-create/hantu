---
description: Thu thập lịch sự có kiểm soát dữ liệu tiến hóa 5 thời kỳ (Tiểu Học Đường, CUHK, Zi.tools, Zdic, Hanziyuan) và danh sách ~300 Bộ kiện từ Dong Chinese.
---
# Workflow 02 — Thu Thập Tiến Hóa Tự Hình & 300 Bộ Kiện (Polite Harvest)

- **Phụ trách:** `hanzi-data-harvester` (phối hợp kiểm định nguồn với `hanzi-etymology-curator` và `hanzi-component-architect`)
- **Đầu vào:** `sources/sources_registry.json`, danh sách chữ mục tiêu theo từng đợt (Đợt 1 MVP: 300 bộ kiện + 300 chữ cốt lõi)
- **Nguồn mục tiêu (Web học thuật & sư phạm):**
  1. `xiaoxue_sinica` — **Tiểu Học Đường (小學堂)** (`xiaoxue.iis.sinica.edu.tw`, `rate_limit_s >= 2.0s`) — *Thẩm quyền cao nhất về chữ cổ*
  2. `cuhk_multi_function` — **Hán Ngữ Đa Công Năng Tự Khố (CUHK)** (`humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/`, `rate_limit_s >= 2.0s`) — *Thẩm quyền giải thích song ngữ Trung–Anh*
  3. `zi_tools` — **Zi.tools (字統網)** (`zi.tools`, `rate_limit_s >= 1.5s`) — *Cây phả hệ & đối chiếu tự hình*
  4. `zdic` — **Zdic (汉典)** (`zdic.net`, `rate_limit_s >= 1.5s`) — *Nguyên văn Thuyết văn giải tự & Khang Hy*
  5. `hanziyuan` — **Chinese Etymology** (`hanziyuan.net`, `rate_limit_s >= 1.5s`) — *Xem nhanh hình vẽ cổ, BẮT BUỘC đối chiếu chéo với Sinica hoặc CUHK*
  6. `dong_chinese_components` — **Dong Chinese Top Components** (`dong-chinese.com/dictionary/topComponents`, `rate_limit_s >= 1.5s`) — *~300 Bộ kiện tách rõ Nghĩa phù / Thanh phù*

## Các bước thực thi (Windows PowerShell 5.1)

1. Lập danh sách mục tiêu Đợt 1 (`data/raw/target_mvp_chars.txt`: ~300 bộ kiện + ~300 chữ HSK 1–2 & họ thanh phù).
2. Chạy kiểm tra kế hoạch crawl ở chế độ `--dry-run`:
   ```powershell
   python scripts/hanzi_cli.py list-sources --category etymology_web
   python scripts/hanzi_cli.py list-sources --category component_pedagogy
   python scripts/hanzi_cli.py crawl all --category etymology_web --dry-run
   ```
3. Thu thập lịch sự (cache cục bộ theo từng chữ tại `data/raw/<source_id>/`, bỏ qua chữ đã có cache, tự động dừng khi gặp HTTP 429/403).
4. Ghi nhận metadata provenance & nguồn trích dẫn (KHÔNG lưu lại để phân phối công khai nội dung có bản quyền nguyên văn).

## Đầu ra bắt buộc
- Cache tham khảo cục bộ tại `data/raw/<source_id>/`
- `data/normalized/dong_top_components.json` (~300 bộ kiện kèm tần suất & vai trò semantic/phonetic)
- `sources/provenance/<source_id>.json` cho từng nguồn

## QA Gate 2
- 100% request tuân thủ `robots.txt`, `User-Agent` định danh và `rate_limit_s` theo `sources_registry.json`.
- `dong_top_components.json` có `>= 250` bộ kiện phân rõ vai trò Nghĩa phù / Thanh phù.
- Không có bất kỳ chữ nào chỉ lấy dữ liệu từ `hanziyuan` mà không gắn cờ `requires_cross_verification`.
