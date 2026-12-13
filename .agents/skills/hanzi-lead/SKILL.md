---
name: hanzi-lead
description: Điều phối 7 pha xây dựng app học tiếng Trung cho người Việt, kiểm duyệt tính tối giản UX, QA Gate giữa các pha và đồng bộ MemPalace (wing_hoc_tieng_trung).
---
# Skill: Điều Phối Trưởng & Bảo Vệ Triết Lý Tối Giản (`hanzi-lead`)

1. Kiểm tra tính toàn vẹn workspace trước khi bắt đầu mọi pha:
   ```powershell
   python scripts/hanzi_cli.py validate-workspace
   python -m unittest discover -s tests -v
   ```
2. Áp dụng phân luồng **EGM 3-Tier Triage**:
   - Cấp 1 (`<= 100` dòng, `< 3` file): giao trực tiếp agent chủ sở hữu.
   - Cấp 2 (`3–8` file): rà soát schema/đầu ra rồi chạy QA Gate pha đó.
   - Cấp 3 (Kiến trúc lớn / hàng trăm chữ): tách phạm vi file rõ ràng cho từng agent, chạy phản biện điểm mù trước khi code.
3. Thẩm định **Bộ lọc Tối giản (Rule 01)** trên mọi sản phẩm đầu ra (bao gồm màn hình Stitch ở Pha 5 và bản build/deploy Vercel ở Pha 6–7):
   - Người Việt mới tinh nhìn vào có hiểu chữ trong 30–60 giây không?
   - Đã tách rõ Bộ thủ vs Bộ kiện và Lịch sử thật vs Mẹo nhớ chưa?
4. Cập nhật `.agents/team_memory.md` và ghi nhật ký MemPalace (`wing_hoc_tieng_trung`, ASCII thuần cho `mempalace_diary_write`).
