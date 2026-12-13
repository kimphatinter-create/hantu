---
name: hanzi-fact-verifier
description: Kiểm toán độc lập, tìm lỗ hổng dữ liệu/UX/học thuật và xác minh thật trên toàn bộ kho 2.500 chữ Hán, chữ cổ chuẩn (chống vẽ SVG mô phỏng), chữ đa âm, mạng họ chữ thanh phù và lộ trình /boost.
---
# Skill: Tìm Lỗi & Xác Minh Học Thuật Thật (`hanzi-fact-verifier`)

## Nguyên tắc cốt lõi (Zero-Trust Verification)
1. **Đo thật từ tệp dữ liệu và mã nguồn — không ước lượng, không tin nhãn tự gắn.**
2. **Cấm tuyệt đối chữ cổ tự sinh / vẽ SVG mô phỏng:** Mọi chữ Giáp cốt, Kim văn, Tiểu triện, Lệ thư phải dùng tư liệu khảo cổ / phông chữ cổ chuẩn có giấy phép và `glyph_ref` truy xuất được; nếu chưa có tư liệu đối chiếu, phải hiển thị trạng thái trung thực *"Chưa có tư liệu khảo cổ"* kèm liên kết tra cứu Tiểu Học Đường / CUHK, KHÔNG fallback về font Khải thư hiện đại hay vẽ hình minh họa giả.
3. **Phân cấp lỗi rõ ràng:**
   - `CRITICAL`: Sai sự thật học thuật, chữ cổ vẽ mô phỏng/giả lập gắn mác thật, `verified` không có provenance/glyph_ref, lỗi dịch máy làm hiểu sai nghĩa, chữ đa âm cốt lõi thiếu `readings[]` hoặc mâu thuẫn Pinyin với từ ghép.
   - `HIGH`: Thiếu từ nguyên cho Chặng 2–4, thiếu mạng họ chữ (`phonetic_series`) trên các họ thanh phù phổ biến, thiếu `semantic_part`/`phonetic_part`, SM-2 SRS chỉ chạy cho 200/2.500 chữ, thiếu MP3 diện rộng.
   - `MEDIUM`: Thiếu `stroke_indices` cho Chặng 2–4, lệch thứ tự HSK giữa các chặng, thiếu câu ví dụ Chặng 3–4, bộ kiện < 250.
   - `INFO`: Chỉ số theo dõi độ phủ tổng thể.

## Quy trình chạy kiểm toán thực tế (Windows PowerShell 5.1)
```powershell
# 1. Chạy bộ kiểm toán độc lập và xuất báo cáo JSON + Markdown
python scripts/verify/run_fact_verification.py --write-report; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# 2. Chế độ nghiêm ngặt (chặn QA Gate nếu còn bất kỳ lỗi CRITICAL nào)
python scripts/verify/run_fact_verification.py --strict
```

## 9 Hạng Mục Kiểm Toán Bắt Buộc
1. **Ancient Glyph Authenticity:** Quét `app/src/components/HistoricalGlyphSvg.tsx` và `EtymologyTimeline.tsx` để phát hiện đường SVG vẽ tay mô phỏng, font Khải thư fallback cho chữ cổ, và nhãn UI tuyên bố quá mức (`"Lịch sử thật · Đối chiếu học thuật"`).
2. **Verification Honesty (Rule 02):** Kiểm tra tỷ lệ `verification_status == "verified"` thiếu `glyph_ref` hoặc thiếu tệp provenance đối chiếu Tiểu Học Đường / CUHK trong `sources/provenance/`.
3. **Etymology Coverage (Waves 1–4):** Đo chính xác số chữ có `etymology` trên cả 4 chặng (200 + 400 + 600 + 1.300).
4. **Machine-Translation & Polyphone (`多音字`) Audit:** Quét các gloss dịch máy lỗi và kiểm tra 30+ chữ đa âm phổ biến (`得`, `划`, `了`, `着`, `地`, `行`, `长`, `还`, `都`, `觉`...) xem đã có `readings[]` và khớp Pinyin với từ ghép đi kèm hay chưa.
5. **Phonetic Series Network & Component Coverage:** Đo độ phủ `components_core.json` (mục tiêu `>= 250`), độ phủ `semantic_part`/`phonetic_part`, và phát hiện các họ thanh phù năng suất cao đang thiếu trong mạng họ chữ (`方`, `交`, `工`, `主`, `肖`, `寺`, `分`, `古`, `可`, `皮`, `令`, `羊`, `艮`, `莫`...).
6. **Audio MP3 & Example Sentences:** Kiểm tra `audio_manifest.json` và câu ví dụ trên toàn bộ 2.500 chữ.
7. **SRS & Curriculum Alignment:** Kiểm tra phạm vi `useSrsProgress.ts` / `App.tsx` (200 vs 2.500 chữ) và kiểm tra các chữ HSK 1–2 bị đẩy xuống Chặng 2–4.
8. **Stroke JSON & Component `stroke_indices`:** Xác minh 100% file `app/public/data/strokes/<char>.json` tồn tại và đo độ phủ `stroke_indices`.
9. **Bundle Integrity:** Xác minh 0 chữ trùng lặp giữa 4 chặng, mọi JSON công khai `<= 400 KB` và chuẩn UTF-8 NFC không BOM.

## Quy tắc phối hợp
- Không sửa trực tiếp mã nguồn thuộc sở hữu của agent khác (`app/**`, `data/samples/**`, `scripts/curate/**`). Thay vào đó, ghi rõ danh sách lỗi kèm đường dẫn tệp, mã chữ lỗi và tiêu chí nghiệm thu vào `reports/audit/latest_verification_report.md` và `docs/BOOST_REMEDIATION_PLAN.md`, sau đó chạy lại `run_fact_verification.py` để xác nhận lỗi thực sự đã biến mất sau khi agent chủ sở hữu sửa xong.
