---
description: Tải và chuẩn hóa 6 kho dữ liệu chữ Hán nguồn mở trên GitHub (Make Me a Hanzi, CJKVI-IDS, Hanzi Etymology Dict, Hanzi Writer, Unihan, Ytenx) kèm SHA-256 provenance.
---
# Workflow 01 — Tải & Chuẩn Hóa 6 Kho Dữ Liệu Mở GitHub

- **Phụ trách:** `hanzi-data-harvester`
- **Đầu vào:** `sources/sources_registry.json`
- **Nguồn mục tiêu (Ưu tiên #1 — GitHub Raw/Release):**
  1. `makemeahanzi` (`skishore/makemeahanzi` — `dictionary.txt`, `graphics.txt`)
  2. `cjkvi_ids` (`cjkvi/cjkvi-ids` — `ids.txt`)
  3. `hanzi_etymology_dict` (`lbm364dl/hanzi-etymology-dict` — dữ liệu tổng hợp 16 nguồn)
  4. `hanzi_writer` (`chanind/hanzi-writer` / `hanzi-writer-data` — JSON nét vẽ tương tác)
  5. `unihan` (`unicode-org/unihan-database` — `Unihan_Readings.txt`, `Unihan_Variants.txt`, `Unihan_IRGSources.txt`, `Unihan_RadicalStrokeCounts.txt`)
  6. `ytenx` (`BYVoid/ytenx` — dữ liệu Quảng Vận & Thượng cổ Hán ngữ)

## Các bước thực thi (Windows PowerShell 5.1)

1. Kiểm tra danh mục nguồn và chạy thử không tải mạng (`--dry-run`):
   ```powershell
   python scripts/hanzi_cli.py list-sources --category github_dataset
   python scripts/hanzi_cli.py crawl all --category github_dataset --dry-run
   ```
2. Tải thực tế từng kho dữ liệu mở vào `data/raw/<source_id>/`:
   ```powershell
   python scripts/hanzi_cli.py crawl makemeahanzi
   python scripts/hanzi_cli.py crawl cjkvi_ids
   python scripts/hanzi_cli.py crawl unihan
   python scripts/hanzi_cli.py crawl hanzi_etymology_dict
   python scripts/hanzi_cli.py crawl ytenx
   ```
3. Chuẩn hóa UTF-8 NFC & dựng chỉ mục đối chiếu nhanh tại `data/normalized/` (tách bảng chữ giản-phồn, bộ thủ Khang Hy, IDS, nét vẽ, `kMandarin`, `kVietnamese`).

## Đầu ra bắt buộc
- `data/raw/<source_id>/...` (nguyên bản tải về)
- `sources/provenance/<source_id>.json` (chứa `url`, `fetched_at_utc`, `license`, `sha256`, `bytes`)
- `data/normalized/char_index.json` hoặc SQLite cục bộ tại `data/normalized/hanzi_core.sqlite`

## QA Gate 1
- Đủ 6/6 kho GitHub có tệp provenance SHA-256 hợp lệ.
- `makemeahanzi` nạp được `>= 9.000` chữ kèm dữ liệu nét (`strokes` + `medians`).
- `cjkvi_ids` phân giải thành công 100% tập 300 chữ MVP qua `scripts/ids_parser.py`.
- 100% tệp chuẩn hóa đạt UTF-8 NFC không lỗi mã hóa trên Windows.
