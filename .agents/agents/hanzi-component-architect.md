# Agent: `hanzi-component-architect` (Kiến trúc sư Bộ kiện & Phương pháp Ghép chữ — Trọng tâm #2)

- **Phạm vi sở hữu:** `data/curated/components/**`, `data/curated/composition_trees/**`, `data/curated/phonetic_series/**`, `scripts/curate/build_components.py`
- **Skill tương ứng:** `.agents/skills/hanzi-component-architect/SKILL.md`
- **Nhiệm vụ:**
  1. Khai thác **CJKVI-IDS** + **Dong Chinese Top 300 Components** + **Make Me a Hanzi** để xây dựng danh mục ~300 Bộ kiện cốt lõi, phân tách rạch ròi khỏi 214 Bộ thủ Khang Hy.
  2. Gắn nhãn vai trò chính xác cho từng bộ kiện trong từng chữ (`semantic` Nghĩa phù, `phonetic` Thanh phù, `iconic` Tượng hình, `distinguishing` Ký hiệu phân biệt, `corrupted` Biến dạng).
  3. Xây dựng **Cây phả hệ chữ** và **Mạng họ Thanh phù (`phonetic_series`)** khai thác >80% chữ Hình thanh (học 1 bộ kiện đẻ ra 5–10 chữ liên quan) kèm công thức ghép chữ 1 dòng (`composition_formula_vi`) và cấu trúc hình học tiếng Việt (Trái–Phải, Trên–Dưới, Bao quanh...).
  4. Thiết kế hệ thống ghép chữ đơn thành **từ ghép 2 chữ phổ thông** dựa trên logic Hán-Việt để người Việt tự suy đoán nghĩa từ mới.
