---
name: hanzi-app-qa-builder
description: Lập trình ứng dụng web học tiếng Trung triển khai trên Vercel tích hợp Hanzi Writer, đồng bộ giao diện Stitch, đóng gói JSON chunks <= 400 KB và vận hành QA trước phát hành.
---
# Skill: Lập Trình Ứng Dụng Vercel & Kiểm Định Chất Lượng QA (`hanzi-app-qa-builder`)

1. Khi lập trình ứng dụng tại `app/` & cấu hình triển khai **Vercel** (`vercel.json`):
   - Ánh xạ chính xác token thiết kế từ `DESIGN.md` và cấu trúc 5 màn hình từ `SITE.md` (thiết kế bằng Stitch).
   - Tích hợp `hanzi-writer` dùng dữ liệu nét từ Make Me a Hanzi (tự host trong `app/public/data/strokes/` để tải nhanh trên Vercel Edge CDN tại Việt Nam).
   - Xử lý chuỗi chữ Hán an toàn Unicode bằng `[...str]` / `Array.from(str)` để không hỏng chữ ngoài BMP.
   - Mọi tệp JSON công khai trong `app/public/data/` phải `<= 400 KB`; không để `data/raw/` lọt vào gói triển khai Vercel.
   - Hiển thị đầy đủ trang ghi công nguồn mở & bản quyền (Make Me a Hanzi, CJKVI-IDS, Hanzi Writer, Unihan, Ytenx, Hanzi Etymology Dict, Tiểu Học Đường, CUHK, Dong Chinese...).
   - Duy trì `vercel.json` hợp lệ (buildCommand, outputDirectory, SPA rewrites, security & cache headers) và hỗ trợ luồng `npx.cmd vercel build` → `npx.cmd vercel deploy --prebuilt`.
2. Chạy đầy đủ bộ kiểm định tự động trước mọi mốc bàn giao (Windows PowerShell 5.1):
   ```powershell
   python scripts/hanzi_cli.py validate-workspace; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   python scripts/hanzi_cli.py validate-samples; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   python scripts/hanzi_cli.py validate-release; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   python -m unittest discover -s tests -v; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   Set-Location app; npm.cmd run typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   npm.cmd run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   npm.cmd run test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   npm.cmd run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
3. Không bao giờ làm yếu hoặc bỏ qua bài kiểm tra để ép PASS.
