# Rule 05 — Chuẩn Kỹ Thuật, Windows PowerShell 5.1 & QA Gate

## 1. Môi trường Windows PowerShell 5.1
- Workspace chạy trên Windows PowerShell 5.1:
  - **KHÔNG** dùng `&&` hay `||`; dùng `;` và kiểm tra `$LASTEXITCODE`.
  - Gọi rõ `python`, `npm.cmd`, `npx.cmd`, `stitch.cmd` (tránh lỗi ExecutionPolicy chặn `.ps1`).
  - Khi chạy Python trên Windows, luôn mở tệp với `encoding="utf-8"` tường minh (tránh lỗi mã hóa `cp1252` làm hỏng chữ Hán, ký tự IDS `⿰⿱` và dấu tiếng Việt).

## 2. Chuẩn hóa Unicode & Dữ liệu
- Mọi tệp `.md`, `.json`, `.py`, `.ts`, `.tsx` bắt buộc lưu dưới dạng **UTF-8 (không BOM)** và chuẩn hóa văn bản **Unicode NFC**.
- Hỗ trợ đầy đủ cả chữ Hán vùng BMP (`U+4E00–U+9FFF`) lẫn chữ cổ/mở rộng Extension A–G (`U+3400–U+4DBF`, `U+20000+`) — tuyệt đối không cắt chuỗi theo UTF-16 code unit trong Python/JS khi xử lý 1 ký tự Hán (dùng `Array.from(str)` hoặc `[...str]` trong JS).
- Ký tự toán tử IDS chuẩn Unicode 15.1 nằm trong dải `U+2FF0–U+2FFF` (16 toán tử: `⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻⿼⿽⿾⿿`).

## 3. Tiêu chuẩn Thiết kế Stitch & Triển khai Vercel
- **Thiết kế Stitch:** `DESIGN.md` và `SITE.md` tại thư mục gốc là nguồn chân lý giao diện; màn hình xuất tham chiếu từ Stitch lưu trong `design/stitch/` (không tự ý sửa `app/src/` để lách kiểm tra).
- **Triển khai Vercel:**
  - Cấu hình `vercel.json` hợp lệ ở thư mục gốc (`buildCommand`, `outputDirectory`, `rewrites` cho SPA/routes, header bảo mật `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` và cache hợp lý cho `/data/*`).
  - Mọi tệp JSON công khai trong `app/public/data/` PHẢI `<= 400 KB`; nghiêm cấm đóng gói `data/raw/` hoặc `data/normalized/` vào bundle deploy lên Vercel.
  - Khi triển khai CLI trên Windows PowerShell, ưu tiên luồng có kiểm định trước: `npx.cmd vercel build` → kiểm tra output → `npx.cmd vercel deploy --prebuilt` (preview) / `--prod` (production). Không commit tệp bí mật `.env*` hoặc `.vercel/`.
  - **Quy tắc tự động phát hành:** Sau khi hoàn tất cập nhật mã nguồn/dữ liệu cho app và vượt qua QA Gate, BẮT BUỘC deploy thẳng lên **Vercel Production** (`cmd /c "npx.cmd --yes vercel deploy --prod --yes --logs < NUL"`) kèm kiểm tra HTTP 200 trực tiếp trên `https://han-tu-goc.vercel.app` ngay lập tức — **không cần hỏi lại người dùng**.
  - **Đồng bộ phiên bản JS–JSON & Cache-Control:** `vite.config.ts` phải sinh `dist/version.json` (`version` + `dataVersion`); mọi request `/data/*.json` (trừ `/data/strokes/`) gắn `?v=<dataVersion>` trong `loader.ts`; `vercel.json` đặt `Cache-Control: public, max-age=0, must-revalidate` cho `/index.html`, `/version.json` và `/data/(.*)` (chỉ cache dài cho `/assets/*`, `/audio/*` và `/data/strokes/*`). Giao diện `AppErrorBoundary` + `main.tsx` chỉ gọi `event.preventDefault()` trên `vite:preloadError` khi `triggerSafeOneShotReload()` thực sự reload.
  - **Bảo vệ tài nguyên build trong `.vercelignore`:** Tuyệt đối KHÔNG đưa `/app/public/data/strokes` hay `/app/public/audio` vào `.vercelignore`, tránh mất dữ liệu tô màu nét theo bộ kiện hoặc MP3 khi Vercel build từ xa.

## 4. Tiêu chuẩn QA Gate bắt buộc trước khi chuyển pha
Không được chuyển sang pha tiếp theo nếu chưa PASS 100% các kiểm tra tương ứng:
- **Gate Workspace:** `python scripts/hanzi_cli.py validate-workspace` PASS (đủ 7 agent, 7 skill, 5 rules, 7 workflows, không chồng lấn sở hữu file, `sources_registry.json` hợp lệ).
- **Gate Dữ liệu mẫu & Schema:** `python scripts/hanzi_cli.py validate-samples` PASS (đủ 5 giai đoạn lịch sử, kiểm chứng chéo `hanziyuan.net`, đủ `semantic`/`phonetic` cho chữ Hình thanh, Pinyin + thanh điệu hợp lệ, Hán-Việt rõ ràng, kích thước JSON `<= 400 KB`).
- **Gate Thiết kế Stitch & App Vercel:** `python scripts/hanzi_cli.py validate-release` PASS (`DESIGN.md`, `SITE.md`, `vercel.json`, và toàn bộ tệp JSON trong `app/public/data/` `<= 400 KB`, UTF-8 NFC, không rò rỉ `data/raw/`).
- **Gate Unit Tests:** `python -m unittest discover -s tests -v` PASS 100%, không bỏ qua (skip) hoặc làm yếu test cũ để qua cửa.
- **Gate App (từ Pha 6):** `npm.cmd run typecheck` + `npm.cmd run lint` + `npm.cmd run test` + `npm.cmd run build` PASS 100% + kiểm tra Hanzi Writer hoạt động với chữ mẫu.

## 5. Kỷ luật MemPalace
- Lưu các mốc kiến trúc và quyết định dữ liệu vào wing `wing_hoc_tieng_trung`.
- Tham số truyền vào `mempalace_diary_write` PHẢI là chuỗi **ASCII thuần** (không dấu tiếng Việt / chữ Hán trực tiếp trong tham số diary) để tránh lỗi ChromaDB trên Windows.
