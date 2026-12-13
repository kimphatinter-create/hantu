#!/usr/bin/env python3
"""Assemble, strictly validate, and chunk the 30-Day (200 Hanzi) curriculum.

Outputs into data/curated/characters/:
  - hanzi_chunk_01.json .. hanzi_chunk_08.json (25 entries each, all <= 400 KB, UTF-8 NFC)
  - hanzi_manifest.json (chunk list, 4 weeks, 30 days with themes, goals, method guides, and daily dialogues)
"""

from __future__ import annotations

import copy
import json
import sys
import unicodedata
from pathlib import Path
from typing import Any, Dict, List

CURATE_DIR = Path(__file__).resolve().parent
WORKSPACE_ROOT = CURATE_DIR.parent.parent
SCRIPTS_DIR = WORKSPACE_ROOT / "scripts"
for p in (str(CURATE_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from common import get_polyphone_readings  # noqa: E402
from week1_days_01_07 import build_week1_entries  # noqa: E402
from week2a_days_08_10 import build_week2a_entries  # noqa: E402
from week2b_days_11_14 import build_week2b_entries  # noqa: E402
from week3a_days_15_18 import build_week3a_entries  # noqa: E402
from week3b_days_19_22 import build_week3b_entries  # noqa: E402
from week4a_days_23_26 import build_week4a_entries  # noqa: E402
from week4b_days_27_30 import build_week4b_entries  # noqa: E402
from workspace_validator import (  # noqa: E402
    EXPECTED_SOURCE_IDS,
    MAX_PUBLIC_JSON_BYTES,
    ValidationReport,
    _validate_dag_prerequisites,
    validate_hanzi_entry,
)

# Map each of the 23 preserved gold characters to its exact Day & stage_id in the 30-day plan
GOLD_DAY_ASSIGNMENT: Dict[str, tuple[int, str, List[str]]] = {
    "日": (1, "stage_1", []),
    "月": (1, "stage_1", []),
    "水": (1, "stage_1", []),
    "木": (1, "stage_1", []),
    "人": (4, "stage_1", []),
    "女": (4, "stage_1", []),
    "子": (4, "stage_1", []),
    "生": (5, "stage_1", []),
    "明": (6, "stage_1", ["日", "月"]),
    "林": (6, "stage_1", ["木"]),
    "休": (6, "stage_1", ["人", "木"]),
    "好": (6, "stage_1", ["女", "子"]),
    "包": (17, "stage_3", []),
    "饱": (17, "stage_3", ["包"]),
    "泡": (17, "stage_3", ["水", "包"]),
    "抱": (17, "stage_3", ["手", "包"]),
    "跑": (17, "stage_3", ["包"]),
    "青": (25, "stage_4", ["生"]),
    "清": (25, "stage_4", ["水", "青"]),
    "晴": (25, "stage_4", ["日", "青"]),
    "请": (25, "stage_4", ["青"]),
    "情": (25, "stage_4", ["青"]),
    "精": (25, "stage_4", ["米", "青"]),
}

CURRICULUM_WEEKS: List[Dict[str, Any]] = [
    {
        "week": 1,
        "stage_id": "stage_1",
        "day_range": [1, 7],
        "badge_vi": "Tuần 1 · Ngày 1–7",
        "title_vi": "Xây Móng Chữ Gốc, Số Đếm & Xưng Hô",
        "goal_vi": "Nắm 42 chữ Tượng hình, Chỉ sự, Hội ý ít nét và bộ đại từ xưng hô cốt lõi để tự đọc cấu tạo chữ phức tạp.",
    },
    {
        "week": 2,
        "stage_id": "stage_2",
        "day_range": [8, 14],
        "badge_vi": "Tuần 2 · Ngày 8–14",
        "title_vi": "Giao Tiếp Cơ Bản, Gia Đình & Thời Gian",
        "goal_vi": "Làm chủ câu khẳng định/phủ định, 5W1H, hai họ Thanh phù siêu tốc 马/巴, giới thiệu gia đình và nói ngày giờ.",
    },
    {
        "week": 3,
        "stage_id": "stage_3",
        "day_range": [15, 22],
        "badge_vi": "Tuần 3 · Ngày 15–22",
        "title_vi": "Ăn Uống, Mua Sắm, Đi Lại & Nhà Cửa",
        "goal_vi": "Tự tin gọi món, mặc cả giá tiền, hỏi đường 4 phương 8 hướng, đi xe và giao tiếp sinh hoạt hằng ngày.",
    },
    {
        "week": 4,
        "stage_id": "stage_4",
        "day_range": [23, 30],
        "badge_vi": "Tuần 4 · Ngày 23–30",
        "title_vi": "Học Tập, Công Việc, Họ 青 & Hội Thoại Trọn Vẹn",
        "goal_vi": "Bùng nổ họ Thanh phù 青, làm chủ động từ năng nguyện, cảm xúc, thời tiết và liên từ ghép câu dài tự nhiên.",
    },
]

CURRICULUM_DAYS: List[Dict[str, Any]] = [
    {
        "day": 1, "week": 1, "stage_id": "stage_1",
        "title_vi": "Thiên nhiên cốt lõi (Tượng hình 3–4 nét)",
        "theme_vi": "Mặt trời, trăng, nước, lửa, cây, núi",
        "goal_vi": "Nhìn hình cổ nhận ngay 6 nguyên tố tự nhiên — nền tảng Nghĩa phù của hơn 40% chữ Hán đời sống.",
        "method_guide_vi": "Mỗi chữ vẽ thẳng một sự vật tự nhiên. Nhớ 2 biến thể ghép chữ quan trọng nhất: 水 → 氵 (3 chấm nước) và 火 → 灬 (4 chấm lửa).",
        "chars": ["日", "月", "水", "火", "木", "山"],
        "dialogues": [
            {"zh": "山水", "pinyin": "shānshuǐ", "meaning_vi": "Núi sông, phong cảnh sơn thủy", "note_vi": "Ghép trực tiếp 山 (núi) + 水 (nước)."},
            {"zh": "日月", "pinyin": "rìyuè", "meaning_vi": "Mặt trời và mặt trăng, năm tháng", "note_vi": "Ghép 日 + 月 (Ngày 6 sẽ ghép thành 明 sáng!)."},
        ],
    },
    {
        "day": 2, "week": 1, "stage_id": "stage_1",
        "title_vi": "Số đếm 1–5 & Mặt đất (Chỉ sự)",
        "theme_vi": "Đếm 1 đến 5 và bộ Thổ",
        "goal_vi": "Đếm số 1–5, nói tháng 1 đến tháng 5 và hiểu phép Chỉ sự (dùng nét vạch để ghi khái niệm).",
        "method_guide_vi": "一, 二, 三 dùng trực tiếp số vạch ngang; 四, 五 đổi ký hiệu gọn để tránh vẽ nhiều vạch; 土 vẽ mô đất trên đường chân trời.",
        "chars": ["一", "二", "三", "四", "五", "土"],
        "dialogues": [
            {"zh": "五月一日", "pinyin": "wǔyuè yīrì", "meaning_vi": "Ngày 1 tháng 5", "note_vi": "Tiếng Trung luôn nói THÁNG trước, NGÀY sau!"},
            {"zh": "三月四日", "pinyin": "sānyuè sìrì", "meaning_vi": "Ngày 4 tháng 3", "note_vi": "Ghép số đếm + 月/日 đọc ngay lịch ngày tháng."},
        ],
    },
    {
        "day": 3, "week": 1, "stage_id": "stage_1",
        "title_vi": "Số đếm 6–10 & Hàng trăm (1–999)",
        "theme_vi": "Làm chủ toàn bộ số đếm hàng chục & trăm",
        "goal_vi": "Đọc và đếm trôi chảy mọi con số từ 1 đến 999 chỉ với 11 chữ số cốt lõi.",
        "method_guide_vi": "Hệ đếm tiếng Trung cực logic: 15 = 十五 (10+5), 30 = 三十 (3×10), 250 = 二百五十. Lưu ý phân biệt 四 (sì) và 十 (shí)!",
        "chars": ["六", "七", "八", "九", "十", "百"],
        "dialogues": [
            {"zh": "十月一日", "pinyin": "shíyuè yīrì", "meaning_vi": "Ngày 1 tháng 10", "note_vi": "Mở rộng đọc trọn 12 tháng (一月 → 十二月)."},
            {"zh": "三百六十五日", "pinyin": "sānbǎi liùshíwǔ rì", "meaning_vi": "365 ngày", "note_vi": "Ghép hàng trăm 百 + hàng chục 十 + đơn vị."},
        ],
    },
    {
        "day": 4, "week": 1, "stage_id": "stage_1",
        "title_vi": "Con người & Giác quan gốc",
        "theme_vi": "Người, phụ nữ, con cái, miệng, mắt, tay",
        "goal_vi": "Nắm 6 chữ chỉ cơ thể & con người — các mảnh ghép sinh ra hàng trăm động từ giao tiếp.",
        "method_guide_vi": "Nhớ 2 dạng thu gọn khi đứng bên trái chữ ghép: 人 → 亻 (nhân đứng) và 手 → 扌 (tay gẩy). Phân biệt 目 (mắt: 2 gạch giữa) với 日 (1 gạch).",
        "chars": ["人", "女", "子", "口", "目", "手"],
        "dialogues": [
            {"zh": "三口人", "pinyin": "sānkǒu rén", "meaning_vi": "Gia đình 3 người (3 nhân khẩu)", "note_vi": "口 dùng làm lượng từ đếm số người trong gia đình."},
            {"zh": "一双手", "pinyin": "yìshuāng shǒu", "meaning_vi": "Một đôi bàn tay", "note_vi": "手 biến thành 扌 ở hàng loạt động từ dùng tay."},
        ],
    },
    {
        "day": 5, "week": 1, "stage_id": "stage_1",
        "title_vi": "Kích cỡ, Phương vị gốc & Mầm sống",
        "theme_vi": "To–nhỏ, trên–dưới, ở giữa, sinh ra",
        "goal_vi": "Diễn đạt ngay kích thước, vị trí cơ bản và từ 'sinh nhật' (生日).",
        "method_guide_vi": "Học theo cặp đối lập trực quan: 大 ↔ 小, 上 ↔ 下, và trung tâm 中. Chữ 生 (mầm non) mở khóa 生日 và chữ mẹ 青 sau này.",
        "chars": ["大", "小", "上", "下", "中", "生"],
        "dialogues": [
            {"zh": "生日", "pinyin": "shēngrì", "meaning_vi": "Ngày sinh nhật", "note_vi": "生 (sinh ra) + 日 (ngày)."},
            {"zh": "大人和小孩", "pinyin": "dàrén hé xiǎohái", "meaning_vi": "Người lớn và trẻ nhỏ", "note_vi": "Cặp đối lập 大 (lớn) ↔ 小 (nhỏ)."},
        ],
    },
    {
        "day": 6, "week": 1, "stage_id": "stage_1",
        "title_vi": "Ghép hình tạo nghĩa đầu tiên (Hội ý)",
        "theme_vi": "100% ghép từ 30 chữ gốc Ngày 1–5",
        "goal_vi": "Trải nghiệm kỳ diệu của phép Hội ý: hiểu nghĩa 6 chữ mới ngay lập tức mà không cần học vẹt!",
        "method_guide_vi": "日+月=明 (sáng), 木+木=林 (rừng), 亻+木=休 (nghỉ), 女+子=好 (tốt đẹp), 手+目=看 (nhìn), 人+人+土=坐 (ngồi) — cả 2 mảnh đều góp NGHĨA!",
        "chars": ["明", "林", "休", "好", "看", "坐"],
        "dialogues": [
            {"zh": "好看！", "pinyin": "Hǎokàn!", "meaning_vi": "Đẹp quá! / Hay quá!", "note_vi": "好 (tốt) + 看 (nhìn) = đẹp mắt, hấp dẫn."},
            {"zh": "明天休息。", "pinyin": "Míngtiān xiūxi.", "meaning_vi": "Ngày mai nghỉ ngơi.", "note_vi": "Ghép 明 (sáng mai) và 休 (nghỉ ngơi)."},
        ],
    },
    {
        "day": 7, "week": 1, "stage_id": "stage_1",
        "title_vi": "Đại từ nhân xưng & Sở hữu (的)",
        "theme_vi": "Tôi, bạn, anh ấy, cô ấy, số nhiều & 'của'",
        "goal_vi": "Chào hỏi cơ bản và gọi tên tất cả các ngôi xưng hô số ít – số nhiều trong tiếng Trung!",
        "method_guide_vi": "Nhớ quy tắc vàng: gắn 们 sau 我/你/他/她 tạo ngay số nhiều (我们/你们/他们/她们); đặt người sở hữu TRƯỚC 的 (我的 = của tôi).",
        "chars": ["我", "你", "他", "她", "们", "的"],
        "dialogues": [
            {"zh": "你好！", "pinyin": "Nǐ hǎo!", "meaning_vi": "Xin chào!", "note_vi": "Hai thanh 3 đi liền: đọc biến điệu thành ní hǎo!"},
            {"zh": "我们是好人。", "pinyin": "Wǒmen shì hǎorén.", "meaning_vi": "Chúng tôi là người tốt.", "note_vi": "我 + 们 = chúng tôi."},
        ],
    },
    {
        "day": 8, "week": 2, "stage_id": "stage_2",
        "title_vi": "Khẳng định, Phủ định & Hoàn thành (了)",
        "theme_vi": "Là, không, có, không có, này, kia, rồi",
        "goal_vi": "Đặt câu trần thuật, phủ định hiện tại/quá khứ và chỉ đồ vật gần–xa chuẩn ngữ pháp!",
        "method_guide_vi": "Phân biệt 2 từ phủ định: 不 (cho 是, hiện tại, tương lai) vs 没 (cho 有 và quá khứ — nhớ bỏ 了 khi dùng 没!). Biến điệu: 不是 đọc búshì.",
        "chars": ["是", "不", "有", "没", "这", "那", "了"],
        "dialogues": [
            {"zh": "这不是我的。", "pinyin": "Zhè búshì wǒ de.", "meaning_vi": "Cái này không phải của tôi.", "note_vi": "不是 đọc búshì (不 biến thanh 2 trước thanh 4)."},
            {"zh": "好了，我没有了。", "pinyin": "Hǎole, wǒ méiyǒu le.", "meaning_vi": "Xong rồi, tôi không còn nữa.", "note_vi": "没有 = không có; 了 cuối câu chỉ thay đổi trạng thái."},
        ],
    },
    {
        "day": 9, "week": 2, "stage_id": "stage_2",
        "title_vi": "Tự giới thiệu, Tên tuổi & Quốc tịch",
        "theme_vi": "Rất, cũng, đều, gọi tên, đất nước",
        "goal_vi": "Tự giới thiệu tên, quốc tịch và nối câu mượt mà với 很, 也, 都!",
        "method_guide_vi": "Nhớ 2 nguyên tắc: (1) Trước tính từ dùng 很 thay cho 是 (我很好 = Tôi khỏe); (2) 也 và 都 luôn đứng TRƯỚC động từ.",
        "chars": ["很", "也", "都", "叫", "名", "字", "国"],
        "dialogues": [
            {"zh": "我很好，我也很好。", "pinyin": "Wǒ hěn hǎo, wǒ yě hěn hǎo.", "meaning_vi": "Tôi rất khỏe, tôi cũng rất khỏe.", "note_vi": "也 đứng trước 很."},
            {"zh": "他们都是中国人。", "pinyin": "Tāmen dōu shì Zhōngguó rén.", "meaning_vi": "Họ đều là người Trung Quốc.", "note_vi": "中国 = Trung Quốc; 都 = đều."},
        ],
    },
    {
        "day": 10, "week": 2, "stage_id": "stage_2",
        "title_vi": "Câu hỏi 5W1H hàng ngày",
        "theme_vi": "Cái gì, ở đâu, ai, thế nào, bao nhiêu",
        "goal_vi": "Đặt được mọi câu hỏi thông tin cơ bản nhất khi gặp người mới và đi mua sắm.",
        "method_guide_vi": "TRẬT TỰ CÂU HỎI TIẾNG TRUNG: đặt từ hỏi (什么/谁/哪/多少) ĐÚNG VỊ TRÍ của câu trả lời — không đảo lên đầu câu và không thêm 吗!",
        "chars": ["什", "么", "哪", "谁", "怎", "多", "少"],
        "dialogues": [
            {"zh": "你叫什么名字？", "pinyin": "Nǐ jiào shénme míngzi?", "meaning_vi": "Bạn tên là gì?", "note_vi": "Câu hỏi tên chuẩn xác nhất."},
            {"zh": "他是谁？他是哪国人？", "pinyin": "Tā shì shéi? Tā shì nǎguó rén?", "meaning_vi": "Anh ấy là ai? Anh ấy người nước nào?", "note_vi": "谁 = ai; 哪国人 = người nước nào."},
        ],
    },
    {
        "day": 11, "week": 2, "stage_id": "stage_2",
        "title_vi": "Họ Thanh phù 马 · 巴 & Gia đình",
        "theme_vi": "Học 2 chữ mẹ → mở khóa mẹ, bố, câu hỏi & lời rủ",
        "goal_vi": "Làm chủ phép Hình thanh qua 2 họ chữ dễ nhất tiếng Trung (马 → 妈/吗; 巴 → 爸/吧).",
        "method_guide_vi": "Đổi Nghĩa phù bên trái để đổi nghĩa, giữ Thanh phù bên phải để đoán âm: 女+马=妈 (mẹ), 口+马=吗 (không?); 父+巴=爸 (bố), 口+巴=吧 (nhé!).",
        "chars": ["马", "妈", "吗", "巴", "爸", "吧"],
        "dialogues": [
            {"zh": "你好吗？— 我很好！", "pinyin": "Nǐ hǎo ma? — Wǒ hěn hǎo!", "meaning_vi": "Bạn khỏe không? — Tôi rất khỏe!", "note_vi": "Gắn 吗 cuối câu tạo câu hỏi Có/Không."},
            {"zh": "爸爸妈妈都很好吧？", "pinyin": "Bàba māma dōu hěn hǎo ba?", "meaning_vi": "Bố mẹ đều khỏe cả chứ?", "note_vi": "吧 cuối câu tạo sắc thái phỏng đoán/nhẹ nhàng."},
        ],
    },
    {
        "day": 12, "week": 2, "stage_id": "stage_2",
        "title_vi": "Nhà cửa, Tình cảm & Thầy cô bạn bè",
        "theme_vi": "Nhà, yêu, bạn bè, thầy cô, bạn học",
        "goal_vi": "Nói về gia đình, bạn bè, thầy cô và xưng hô lịch sự trong trường học/công sở.",
        "method_guide_vi": "Liên kết hình ảnh cực sâu: 家 (mái nhà + con lợn an cư), 友 (2 bàn tay nắm nhau — trái với 有 tay cầm thịt!), 爱 (che chở bạn 友).",
        "chars": ["家", "爱", "朋", "友", "老", "师", "同"],
        "dialogues": [
            {"zh": "老师好！同学们好！", "pinyin": "Lǎoshī hǎo! Tóngxuémen hǎo!", "meaning_vi": "Em chào thầy/cô! Chào các bạn học!", "note_vi": "老师 = thầy/cô giáo; 同学 = bạn học."},
            {"zh": "我爱我的家人和好朋友。", "pinyin": "Wǒ ài wǒ de jiārén hé hǎo péngyou.", "meaning_vi": "Tôi yêu gia đình và những người bạn tốt của tôi.", "note_vi": "家人 = người nhà; 朋友 = bạn bè."},
        ],
    },
    {
        "day": 13, "week": 2, "stage_id": "stage_2",
        "title_vi": "Lịch ngày, Năm, Tuổi tác & Lượng từ 个",
        "theme_vi": "Hôm nay, hôm qua, năm nay, mấy tuổi, lượng từ",
        "goal_vi": "Hỏi và trả lời ngày tháng, năm, tuổi tác và dùng lượng từ vạn năng 个 đúng cách.",
        "method_guide_vi": "Nhớ bộ 3 ngày: 昨天 (hôm qua) – 今天 (hôm nay) – 明天 (ngày mai). Không dùng 个 với 天 và 年 (三天, 一年), nhưng CÓ 个 với 月 (三个月 = 3 tháng)!",
        "chars": ["天", "年", "今", "昨", "几", "岁", "个"],
        "dialogues": [
            {"zh": "今天几月几日？", "pinyin": "Jīntiān jǐyuè jǐrì?", "meaning_vi": "Hôm nay ngày mấy tháng mấy?", "note_vi": "几 hỏi số nhỏ (< 10)."},
            {"zh": "你今年多大？— 我二十五岁。", "pinyin": "Nǐ jīnnián duōdà? — Wǒ èrshíwǔ suì.", "meaning_vi": "Năm nay bạn bao nhiêu tuổi? — Tôi 25 tuổi.", "note_vi": "Nói tuổi trực tiếp không cần 是."},
        ],
    },
    {
        "day": 14, "week": 2, "stage_id": "stage_2",
        "title_vi": "Giờ giấc & Lịch trình trong ngày",
        "theme_vi": "Sáng, tối, thời gian, lúc, bây giờ, ở tại, giờ",
        "goal_vi": "Hỏi và nói giờ giấc, chào buổi sáng/tối và diễn đạt đang ở đâu/làm gì với 在!",
        "method_guide_vi": "Cấu trúc quan trọng: [Chủ ngữ] + 在 + [Nơi chốn] + [Động từ] (我在家看书 = Tôi đọc sách ở nhà — đặt nơi chốn TRƯỚC động từ!).",
        "chars": ["早", "晚", "时", "候", "现", "在", "点"],
        "dialogues": [
            {"zh": "早上好！现在几点了？", "pinyin": "Zǎoshang hǎo! Xiànzài jǐdiǎn le?", "meaning_vi": "Chào buổi sáng! Bây giờ mấy giờ rồi?", "note_vi": "现在几点 = bây giờ mấy giờ."},
            {"zh": "我晚上七点在家。", "pinyin": "Wǒ wǎnshang qīdiǎn zài jiā.", "meaning_vi": "7 giờ tối tôi ở nhà.", "note_vi": "Thời gian đặt trước 在家."},
        ],
    },
    {
        "day": 15, "week": 3, "stage_id": "stage_3",
        "title_vi": "Phút, Tuần lễ & Đếm tiền bạc",
        "theme_vi": "Phút, rưỡi, thứ trong tuần, số hai 两, đồng tiền tệ",
        "goal_vi": "Nói giờ phút chính xác (8:30, 9:15), nói đủ 7 thứ trong tuần và hỏi giá tiền (多少钱)!",
        "method_guide_vi": "Phân biệt 二 vs 两: nói giờ, tiền, lượng từ dùng 两 (两点 2 giờ, 两块钱 2 tệ, 两个 2 cái)! Ghi nhớ thứ: 星期一 = Thứ Hai → 星期天 = Chủ nhật.",
        "chars": ["分", "半", "星", "期", "两", "块", "钱"],
        "dialogues": [
            {"zh": "现在八点半，今天星期几？", "pinyin": "Xiànzài bādiǎn bàn, jīntiān xīngqījǐ?", "meaning_vi": "Bây giờ 8 giờ rưỡi, hôm nay thứ mấy?", "note_vi": "点半 = giờ rưỡi; 星期几 = thứ mấy."},
            {"zh": "这个多少钱？— 两块钱。", "pinyin": "Zhège duōshao qián? — Liǎngkuài qián.", "meaning_vi": "Cái này bao nhiêu tiền? — 2 tệ.", "note_vi": "块 là đơn vị tệ trong văn nói."},
        ],
    },
    {
        "day": 16, "week": 3, "stage_id": "stage_3",
        "title_vi": "Ăn uống cơ bản: Cơm, Trà & Món ăn",
        "theme_vi": "Ăn, uống, cơm, món ăn, trà, gạo, mì",
        "goal_vi": "Gọi cơm, mì, trà, món ăn và khen ngon (好吃 / 好喝) tự nhiên như người bản xứ!",
        "method_guide_vi": "Gặp 口 (miệng) → 吃 (ăn), 喝 (uống); gặp 饣 (đồ ăn) → 饭 (cơm); gặp 艹 (lá cỏ) → 菜 (rau/món ăn), 茶 (trà). Phân biệt 好吃 (đồ ăn) vs 好喝 (đồ uống).",
        "chars": ["吃", "喝", "饭", "菜", "茶", "米", "面"],
        "dialogues": [
            {"zh": "你吃早饭了吗？", "pinyin": "Nǐ chī zǎofàn le ma?", "meaning_vi": "Bạn ăn sáng chưa?", "note_vi": "Câu chào hỏi thân mật cực phổ biến ở Trung Quốc."},
            {"zh": "中国菜真好吃，茶也很好喝！", "pinyin": "Zhōngguócài zhēn hǎochī, chá yě hěn hǎohē!", "meaning_vi": "Món Trung Quốc ngon thật, trà cũng rất ngon!", "note_vi": "好吃 cho thức ăn, 好喝 cho đồ uống."},
        ],
    },
    {
        "day": 17, "week": 3, "stage_id": "stage_3",
        "title_vi": "Trái cây, Thịt & Họ Thanh phù 包 (1 biết 5)",
        "theme_vi": "Quả, thịt và bùng nổ họ Thanh phù 包",
        "goal_vi": "Học 1 chữ mẹ 包 để thuộc luôn 饱 (no), 泡 (pha trà), 抱 (ôm), 跑 (chạy) và gọi món trái cây/thịt!",
        "method_guide_vi": "Họ Bao đối chiếu cặp phụ âm môi b (không bật hơi) ↔ p (bật hơi): 饣+包=饱 (bǎo no), 扌+包=抱 (bào ôm), 氵+包=泡 (pào pha trà), 足+包=跑 (pǎo chạy)!",
        "chars": ["果", "肉", "包", "饱", "泡", "抱", "跑"],
        "dialogues": [
            {"zh": "我吃饱了，我们泡茶喝吧。", "pinyin": "Wǒ chībǎo le, wǒmen pàochá hē ba.", "meaning_vi": "Tôi ăn no rồi, chúng ta pha trà uống nhé.", "note_vi": "吃饱了 = ăn no rồi; 泡茶 = pha trà."},
            {"zh": "我买了水果和面包。", "pinyin": "Wǒ mǎile shuǐguǒ hé miànbāo.", "meaning_vi": "Tôi đã mua trái cây và bánh mì.", "note_vi": "水果 = trái cây; 面包 = bánh mì."},
        ],
    },
    {
        "day": 18, "week": 3, "stage_id": "stage_3",
        "title_vi": "Mua sắm, Giá cả & Mặc cả",
        "theme_vi": "Mua, bán, đắt, rẻ, quá, thật là",
        "goal_vi": "Tự tin đi chợ, siêu thị, hỏi giá, mặc cả và thanh toán hóa đơn bằng tiếng Trung!",
        "method_guide_vi": "Cặp vàng mua bán: 买 (mǎi thanh 3 = mua, không có 十) ↔ 卖 (mài thanh 4 = bán, có 十). Cảnh giác bẫy Hán-Việt: 便宜 (piányi) là RẺ, không phải tiện nghi!",
        "chars": ["买", "卖", "贵", "便", "宜", "太", "真"],
        "dialogues": [
            {"zh": "太贵了！便宜一点儿吧。", "pinyin": "Tài guì le! Piányi yìdiǎnr ba.", "meaning_vi": "Đắt quá rồi! Bớt rẻ chút đi.", "note_vi": "太…了 = quá... rồi; 便宜 = rẻ."},
            {"zh": "这个水果真便宜，我买两个！", "pinyin": "Zhège shuǐguǒ zhēn piányi, wǒ mǎi liǎngge!", "meaning_vi": "Trái cây này rẻ thật, tôi mua hai quả!", "note_vi": "真 + tính từ = ... thật đấy!"},
        ],
    },
    {
        "day": 19, "week": 3, "stage_id": "stage_3",
        "title_vi": "Di chuyển, Đi lại & Tạm biệt",
        "theme_vi": "Đến, đi, quay về, tới nơi, đi bộ, gặp lại",
        "goal_vi": "Diễn đạt mọi hành động di chuyển hằng ngày và chào tạm biệt tự nhiên (再见 / 明天见)!",
        "method_guide_vi": "来 (hướng về mình) ↔ 去 (hướng ra xa mình). Nhớ 走 trong tiếng Trung hiện đại nghĩa là ĐI BỘ (không phải chạy!).",
        "chars": ["来", "去", "回", "到", "走", "再", "见"],
        "dialogues": [
            {"zh": "我到了！你在哪儿？", "pinyin": "Wǒ dào le! Nǐ zài nǎr?", "meaning_vi": "Tôi đến nơi rồi! Bạn ở đâu thế?", "note_vi": "到了 = đã đến đích."},
            {"zh": "时间不早了，我先回家了，再见！", "pinyin": "Shíjiān bù zǎo le, wǒ xiān huíjiā le, zàijiàn!", "meaning_vi": "Muộn rồi, tôi về nhà trước đây, tạm biệt!", "note_vi": "回家 = về nhà; 再见 = tạm biệt."},
        ],
    },
    {
        "day": 20, "week": 3, "stage_id": "stage_3",
        "title_vi": "Phương hướng & Vị trí quanh nhà",
        "theme_vi": "Trái, phải, trước, sau, trong, ngoài, ở giữa",
        "goal_vi": "Chỉ đường rẽ trái/phải, mô tả vị trí đồ vật và dùng 以前/以后 nói mốc thời gian!",
        "method_guide_vi": "Mẹo nhớ không bao giờ nhầm: 左 (tay + 工 thước = trái) ↔ 右 (tay + 口 miệng = phải). Trật tự tiếng Trung đặt phương vị SAU danh từ: 家里 (trong nhà), 饭店前面 (trước nhà hàng)!",
        "chars": ["左", "右", "前", "后", "里", "外", "间"],
        "dialogues": [
            {"zh": "请问，洗手间在左边还是右边？", "pinyin": "Qǐngwèn, xǐshǒujiān zài zuǒbiān háishi yòubiān?", "meaning_vi": "Xin hỏi, nhà vệ sinh ở bên trái hay bên phải?", "note_vi": "左边 = bên trái; 右边 = bên phải."},
            {"zh": "我住在中间那个房间里。", "pinyin": "Wǒ zhù zài zhōngjiān nàge fángjiān lǐ.", "meaning_vi": "Tôi ở căn phòng chính giữa kia.", "note_vi": "中间 = ở giữa; …里 = ở trong."},
        ],
    },
    {
        "day": 21, "week": 3, "stage_id": "stage_3",
        "title_vi": "Đông Tây Nam Bắc & Giao thông",
        "theme_vi": "Bốn phương, đồ vật (东西), xe cộ, đường xá, nhanh",
        "goal_vi": "Đọc hiểu địa danh (越南, 北京), phương hướng, bắt xe và hỏi đường!",
        "method_guide_vi": "Ghép 东 + 西 = 东西 (đồ vật)! Liên kết họ 夬 (kuài): 土+夬=块 (đồng tệ, Ngày 15) ↔ 忄+夬=快 (nhanh/vui, Ngày 21).",
        "chars": ["东", "西", "南", "北", "车", "路", "快"],
        "dialogues": [
            {"zh": "我是越南人，我想去北京旅游。", "pinyin": "Wǒ shì Yuènán rén, wǒ xiǎng qù Běijīng lǚyóu.", "meaning_vi": "Tôi là người Việt Nam, tôi muốn đi Bắc Kinh du lịch.", "note_vi": "越南 = Việt Nam; 北京 = Bắc Kinh."},
            {"zh": "快点儿，我们要坐车去火车站！", "pinyin": "Kuàidiǎnr, wǒmen yào zuòchē qù huǒchēzhàn!", "meaning_vi": "Nhanh lên nào, chúng ta phải đi xe ra ga tàu hỏa!", "note_vi": "坐车 = đi xe; 火车 = tàu hỏa."},
        ],
    },
    {
        "day": 22, "week": 3, "stage_id": "stage_3",
        "title_vi": "Cửa ngõ, Nhà cửa, Cửa hàng & Bệnh viện",
        "theme_vi": "Cửa, phòng, cửa hàng, sinh sống, mở/đóng, bệnh viện",
        "goal_vi": "Đọc hiểu biển hiệu cửa hàng (书店, 商店, 饭店, 医院), thuê phòng và nói địa chỉ nơi ở!",
        "method_guide_vi": "Họ 占 (点 diǎn → 店 diàn), họ 方 (房 fáng), họ 主 (住 zhù), và cặp đóng–mở 开 ↔ 关 (开门/关门, 开灯/关灯, 没关系)!",
        "chars": ["门", "房", "店", "住", "开", "关", "院"],
        "dialogues": [
            {"zh": "你住在哪儿？— 我住在学校门口前面。", "pinyin": "Nǐ zhù zài nǎr? — Wǒ zhù zài xuéxiào ménkǒu qiánmiàn.", "meaning_vi": "Bạn sống ở đâu? — Tôi sống ngay phía trước cổng trường.", "note_vi": "住在 = sống tại; 门口 = cổng."},
            {"zh": "这家饭店开门了吗？", "pinyin": "Zhèjiā fàndiàn kāimén le ma?", "meaning_vi": "Nhà hàng này đã mở cửa chưa?", "note_vi": "开门 = mở cửa; 关门 = đóng cửa."},
        ],
    },
    {
        "day": 23, "week": 4, "stage_id": "stage_4",
        "title_vi": "Học tập, Đọc viết & Tiếng Hán",
        "theme_vi": "Học, luyện tập, đọc, viết, sách, tiếng Hán",
        "goal_vi": "Nói về việc học tiếng Trung, hỏi cách đọc/viết chữ mới và mua sách!",
        "method_guide_vi": "Bộ 讠 (lời nói) xuất hiện mạnh ở 读 (đọc) và 语 (ngôn ngữ). Nhớ 学 (⺌+冖+子) và 书 (4 nét thảo thư — lượng từ 本).",
        "chars": ["学", "习", "读", "写", "书", "汉", "语"],
        "dialogues": [
            {"zh": "请问，这个汉字怎么读、怎么写？", "pinyin": "Qǐngwèn, zhège Hànzì zěnme dú, zěnme xiě?", "meaning_vi": "Xin hỏi, chữ Hán này đọc thế nào, viết thế nào?", "note_vi": "Câu hỏi vàng cho người tự học!"},
            {"zh": "我每天学习汉语，看中文书。", "pinyin": "Wǒ měitiān xuéxí Hànyǔ, kàn Zhōngwén shū.", "meaning_vi": "Mỗi ngày tôi học tiếng Hán và đọc sách tiếng Trung.", "note_vi": "学习汉语 = học tiếng Hán."},
        ],
    },
    {
        "day": 24, "week": 4, "stage_id": "stage_4",
        "title_vi": "Nói nghe, Hỏi thăm & Liên lạc hiện đại",
        "theme_vi": "Nói, nghe, hỏi, lời nói, văn hóa, điện thoại, máy móc",
        "goal_vi": "Trao đổi số điện thoại, dùng điện thoại/máy tính và giao tiếp lịch sự với 请问!",
        "method_guide_vi": "Cụm từ công nghệ từ 电 & 机: 电话 (điện thoại), 手机 (di động), 电脑 (máy tính), 飞机 (máy bay). Nhớ 问 = 门 (cửa) + 口 (miệng hỏi)!",
        "chars": ["说", "听", "问", "话", "文", "电", "机"],
        "dialogues": [
            {"zh": "请问，你的手机号码是多少？", "pinyin": "Qǐngwèn, nǐ de shǒujī hàomǎ shì duōshao?", "meaning_vi": "Xin hỏi, số di động của bạn là bao nhiêu?", "note_vi": "手机 = điện thoại di động."},
            {"zh": "我听懂了，你说得很好！", "pinyin": "Wǒ tīngdǒng le, nǐ shuō de hěn hǎo!", "meaning_vi": "Tôi nghe hiểu rồi, bạn nói rất tốt!", "note_vi": "听懂 = nghe hiểu."},
        ],
    },
    {
        "day": 25, "week": 4, "stage_id": "stage_4",
        "title_vi": "Họ Thanh phù 青 — Học 1 biết 6 siêu tốc!",
        "theme_vi": "Xanh, trong sạch, nắng, xin mời, tình cảm, tinh túy",
        "goal_vi": "Làm chủ họ Thanh phù nổi tiếng nhất Hán tự để ghi nhớ đồng loạt 6 chữ HSK 1–2 trong 10 phút!",
        "method_guide_vi": "Đổi Nghĩa phù bên trái + giữ nguyên chữ mẹ 青 bên phải gợi vần -ing: 氵+青=清 (trong), 日+青=晴 (nắng), 讠+青=请 (mời), 忄+青=情 (tình), 米+青=精 (tinh túy)!",
        "chars": ["青", "清", "晴", "请", "情", "精"],
        "dialogues": [
            {"zh": "请问，今天是晴天吗？", "pinyin": "Qǐngwèn, jīntiān shì qíngtiān ma?", "meaning_vi": "Xin hỏi, hôm nay trời nắng phải không?", "note_vi": "请问 = xin hỏi; 晴天 = trời nắng đẹp."},
            {"zh": "请坐，请喝茶！今天心情真好。", "pinyin": "Qǐngzuò, qǐng hēchá! Jīntiān xīnqíng zhēn hǎo.", "meaning_vi": "Mời ngồi, mời uống trà! Hôm nay tâm trạng thật tốt.", "note_vi": "心情 = tâm trạng."},
        ],
    },
    {
        "day": 26, "week": 4, "stage_id": "stage_4",
        "title_vi": "Thời tiết & Sức khỏe hàng ngày",
        "theme_vi": "Khí hậu, mưa, gió, lạnh, nóng, ốm, mệt",
        "goal_vi": "Hỏi thăm thời tiết, sức khỏe, báo bị ốm và khuyên người thân nghỉ ngơi!",
        "method_guide_vi": "Gặp 2 chấm băng 冫 → 冷 (lạnh); gặp 4 chấm lửa 灬 → 热 (nóng); gặp mái giường bệnh 疒 → 病 (bệnh). Nhớ câu đáp 不客气 (đừng khách sáo)!",
        "chars": ["气", "雨", "风", "冷", "热", "病", "累"],
        "dialogues": [
            {"zh": "今天天气很冷，还下雨刮风。", "pinyin": "Jīntiān tiānqì hěn lěng, hái xiàyǔ guāfēng.", "meaning_vi": "Hôm nay thời tiết rất lạnh, lại còn mưa gió nữa.", "note_vi": "下雨 = mưa; 刮风 = gió thổi."},
            {"zh": "你生病了吗？累了就多喝热水休息吧。", "pinyin": "Nǐ shēngbìng le ma? Lèile jiù duō hē rèshuǐ xiūxi ba.", "meaning_vi": "Bạn bị ốm à? Mệt rồi thì uống nhiều nước ấm và nghỉ ngơi nhé.", "note_vi": "生病 = bị ốm; 热水 = nước ấm/nóng."},
        ],
    },
    {
        "day": 27, "week": 4, "stage_id": "stage_4",
        "title_vi": "Công việc & Bộ 3 Động từ Năng nguyện",
        "theme_vi": "Công việc, làm, biết (会), có thể (能 / 可以)",
        "goal_vi": "Nói về nghề nghiệp, kỹ năng bản thân và xin phép lịch sự trong công việc & đời sống!",
        "method_guide_vi": "Phân biệt sắc bén 3 từ 'có thể/biết': 会 (biết kỹ năng đã học), 能 (đủ năng lực/điều kiện), 可以 (được phép / lịch sự xin phép).",
        "chars": ["工", "作", "做", "会", "能", "可", "以"],
        "dialogues": [
            {"zh": "请问，我可以坐这里吗？— 当然可以！", "pinyin": "Qǐngwèn, wǒ kěyǐ zuò zhèlǐ ma? — Dāngrán kěyǐ!", "meaning_vi": "Xin hỏi, tôi có thể ngồi đây không? — Đương nhiên được!", "note_vi": "可以 xin phép rất lịch sự."},
            {"zh": "我会做越南菜，也会说汉语。", "pinyin": "Wǒ huì zuò Yuènán cài, yě huì shuō Hànyǔ.", "meaning_vi": "Tôi biết nấu món Việt Nam, cũng biết nói tiếng Hán.", "note_vi": "会 + động từ = biết kỹ năng."},
        ],
    },
    {
        "day": 28, "week": 4, "stage_id": "stage_4",
        "title_vi": "Mong muốn, Giúp đỡ & Phép lịch sự vàng",
        "theme_vi": "Muốn, cần, cho, giúp, cảm ơn, xin lỗi, thức dậy",
        "goal_vi": "Làm chủ toàn bộ bộ câu lịch sự sống còn: 谢谢, 对不起, 没关系, 请帮我一下 và gọi đồ 我要!",
        "method_guide_vi": "Phân biệt 想 (muốn nhẹ nhàng / nhớ nhung) vs 要 (cần / gọi món / phải). Nhớ 给 + người + động từ = làm gì cho ai.",
        "chars": ["想", "要", "给", "帮", "谢", "对", "起"],
        "dialogues": [
            {"zh": "对不起！— 没关系。谢谢你的帮助！— 不客气！", "pinyin": "Duìbuqǐ! — Méiguānxi. Xièxie nǐ de bāngzhù! — Búkèqi!", "meaning_vi": "Xin lỗi! — Không sao đâu. Cảm ơn bạn đã giúp! — Không có gì!", "note_vi": "Bộ tứ câu lịch sự chuẩn mực nhất."},
            {"zh": "请问，你能帮我一下吗？", "pinyin": "Qǐngwèn, nǐ néng bāng wǒ yíxià ma?", "meaning_vi": "Xin hỏi, bạn có thể giúp tôi một chút không?", "note_vi": "能帮我一下吗 = nhờ vả cực khéo."},
        ],
    },
    {
        "day": 29, "week": 4, "stage_id": "stage_4",
        "title_vi": "Cảm xúc, Sở thích & Nghỉ ngơi",
        "theme_vi": "Trái tim, yêu thích, vui vẻ, cao, ngủ, cảm thấy",
        "goal_vi": "Bày tỏ cảm xúc (开心, 高兴), sở thích (喜欢), quan điểm cá nhân (我觉得) và thói quen ngủ nghỉ!",
        "method_guide_vi": "Nhìn cấu trúc 觉 (⺌+冖+见) đối chiếu với 学 (⺌+冖+子)! Nhớ 2 âm đọc của 觉: 觉得 (juéde = cảm thấy) vs 睡觉 (shuìjiào = đi ngủ).",
        "chars": ["心", "喜", "欢", "高", "睡", "觉"],
        "dialogues": [
            {"zh": "我觉得今天非常开心，很高兴认识你！", "pinyin": "Wǒ juéde jīntiān fēicháng kāixīn, hěn gāoxìng rènshi nǐ!", "meaning_vi": "Tôi cảm thấy hôm nay vô cùng vui, rất hân hạnh quen bạn!", "note_vi": "我觉得 = tôi cảm thấy; 开心/高兴 = vui vẻ."},
            {"zh": "我喜欢喝茶，晚上十点睡觉。", "pinyin": "Wǒ xǐhuan hēchá, wǎnshang shídiǎn shuìjiào.", "meaning_vi": "Tôi thích uống trà, 10 giờ tối đi ngủ.", "note_vi": "喜欢 = thích; 睡觉 = đi ngủ."},
        ],
    },
    {
        "day": 30, "week": 4, "stage_id": "stage_4",
        "title_vi": "Ngữ pháp kết nối câu & Tổng kết 1 tháng!",
        "theme_vi": "Biết, đạo lý, chậm rãi, và, nhưng, bởi vì",
        "goal_vi": "Ghép câu phức trôi chảy với 和, 但是, 因为…所以… — hoàn thành cột mốc 200 chữ Hán giao tiếp hằng ngày!",
        "method_guide_vi": "Chúc mừng bạn cán đích Ngày 30! Kết hợp 知道 (biết), 慢慢来 (từ từ), 但是 (nhưng) và 因为…所以… (vì... nên...) là bạn đã tự đọc & giao tiếp sinh hoạt tiếng Trung vững vàng!",
        "chars": ["知", "道", "慢", "和", "但", "因", "为"],
        "dialogues": [
            {"zh": "我知道汉字有点儿难，但是慢慢学就会觉得很有意思！", "pinyin": "Wǒ zhīdao Hànzì yǒudiǎnr nán, dànshì mànman xué jiù huì juéde hěn yǒuyìsi!", "meaning_vi": "Tôi biết chữ Hán hơi khó một chút, nhưng học từ từ sẽ thấy rất thú vị!", "note_vi": "Kết hợp 知道 + 但是 + 慢慢 + 觉得."},
            {"zh": "你为什么学中文？— 因为我想去中国旅游和交朋友！", "pinyin": "Nǐ wèishénme xué Zhōngwén? — Yīnwèi wǒ xiǎng qù Zhōngguó lǚyóu hé jiāo péngyou!", "meaning_vi": "Tại sao bạn học tiếng Trung? — Bởi vì tôi muốn đi Trung Quốc du lịch và kết bạn!", "note_vi": "为什么 ↔ 因为 + 和."},
        ],
    },
]


def main() -> int:
    gold_path = WORKSPACE_ROOT / "data" / "samples" / "gold_hanzi_samples.json"
    gold_entries = json.loads(gold_path.read_text(encoding="utf-8"))["entries"]

    by_char: Dict[str, Dict[str, Any]] = {}

    # 1. Load preserved 23 gold entries and assign their 30-day learning_stage
    for raw_gold in gold_entries:
        ch = raw_gold["char"]
        if ch not in GOLD_DAY_ASSIGNMENT:
            raise KeyError(f"Gold character {ch!r} missing from GOLD_DAY_ASSIGNMENT")
        day_num, stage_id, prereqs = GOLD_DAY_ASSIGNMENT[ch]
        entry = copy.deepcopy(raw_gold)
        entry["learning_stage"] = {
            "stage_id": stage_id,
            "lesson_id": f"day_{day_num:02d}",
            "day": day_num,
            "prerequisites": prereqs,
        }
        by_char[ch] = entry

    # 2. Load 177 newly authored entries across Weeks 1–4
    new_entries = [
        *build_week1_entries(),
        *build_week2a_entries(),
        *build_week2b_entries(),
        *build_week3a_entries(),
        *build_week3b_entries(),
        *build_week4a_entries(),
        *build_week4b_entries(),
    ]
    for entry in new_entries:
        ch = entry["char"]
        if ch in by_char:
            raise ValueError(f"Duplicate character entry detected: {ch!r}")
        by_char[ch] = entry

    # 2b. Enforce Rule 02 verification_status honesty & attach readings[] for polyphones
    for ch, entry in by_char.items():
        if isinstance(entry.get("etymology"), dict) and entry["etymology"].get("verification_status") == "verified":
            entry["etymology"]["verification_status"] = "cross_checked"
        readings = get_polyphone_readings(ch)
        if readings:
            entry["readings"] = readings

    # 3. Order entries strictly by Day 1 -> Day 30
    ordered_entries: List[Dict[str, Any]] = []
    seen_in_days = set()
    for day_meta in CURRICULUM_DAYS:
        day_num = day_meta["day"]
        for ch in day_meta["chars"]:
            if ch not in by_char:
                raise KeyError(f"Day {day_num} references missing character entry: {ch!r}")
            if ch in seen_in_days:
                raise ValueError(f"Duplicate character {ch!r} across CURRICULUM_DAYS")
            seen_in_days.add(ch)
            entry = by_char[ch]
            if entry["learning_stage"]["day"] != day_num:
                raise ValueError(
                    f"Day mismatch for {ch!r}: entry has day {entry['learning_stage']['day']}, "
                    f"CURRICULUM_DAYS has day {day_num}"
                )
            ordered_entries.append(entry)

    if len(ordered_entries) != len(by_char):
        orphans = set(by_char) - seen_in_days
        raise ValueError(f"Entries not assigned to any day: {sorted(orphans)}")

    print(f"Assembled {len(ordered_entries)} curated Hanzi across {len(CURRICULUM_DAYS)} days.")

    # 4. Run full academic + schema + DAG validation
    report = ValidationReport()
    for entry in ordered_entries:
        report.merge(validate_hanzi_entry(entry, EXPECTED_SOURCE_IDS))
    _validate_dag_prerequisites(ordered_entries, report)

    try:
        from jsonschema import Draft202012Validator

        schema_path = WORKSPACE_ROOT / "schemas" / "hanzi_entry.schema.json"
        schema = json.loads(schema_path.read_text(encoding="utf-8"))
        validator = Draft202012Validator(schema)
        for entry in ordered_entries:
            for err in validator.iter_errors(entry):
                report.add_error(f"[{entry.get('char')}] JSON Schema error: {err.message}")
    except ImportError:
        print("[WARN] jsonschema not installed; skipped Draft202012Validator check.")

    if not report.ok:
        print(f"VALIDATION FAILED ({len(report.errors)} errors):", file=sys.stderr)
        for err in report.errors:
            print(f"  [ERROR] {err}", file=sys.stderr)
        return 1

    print(f"All {len(ordered_entries)} entries PASSED academic, DAG, stroke, and schema validation!")

    # 5. Split into 8 chunks of 25 entries each (all well under 400 KB) & mirror to app/public/data/
    out_dir = WORKSPACE_ROOT / "data" / "curated" / "characters"
    public_dir = WORKSPACE_ROOT / "app" / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    public_dir.mkdir(parents=True, exist_ok=True)
    for stale in out_dir.glob("hanzi_chunk_*.json"):
        stale.unlink()

    chunk_size = 25
    chunk_urls: List[str] = []
    for idx in range(0, len(ordered_entries), chunk_size):
        chunk_num = (idx // chunk_size) + 1
        chunk_entries = ordered_entries[idx : idx + chunk_size]
        fname = f"hanzi_chunk_{chunk_num:02d}.json"
        day_min = chunk_entries[0]["learning_stage"]["day"]
        day_max = chunk_entries[-1]["learning_stage"]["day"]
        payload = {
            "schema_version": "2.0.0",
            "dataset_name": f"hanzi_30days_chunk_{chunk_num:02d}",
            "description": f"Lộ trình 30 ngày học 200 chữ Hán cốt lõi — Phần {chunk_num} (Ngày {day_min}–{day_max}, {len(chunk_entries)} chữ).",
            "entries": chunk_entries,
        }
        serialized = unicodedata.normalize("NFC", json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
        raw_bytes = serialized.encode("utf-8")
        if len(raw_bytes) > MAX_PUBLIC_JSON_BYTES:
            print(f"[ERROR] {fname} exceeds 400 KB ({len(raw_bytes)} B)!", file=sys.stderr)
            return 1
        (out_dir / fname).write_bytes(raw_bytes)
        (public_dir / fname).write_bytes(raw_bytes)
        chunk_urls.append(f"/data/{fname}")
        print(f"  [WRITE] {fname} ({len(chunk_entries)} chars, {len(raw_bytes) / 1024:.1f} KB)")

    manifest_payload = {
        "schema_version": "2.0.0",
        "title_vi": "Lộ trình 30 Ngày — 200 Chữ Hán Giao Tiếp & Đời Sống Cốt Lõi",
        "description_vi": "Hệ thống 200 chữ Hán nền tảng phân bổ khoa học trong 30 ngày (6–7 chữ/ngày), kết hợp tiến hóa tự hình 5 thời kỳ, cấu tạo bộ kiện, cầu nối Hán-Việt và mẫu câu giao tiếp hàng ngày.",
        "total_characters": len(ordered_entries),
        "total_days": len(CURRICULUM_DAYS),
        "chunks": chunk_urls,
        "weeks": CURRICULUM_WEEKS,
        "days": CURRICULUM_DAYS,
    }
    manifest_text = unicodedata.normalize("NFC", json.dumps(manifest_payload, ensure_ascii=False, indent=2) + "\n")
    manifest_bytes = manifest_text.encode("utf-8")
    if len(manifest_bytes) > MAX_PUBLIC_JSON_BYTES:
        print(f"[ERROR] hanzi_manifest.json exceeds 400 KB ({len(manifest_bytes)} B)!", file=sys.stderr)
        return 1
    (out_dir / "hanzi_manifest.json").write_bytes(manifest_bytes)
    (public_dir / "hanzi_manifest.json").write_bytes(manifest_bytes)
    print(f"  [WRITE] hanzi_manifest.json ({len(manifest_bytes) / 1024:.1f} KB)")
    print("RESULT: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
