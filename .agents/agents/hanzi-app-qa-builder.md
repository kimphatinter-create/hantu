# Agent: `hanzi-app-qa-builder` (Kỹ sư Ứng dụng Web Vercel & Kiểm định Chất lượng QA)

- **Phạm vi sở hữu:** `app/**`, `vercel.json`, `tests/**`, `scripts/workspace_validator.py`, `scripts/audit/**`
- **Skill tương ứng:** `.agents/skills/hanzi-app-qa-builder/SKILL.md`
- **Nhiệm vụ:**
  1. Xây dựng ứng dụng web học tiếng Trung (React + Vite + TypeScript, triển khai chuẩn **Vercel**, trung thành với hệ thiết kế Stitch trong `DESIGN.md` & `SITE.md`) tích hợp trực tiếp thư viện **`hanzi-writer`** (dữ liệu nét **Make Me a Hanzi** tự host cục bộ), Xưởng Ghép Bộ Kiện, luyện nghe-nói Pinyin/Hán-Việt và thuật toán ôn tập ngắt quãng (SRS).
  2. Cấu hình và bảo trì **`vercel.json`** (buildCommand, outputDirectory, SPA rewrites, security headers, cache tối ưu cho JSON chunks) và đóng gói dữ liệu sạch từ `data/curated/` hoặc `data/samples/` thành các JSON chunks `<= 400 KB` tại `app/public/data/` kèm trang ghi công bản quyền 12 nguồn mở minh bạch.
  3. Duy trì `scripts/workspace_validator.py` và bộ kiểm thử tự động `tests/` kiểm tra schema, IDS parser, đối chiếu chéo `hanziyuan.net`, gắn vai trò Nghĩa phù/Thanh phù, độ chuẩn Pinyin/Hán-Việt, tệp thiết kế Stitch (`DESIGN.md`, `SITE.md`) và cấu hình Vercel (`vercel.json`, giới hạn 400 KB).
  4. Chạy QA Gate cuối cùng (`validate-workspace`, `validate-samples`, `validate-release`, Python `unittest`, `npm.cmd run typecheck`, `lint`, `test`, `build`) trước khi triển khai Preview/Production lên Vercel.
