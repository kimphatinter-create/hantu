---
name: hanzi-data-harvester
description: Thu thập, chuẩn hóa UTF-8 NFC và quản trị provenance SHA-256 cho 6 kho GitHub mở (Make Me a Hanzi, CJKVI-IDS, Hanzi Etymology Dict, Unihan, Ytenx, Hanzi Writer) và 6 nguồn web từ nguyên/bộ kiện.
---
# Skill: Crawl & ETL Dữ Liệu Chữ Hán Nguồn Mở (`hanzi-data-harvester`)

1. Luôn thao tác qua CLI thống nhất tại `scripts/hanzi_cli.py`:
   ```powershell
   python scripts/hanzi_cli.py list-sources
   python scripts/hanzi_cli.py crawl all --dry-run
   python scripts/hanzi_cli.py crawl makemeahanzi --dry-run
   python scripts/hanzi_cli.py parse-ids "⿰氵青"
   ```
2. Thứ tự ưu tiên crawl:
   - Luôn tải 6 kho **GitHub raw** trước (`makemeahanzi`, `cjkvi_ids`, `hanzi_etymology_dict`, `hanzi_writer`, `unihan`, `ytenx`).
   - Với 6 nguồn web (`xiaoxue_sinica`, `cuhk_multi_function`, `zi_tools`, `zdic`, `hanziyuan`, `dong_chinese_components`), chỉ truy vấn theo danh sách chữ mục tiêu, bắt buộc `rate_limit_s >= 1.5s` (`>= 2.0s` với Sinica & CUHK), tuân thủ `robots.txt` và lưu cache tại `data/raw/`.
3. Mọi tệp tải về phải:
   - Lưu dưới định dạng UTF-8 NFC.
   - Có bản ghi provenance SHA-256 tại `sources/provenance/<source_id>.json`.
4. Không bao giờ ghi đè `data/curated/` bằng dữ liệu thô chưa biên soạn.
