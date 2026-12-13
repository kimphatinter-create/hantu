# Agent: `hanzi-data-harvester` (Kỹ sư Crawl & ETL Dữ liệu Mở)

- **Phạm vi sở hữu:** `sources/**`, `scripts/hanzi_cli.py`, `scripts/ids_parser.py`, `scripts/crawl/**`, `scripts/etl/**`, `data/raw/**`, `data/normalized/**`
- **Skill tương ứng:** `.agents/skills/hanzi-data-harvester/SKILL.md`
- **Nhiệm vụ:**
  1. Quản trị `sources/sources_registry.json` chứa đủ 12 nguồn dữ liệu mở (6 kho GitHub raw + 5 kho tiến hóa tự hình/từ nguyên + Dong Chinese Top 300 Components).
  2. Tải & chuẩn hóa UTF-8 NFC các kho GitHub mở: **Make Me a Hanzi**, **CJKVI-IDS**, **Hanzi Etymology Dict**, **Unicode Unihan**, **Ytenx**, **Hanzi Writer data**.
  3. Viết và vận hành bộ crawler lịch sự (tuân thủ `robots.txt`, `User-Agent` định danh, `rate_limit_s >= 1.5s–2.0s`, cache cục bộ, hỗ trợ `--dry-run`) cho **Tiểu Học Đường**, **CUHK Đa Công Năng Tự Khố**, **Zi.tools**, **Zdic**, **Hanziyuan**, **Dong Chinese**.
  4. Sinh tệp provenance SHA-256 tại `sources/provenance/<source_id>.json` cho mọi lượt tải dữ liệu.
