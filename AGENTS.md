# Workspace: Học Tiếng Trung Quốc Cho Người Việt (Hanzi Etymology & Composition App)

Workspace này dùng để thu thập dữ liệu chữ Hán nguồn mở, biên soạn tri thức từ nguyên — cấu tạo bộ kiện — cầu nối Hán-Việt, thiết kế giao diện tối giản bằng **Google Stitch**, và xây dựng triển khai **ứng dụng học tiếng Trung đơn giản, dễ hiểu nhất có thể cho người Việt** trên **Vercel**.

## Điều hướng nhanh

- **Hiến pháp & Quy tắc tổng:** [.agents/AGENTS.md](file:///d:/hoc%20antigravity/h%E1%BB%8Dc%20ti%E1%BA%BFng%20Trung%20Qu%E1%BB%91c/.agents/AGENTS.md)
- **Bộ Quy tắc chi tiết (5 rules):** `.agents/rules/`
  - `01-simplicity-vietnamese-ux.md` — Triết lý tối giản, Stitch Design-First & dễ hiểu cho người Việt
  - `02-etymology-academic-integrity.md` — Chuẩn học thuật từ nguyên 5 thời kỳ & kiểm chứng chéo
  - `03-component-composition-pedagogy.md` — Phân biệt Bộ thủ vs Bộ kiện & phương pháp ghép chữ Hình thanh
  - `04-crawling-licensing-provenance.md` — Crawl lịch sự, bản quyền & truy xuất nguồn SHA-256
  - `05-engineering-windows-qa.md` — Chuẩn kỹ thuật, Windows PowerShell 5.1, Vercel & QA Gate
- **8 Agents chuyên trách:** `.agents/agents/` (kèm skill tương ứng tại `.agents/skills/<agent-id>/SKILL.md`), bao gồm agent kiểm toán độc lập `hanzi-fact-verifier`
- **7 Workflows triển khai:** `.agents/workflows/` (`01` → `07`)
- **Thiết kế Stitch:** [DESIGN.md](file:///d:/hoc%20antigravity/h%E1%BB%8Dc%20ti%E1%BA%BFng%20Trung%20Qu%E1%BB%91c/DESIGN.md) · [SITE.md](file:///d:/hoc%20antigravity/h%E1%BB%8Dc%20ti%E1%BA%BFng%20Trung%20Qu%E1%BB%91c/SITE.md) · [docs/UX_PEDAGOGY.md](file:///d:/hoc%20antigravity/h%E1%BB%8Dc%20ti%E1%BA%BFng%20Trung%20Qu%E1%BB%91c/docs/UX_PEDAGOGY.md) · `design/stitch/`
- **Ứng dụng Web & Triển khai Vercel:** [vercel.json](file:///d:/hoc%20antigravity/h%E1%BB%8Dc%20ti%E1%BA%BFng%20Trung%20Qu%E1%BB%91c/vercel.json) · `app/` (`app/public/data/` `<= 400 KB`)
- **Danh mục 12 nguồn mở:** [sources/sources_registry.json](file:///d:/hoc%20antigravity/h%E1%BB%8Dc%20ti%E1%BA%BFng%20Trung%20Qu%E1%BB%91c/sources/sources_registry.json)
- **Lộ trình, Kiến trúc & Kế hoạch Nâng cấp `/boost`:** [docs/ROADMAP.md](file:///d:/hoc%20antigravity/h%E1%BB%8Dc%20ti%E1%BA%BFng%20Trung%20Qu%E1%BB%91c/docs/ROADMAP.md) · [docs/DATA_PIPELINE_AND_PEDAGOGY.md](file:///d:/hoc%20antigravity/h%E1%BB%8Dc%20ti%E1%BA%BFng%20Trung%20Qu%E1%BB%91c/docs/DATA_PIPELINE_AND_PEDAGOGY.md) · [docs/BOOST_REMEDIATION_PLAN.md](file:///d:/hoc%20antigravity/h%E1%BB%8Dc%20ti%E1%BA%BFng%20Trung%20Qu%E1%BB%91c/docs/BOOST_REMEDIATION_PLAN.md)

## Lệnh kiểm tra nhanh (Windows PowerShell 5.1)

```powershell
python scripts/hanzi_cli.py validate-workspace
python scripts/hanzi_cli.py list-sources
python scripts/hanzi_cli.py validate-samples
python scripts/hanzi_cli.py validate-release
python scripts/verify/run_fact_verification.py --write-report
python -m unittest discover -s tests -v
Set-Location app; npm.cmd run typecheck; npm.cmd run lint; npm.cmd run test; npm.cmd run build
```
