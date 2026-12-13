# Rule 02 — Chuẩn Học Thuật Từ Nguyên & Tiến Hóa Tự Hình

## Mục tiêu
Giúp người học hiểu **bản chất thật** của chữ Hán thông qua tiến hóa tự hình 5 thời kỳ, tuyệt đối không sa vào "từ nguyên dân gian bịa đặt" (folk etymology) đội lốt lịch sử.

## 1. Dòng thời gian 5 giai đoạn bắt buộc
Mọi chữ có lịch sử rõ ràng cần theo dõi xuyên suốt chuỗi:
1. `giap_cot` — **Giáp cốt văn (甲骨文 · nhà Thương)**: Hình khắc trên mai rùa, xương thú (gần hình vẽ gốc nhất).
2. `kim_van` — **Kim văn (金文 · nhà Chu)**: Hình đúc trên đồ đồng thanh đồng (đường nét tròn, dày hơn).
3. `tieu_trien` — **Tiểu triện (小篆 · nhà Tần)**: Chữ thống nhất thời Tần Thủy Hoàng, đối xứng, là nền tảng của *Thuyết văn giải tự*.
4. `le_thu` — **Lệ thư (隸書 · nhà Hán)**: Bước ngoặt "Lệ biến" (隸變) làm phẳng nét cong thành nét thẳng — giải thích vì sao chữ hiện đại khác xa hình vẽ cổ.
5. `khai_thu` — **Khải thư (楷書 · hiện đại)**: Chữ chuẩn ngày nay (ghi rõ cả Giản thể và Phồn thể nếu khác nhau, giải thích ngắn lý do giản hóa).

> Lưu ý: Nếu một chữ xuất hiện muộn (chưa có ở Giáp cốt văn hoặc Kim văn), PHẢI đánh dấu `"available": false` cho giai đoạn đó thay vì chế tạo hoặc gán nhầm chữ khác.

## 2. Phân tầng uy tín & Quy tắc kiểm chứng chéo `hanziyuan.net`
- **Tầng 1 (Thẩm quyền học thuật — Nguồn chốt chân lý):**
  - **Tiểu Học Đường (小學堂)** — Viện Nghiên cứu Trung ương Đài Loan (`xiaoxue.iis.sinica.edu.tw`)
  - **Hán Ngữ Đa Công Năng Tự Khố (漢語多功能字庫)** — Đại học Trung Văn Hồng Kông (`humanum.arts.cuhk.edu.hk`)
- **Tầng 2 (Tổng hợp & Tra cứu bổ trợ):**
  - **Hanzi Etymology Dict** (tổng hợp 16 nguồn), **Zi.tools (字統網)**, **Zdic (汉典)** (nguyên văn Thuyết văn + Khang Hy).
- **Tầng 3 (Trực quan hóa cần kiểm chứng chéo):**
  - **Chinese Etymology (`hanziyuan.net` · Richard Sears):** Rất tốt để xem nhanh hình ảnh chữ cổ, NHƯNG một số giải thích dựa trên giả thuyết cũ.
  - **BẤT BIẾN:** Bất kỳ bản ghi nào tham chiếu `hanziyuan.net` BẮT BUỘC phải đối chiếu thêm với **Tiểu Học Đường** hoặc **CUHK Đa Công Năng Tự Khố** (hoặc đánh dấu `verification_status: "needs_review"`). Cấm gắn `verification_status: "verified"` nếu nguồn duy nhất là `hanziyuan.net`.

## 3. Tách biệt rạch ròi "Từ nguyên thật" và "Mẹo nhớ"
- `original_meaning_vi`, `meaning_evolution_vi` & `story_vi`: CHỈ chứa giải thích có căn cứ từ nguyên học / cổ văn tự học.
- `mnemonic_vi` (tùy chọn): Mẹo liên tưởng trực quan hỗ trợ trí nhớ khi hình chữ đã biến dạng qua Lệ biến hoặc Giản thể hóa (ví dụ giải thích hình dạng giản thể `爱` mất `心` so với phồn thể `愛` có `心`).
- Giao diện PHẢI hiển thị biểu tượng/nhãn phân biệt rõ đâu là **"Lịch sử thật"** và đâu là **"Mẹo nhớ nhanh"**.
