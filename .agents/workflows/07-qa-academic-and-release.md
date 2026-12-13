---
description: Kiểm định toàn diện chất lượng học thuật từ nguyên, sư phạm bộ kiện, phát âm Hán-Việt, bản quyền nguồn mở, kích thước bundle và sẵn sàng phát hành.
---
# Workflow 07 — Kiểm Định Học Thuật, Bản Quyền & Phát Hành (QA Gate Tổng)

- **Phụ trách:** `hanzi-app-qa-builder` + `hanzi-fact-verifier` + `hanzi-lead` (phối hợp nghiệm thu học thuật cùng `hanzi-etymology-curator`, `hanzi-component-architect`, `hanzi-phonetics-coach`)
- **Đầu vào:** Toàn bộ workspace, `data/curated/**`, `sources/provenance/**`, `app/**`

## Các bước kiểm định bắt buộc (Windows PowerShell 5.1)

1. **Kiểm định cấu trúc Workspace, Thiết kế Stitch, Cấu hình Vercel & Pipeline Python:**
   ```powershell
   python scripts/hanzi_cli.py validate-workspace; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   python scripts/hanzi_cli.py validate-samples; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   python scripts/hanzi_cli.py validate-release; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   python scripts/verify/run_fact_verification.py --write-report --strict; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   python -m unittest discover -s tests -v; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
   ```
2. **Kiểm toán Học thuật & Sư phạm (Academic Audit):**
   - 0% bản ghi gắn `verified` mà chỉ dựa vào `hanziyuan.net` (chưa đối chiếu Tiểu Học Đường / CUHK).
   - 100% chữ Hình thanh chỉ rõ Nghĩa phù (`semantic`) và Thanh phù (`phonetic`).
   - 100% chữ có Pinyin + thanh điệu + âm Hán-Việt (hoặc ghi chú rõ khi không có âm Hán-Việt thông dụng).
   - 100% chữ có kiểm tra phân tách *Từ nguyên thật* vs *Mẹo nhớ*.
3. **Kiểm toán Bản quyền, Kích thước Bundle & Triển khai Vercel:**
   - Không có dữ liệu thô trong `data/raw/` bị rò rỉ vào `app/public/`.
   - 100% tệp JSON trong `app/public/data/` `<= 400 KB`.
   - Trang *Nguồn dữ liệu & Bản quyền* trong app ghi công đầy đủ 12 kho nguồn mở đã dùng theo đúng giấy phép (MIT, LGPL/Arphic, CC-BY-SA, Unicode, nguồn học thuật tham chiếu).
   - Xác minh `app` build sạch và **tự động deploy thẳng lên Vercel Production** (không hỏi xác nhận lại sau khi QA Gate PASS):
     ```powershell
     Set-Location app; npm.cmd run typecheck; npm.cmd run lint; npm.cmd run test; npm.cmd run build
     # Luôn deploy thẳng lên Production sau khi xong việc (đóng stdin < NUL cho Vercel CLI trên Windows):
     cmd /c "npx.cmd --yes vercel deploy --prod --yes --logs < NUL"
     ```
   - Kiểm tra HTTP 200 trực tiếp trên `https://han-tu-goc.vercel.app` (`/`, `/version.json`, các JSON vừa cập nhật).
4. **Cập nhật bộ nhớ phiên & phát hành:**
   - Cập nhật `.agents/team_memory.md`.
   - Ghi nhận mốc hoàn thành vào MemPalace (`wing_hoc_tieng_trung`, ASCII thuần).

## QA Gate 7 (Điều kiện phát hành Vercel)
- 100% kiểm tra tự động (Python + App typecheck/lint/test/build + `validate-release`) PASS không có ngoại lệ hoặc skip.
- 0 lỗi học thuật nghiêm trọng (`Fatal Academic Bug`) và 0 lỗi chức năng trên 4 trụ cột (Lịch sử & Nghĩa, Ghép chữ, Phát âm, Tập viết).
- Giao diện khớp hệ thiết kế Stitch (`DESIGN.md`) và cấu hình `vercel.json` hợp lệ sẵn sàng deploy Preview/Production.
