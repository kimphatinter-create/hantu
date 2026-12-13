#!/usr/bin/env python3
"""Build Option C Phonetic Series Network (manifest + 4 lazy chunks <= 400 KB) from the 2,500-char corpus.

Curates ~150+ high-yield phonetic series (Thanh phù) with strict academic accuracy:
- Every member genuinely shares the phonetic stem (or verified Old Chinese
  phonetic evolution), explicitly excluding semantic-only false positives
  (e.g., 验/骗/骄/驰/闯 are semantic-马, NOT phonetic-马; 鲜/善 are semantic-羊).
- Output is UTF-8 (no BOM), Unicode NFC, and strictly <= 400 KB per file:
  - app/public/data/phonetic_series_manifest.json (~75-95 KB, O(1) char_to_series lookup)
  - app/public/data/phonetic_series_chunk_01..04.json (~145-185 KB each)
"""

from __future__ import annotations

import json
import sys
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Tuple

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "app" / "public" / "data"
MMAH_DICT = ROOT / "data" / "raw" / "makemeahanzi" / "dictionary.txt"
MANIFEST_PATH = DATA_DIR / "phonetic_series_manifest.json"
LEGACY_OUTPUT_PATH = DATA_DIR / "phonetic_series_network.json"
NUM_CHUNKS = 4
MAX_BYTES = 400 * 1024


def nfc(value: str) -> str:
    return unicodedata.normalize("NFC", value)


def normalize_obj(obj: Any) -> Any:
    if isinstance(obj, str):
        return nfc(obj)
    if isinstance(obj, list):
        return [normalize_obj(x) for x in obj]
    if isinstance(obj, dict):
        return {nfc(str(k)): normalize_obj(v) for k, v in obj.items()}
    return obj


SEMANTIC_HINT_VI: Dict[str, str] = {
    "氵": "Nước / chất lỏng",
    "水": "Nước / dòng chảy",
    "日": "Mặt trời / thời gian",
    "月": "Thịt / cơ thể (hoặc mặt trăng)",
    "讠": "Lời nói / ngôn ngữ",
    "言": "Lời nói / ngôn ngữ",
    "忄": "Trái tim / cảm xúc",
    "心": "Trái tim / tâm lý",
    "米": "Hạt gạo / tinh túy",
    "犭": "Thú / động vật",
    "目": "Con mắt / nhìn",
    "饣": "Đồ ăn / ăn uống",
    "食": "Đồ ăn / ăn uống",
    "扌": "Bàn tay / động tác tay",
    "手": "Bàn tay / động tác tay",
    "足": "Bàn chân / di chuyển",
    "⻊": "Bàn chân / di chuyển",
    "火": "Ngọn lửa / nhiệt",
    "灬": "Ngọn lửa / nấu nướng",
    "雨": "Mưa / hiện tượng trời",
    "女": "Phụ nữ / gia đình",
    "口": "Cái miệng / âm thanh",
    "石": "Đá / vật cứng",
    "马": "Con ngựa / cưỡi",
    "父": "Người cha",
    "爪": "Móng vuốt / bám leo",
    "疒": "Bệnh tật / vết thương",
    "户": "Cửa nhà / phòng ốc",
    "攵": "Tác động / đánh / thả",
    "阝": "Đồi đất / bờ đê / thành ấp",
    "立": "Đứng / bên cạnh",
    "亻": "Con người / hành động người",
    "人": "Con người",
    "纟": "Sợi tơ / dệt may",
    "糸": "Sợi tơ / kết nối",
    "车": "Xe cộ / so sánh",
    "力": "Sức lực / hành động mạnh",
    "木": "Cây cối / đồ gỗ",
    "土": "Đất đai / xây đắp",
    "穴": "Hang động / khoảng trống",
    "页": "Đầu / cổ / hạng mục",
    "贝": "Tiền bạc / giá trị",
    "凡": "Vật cố định / khung",
    "虫": "Côn trùng / cầu vồng",
    "钅": "Kim loại / dụng cụ sắt",
    "金": "Kim loại",
    "禾": "Cây lúa / nông nghiệp",
    "刂": "Con dao / cắt gọt",
    "刀": "Con dao / cắt gọt",
    "尸": "Thân thể / mảnh vụn",
    "竹": "Cây tre / thẻ trúc",
    "牛": "Con trâu bò / vật phẩm",
    "彳": "Bước chân / đường đi",
    "八": "Chia tách",
    "皿": "Bát đĩa / vật chứa",
    "气": "Không khí / khí chất",
    "艹": "Cây cỏ / thực vật",
    "囗": "Khung bao / vây quanh",
    "辛": "Hình phạt / lỗi lầm",
    "大": "To lớn / kỳ lạ",
    "衤": "Quần áo / vải vóc",
    "王": "Ngọc quý / đá quý",
    "冫": "Băng giá / lạnh lẽo",
    "齿": "Răng / tuổi tác",
    "羊": "Con dê / tốt đẹp",
    "羽": "Lông vũ / bay lượn",
    "礻": "Tế lễ / điềm lành",
    "辶": "Bước đi / đường xa",
    "艮": "Dừng lại / cứng rắn",
    "巾": "Khăn vải / màn che",
    "且": "Chồng chất / trợ giúp",
    "广": "Mái nhà rộng / không gian",
    "厂": "Vách đá / xưởng",
    "宀": "Mái nhà / che chở",
    "戈": "Vũ khí / chiến tranh",
    "酉": "Bình rượu / lên men",
    "网": "Lưới / giăng bẫy",
    "罒": "Lưới / mắt nhìn",
    "门": "Cánh cửa / đóng mở",
    "小": "Nhỏ bé",
    "一": "Một / giới hạn",
    "十": "Mười / đầy đủ",
    "寸": "Bàn tay / đo lường",
    "欠": "Há miệng / hơi thở",
    "山": "Núi non / bờ cao",
    "干": "Can thiệp / khô ráo",
    "鸟": "Loài chim",
    "廴": "Bước dài",
    "又": "Bàn tay phải",
    "彡": "Hoa văn / chạm khắc",
    "田": "Ruộng đồng / phạm vi",
    "走": "Chạy / đi nhanh",
    "弓": "Cánh cung / căng",
    "斤": "Cái rìu / cân nặng",
    "方": "Phương hướng",
    "白": "Màu trắng / sáng rõ",
    "生": "Sinh trưởng",
    "耳": "Cái tai / nghe",
    "身": "Thân thể",
    "舟": "Con thuyền",
    "革": "Da thuộc",
    "隹": "Chim đuôi ngắn",
    "韦": "Da mềm",
    "鱼": "Con cá",
    "鬼": "Ma quỷ",
    "骨": "Xương cốt",
    "黑": "Màu đen",
    "⺮": "Cây tre",
    "⺡": "Nước / chất lỏng",
    "⺣": "Ngọn lửa",
    "⺼": "Thịt / cơ thể",
    "⻌": "Bước đi / đường xa",
    "⻖": "Đồi đất / bờ đê",
    "⻏": "Thành ấp / vùng đất",
    "二": "Hai / song song",
    "光": "Ánh sáng / rực rỡ",
    "匕": "Cái thìa / biến đổi",
    "卩": "Đốt tre / ấn tín, quỳ",
    "多": "Nhiều / dư dả",
    "子": "Đứa trẻ / còn lại",
    "尢": "Khập khiễng / khó khăn",
    "工": "Thợ / công việc khéo léo",
    "戎": "Vũ khí / chiến tranh",
    "敕": "Chỉnh đốn / mệnh lệnh",
    "歹": "Xương tàn / cái chết, xấu",
    "殳": "Cầm gậy đánh / động tác",
    "毛": "Lông / dệt chăn",
    "瓦": "Đồ gốm / sành sứ",
    "矢": "Mũi tên / thước đo thẳng",
    "耂": "Người già / suy xét",
    "衣": "Quần áo / che phủ",
    "青": "Xanh / thanh tịnh",
    "非": "Trái ngược / tựa vào",
    "风": "Gió / thổi bay",
    "斗": "Cái đấu đong / nghiêng lệch",
    "民": "Dân chúng",
    "壴": "Cái trống / vui mừng",
    "尤": "Khác biệt / đặc biệt",
    "申": "Duỗi thẳng / thông suốt",
    "犬": "Con chó / hình dáng",
    "士": "Kẻ sĩ / cường tráng",
    "肉": "Thịt / cơ thể",
    "行": "Con đường / đi lại",
    "舍": "Ngôi nhà / buông bỏ",
    "象": "Con voi / hình tượng",
    "里": "Làng xóm / đồng ruộng",
    "止": "Bàn chân / ngã rẽ",
    "片": "Mảnh ván / tấm thẻ",
    "攴": "Đánh nhẹ / gõ",
    "豕": "Con lợn / bờm lợn",
}

# Explicit semantic radical overrides where MMAH radical is the phonetic stem itself
# or where the pedagogical semantic component is clearer for Vietnamese learners.
SEMANTIC_OVERRIDE: Dict[str, Tuple[str, str]] = {
    "清": ("氵", "Nước trong sạch"),
    "晴": ("日", "Mặt trời / trời nắng"),
    "请": ("讠", "Lời nói / mời, xin"),
    "情": ("忄", "Trái tim / tình cảm"),
    "精": ("米", "Hạt gạo chọn lọc / tinh túy"),
    "猜": ("犭", "Con vật cảnh giác / đoán"),
    "睛": ("目", "Con mắt / tròng mắt"),
    "饱": ("饣", "Đồ ăn / ăn no"),
    "泡": ("氵", "Nước / bong bóng, ngâm"),
    "抱": ("扌", "Bàn tay / ôm ấp"),
    "跑": ("足", "Bàn chân / chạy"),
    "炮": ("火", "Ngọn lửa / pháo"),
    "胞": ("月", "Cơ thể / tế bào, ruột thịt"),
    "雹": ("雨", "Mưa / mưa đá"),
    "妈": ("女", "Phụ nữ / mẹ"),
    "吗": ("口", "Cái miệng / trợ từ hỏi"),
    "码": ("石", "Đá / con số, mã số"),
    "骂": ("口", "Hai cái miệng / mắng"),
    "爸": ("父", "Người cha"),
    "吧": ("口", "Cái miệng / trợ từ ngữ khí"),
    "把": ("扌", "Bàn tay / cầm nắm"),
    "爬": ("爪", "Móng vuốt / bò trèo"),
    "疤": ("疒", "Bệnh tật / vết sẹo"),
    "房": ("户", "Cửa nhà / căn phòng"),
    "放": ("攵", "Tác động / thả ra, đặt"),
    "防": ("阝", "Bờ đê / phòng ngừa"),
    "访": ("讠", "Lời nói / hỏi thăm, phỏng vấn"),
    "旁": ("立", "Đứng bên cạnh"),
    "仿": ("亻", "Con người / bắt chước"),
    "妨": ("女", "Phụ nữ / cản trở"),
    "纺": ("纟", "Sợi tơ / kéo sợi, dệt"),
    "肪": ("月", "Thịt / mỡ động vật"),
    "功": ("力", "Sức lực / công lao"),
    "攻": ("攵", "Đánh / tấn công"),
    "贡": ("贝", "Tiền bạc / cống nạp"),
    "巩": ("凡", "Vật cố định / củng cố"),
    "红": ("纟", "Sợi tơ / màu đỏ"),
    "虹": ("虫", "Côn trùng (rồng cổ) / cầu vồng"),
    "空": ("穴", "Hang động / trống rỗng"),
    "项": ("页", "Cổ / hạng mục"),
    "江": ("氵", "Nước / dòng sông lớn"),
    "扛": ("扌", "Bàn tay / vác trên vai"),
    "杠": ("木", "Gỗ / thanh xà, đòn gánh"),
    "等": ("竹", "Thẻ trúc xếp hàng / chờ, hạng"),
    "特": ("牛", "Trâu bò đặc biệt"),
    "待": ("彳", "Bước chân dừng lại / chờ đợi"),
    "持": ("扌", "Bàn tay / cầm giữ, duy trì"),
    "诗": ("讠", "Lời nói / thơ ca"),
    "份": ("亻", "Con người / phần chia"),
    "颁": ("页", "Đầu / ban bố, trao thưởng"),
    "贫": ("贝", "Tiền bạc chia nhỏ / nghèo"),
    "盆": ("皿", "Đồ đựng / cái chậu"),
    "吩": ("口", "Cái miệng / căn dặn"),
    "粉": ("米", "Hạt gạo nghiền / bột, phấn"),
    "氛": ("气", "Không khí / bầu không khí"),
    "扮": ("扌", "Bàn tay / hóa trang, ăn diện"),
    "纷": ("纟", "Sợi tơ rối / rối rắm, nhiều"),
    "盼": ("目", "Con mắt / mong ngóng"),
    "做": ("亻", "Con người / làm việc"),
    "苦": ("艹", "Cây cỏ / vị đắng, khổ cực"),
    "居": ("尸", "Thân thể ngồi nghỉ / cư trú"),
    "姑": ("女", "Phụ nữ / cô gái, cô"),
    "估": ("亻", "Con người / ước lượng"),
    "故": ("攵", "Hành động cũ / nguyên cớ, cũ"),
    "固": ("囗", "Khung bao kín / vững chắc"),
    "辜": ("辛", "Hình phạt / tội lỗi"),
    "胡": ("月", "Cơ thể (cằm) / râu, bừa bãi"),
    "枯": ("木", "Cây cối / khô héo"),
    "哥": ("可", "Hai tiếng hát chồng / anh trai"),
    "奇": ("大", "To lớn / kỳ lạ"),
    "阿": ("阝", "Gò đất / tiếng gọi thân mật"),
    "河": ("氵", "Nước / con sông"),
    "何": ("亻", "Con người / cái gì, sao"),
    "呵": ("口", "Cái miệng / cười ha ha"),
    "命": ("口", "Miệng ra lệnh / mệnh lệnh, sinh mệnh"),
    "零": ("雨", "Mưa rơi lất phất / số không"),
    "冷": ("冫", "Băng giá / lạnh"),
    "邻": ("阝", "Thành ấp / hàng xóm"),
    "龄": ("齿", "Răng / tuổi tác"),
    "领": ("页", "Đầu cổ / cổ áo, lãnh đạo"),
    "怜": ("忄", "Trái tim / thương xót"),
    "铃": ("钅", "Kim loại / cái chuông"),
    "养": ("食", "Nuôi ăn / nuôi dưỡng"),
    "详": ("讠", "Lời nói / tường tận, chi tiết"),
    "痒": ("疒", "Bệnh ngoài da / ngứa"),
    "氧": ("气", "Chất khí / khí oxy"),
    "翔": ("羽", "Lông cánh / bay lượn"),
    "洋": ("氵", "Nước rộng / đại dương"),
    "祥": ("礻", "Tế lễ / điềm lành"),
    "样": ("木", "Cây gỗ mẫu / kiểu dáng"),
    "退": ("辶", "Bước đi / lùi lại"),
    "很": ("彳", "Bước chân / rất, lắm"),
    "眼": ("目", "Con mắt"),
    "跟": ("足", "Bàn chân / gót chân, đi theo"),
    "根": ("木", "Cây cối / rễ cây, gốc rễ"),
    "银": ("钅", "Kim loại / bạc, ngân hàng"),
    "限": ("阝", "Bờ đất / giới hạn"),
    "痕": ("疒", "Bệnh tật / vết hằn, dấu vết"),
    "恨": ("忄", "Trái tim / oán hận"),
    "恳": ("心", "Trái tim / khẩn thiết, chân thành"),
    "狠": ("犭", "Thú dữ / tàn nhẫn, quyết liệt"),
    "艰": ("又", "Bàn tay khó nhọc / gian nan"),
    "慕": ("心", "Trái tim / ngưỡng mộ"),
    "寞": ("宀", "Mái nhà vắng / cô quạnh"),
    "幕": ("巾", "Tấm vải / màn che, màn hình"),
    "墓": ("土", "Đất / ngôi mộ"),
    "模": ("木", "Khuôn gỗ / khuôn mẫu, mô hình"),
    "摸": ("扌", "Bàn tay / sờ mó"),
    "膜": ("月", "Cơ thể / màng mỏng"),
    "漠": ("氵", "Nước cạn / sa mạc, thờ ơ"),
    "助": ("力", "Sức lực / giúp đỡ"),
    "姐": ("女", "Phụ nữ / chị gái"),
    "租": ("禾", "Lúa thuế / thuê mướn"),
    "组": ("纟", "Sợi tơ / tổ chức, nhóm"),
    "阻": ("阝", "Gò đất / ngăn trở"),
    "祖": ("礻", "Tế lễ / tổ tiên"),
    "沮": ("氵", "Nước / chán nản"),
    "咀": ("口", "Cái miệng / nhai nghiền ngẫm"),
    "粗": ("米", "Hạt gạo thô / thô ráp"),
    "敏": ("攵", "Hành động nhanh / nhạy bén"),
    "悔": ("忄", "Trái tim / hối hận"),
    "海": ("氵", "Nước / biển cả"),
    "侮": ("亻", "Con người / khinh nhờn"),
    "霉": ("雨", "Mưa ẩm / nấm mốc, xui xẻo"),
    "梅": ("木", "Cây cối / hoa mai"),
    "饭": ("饣", "Đồ ăn / cơm"),
    "板": ("木", "Gỗ / tấm ván, bảng"),
    "版": ("片", "Mảnh ván khắc / phiên bản"),
    "叛": ("半", "Tách nửa / phản bội"),
    "返": ("辶", "Bước đi / quay trở lại"),
    "贩": ("贝", "Tiền bạc / buôn bán"),
    "苹": ("艹", "Cây cỏ / quả táo"),
    "评": ("讠", "Lời nói / bình luận, đánh giá"),
    "秤": ("禾", "Cân lúa / cái cân"),
    "种": ("禾", "Cây lúa / hạt giống, chủng loại"),
    "钟": ("钅", "Kim loại / đồng hồ, cái chuông"),
    "冲": ("冫", "Nước lạnh / xông tới, pha chế"),
    "肿": ("月", "Cơ thể / sưng tấy"),
    "忠": ("心", "Trái tim / trung thành"),
    "衷": ("衣", "Áo trong / tận đáy lòng"),
    "神": ("礻", "Tế lễ / thần linh, tinh thần"),
    "伸": ("亻", "Con người / duỗi thẳng"),
    "呻": ("口", "Cái miệng / rên rỉ"),
    "审": ("宀", "Trong mái nhà xét rõ / thẩm định"),
    "绅": ("纟", "Dải lụa / thân sĩ, quý ông"),
    "始": ("女", "Phụ nữ / bắt đầu"),
    "治": ("氵", "Nước / trị thủy, chữa trị"),
    "胎": ("月", "Cơ thể / bào thai, lốp xe"),
    "抬": ("扌", "Bàn tay / khiêng, ngẩng lên"),
    "他": ("亻", "Con người / anh ấy"),
    "她": ("女", "Phụ nữ / cô ấy"),
    "地": ("土", "Đất đai / mặt đất"),
    "驰": ("马", "Con ngựa / phi nhanh"),
    "池": ("氵", "Nước / ao hồ"),
    "拖": ("扌", "Bàn tay / kéo lê, trì hoãn"),
    "点": ("灬", "Lửa cháy chấm đen / điểm, giờ"),
    "店": ("广", "Mái hiên / cửa tiệm"),
    "站": ("立", "Đứng / đứng lên, nhà ga"),
    "战": ("戈", "Vũ khí / chiến đấu"),
    "贴": ("贝", "Tiền bạc / dán, trợ cấp"),
    "粘": ("米", "Gạo nếp / dính kết"),
    "钻": ("钅", "Kim loại / khoan, kim cương"),
    "调": ("讠", "Lời nói / điều chỉnh, giai điệu"),
    "绸": ("纟", "Sợi tơ / vải lụa"),
    "雕": ("隹", "Chim / chim điêu, điêu khắc"),
    "路": ("足", "Bàn chân / con đường"),
    "客": ("宀", "Mái nhà / vị khách"),
    "格": ("木", "Cây gỗ / ô vuông, quy cách"),
    "络": ("纟", "Sợi tơ / mạng lưới"),
    "赂": ("贝", "Tiền bạc / hối lộ"),
    "胳": ("月", "Cơ thể / cánh tay"),
    "略": ("田", "Ruộng đất / chiến lược, lược bỏ"),
    "给": ("纟", "Sợi tơ / đưa cho, cung cấp"),
    "答": ("竹", "Thẻ trúc đối chiếu / trả lời"),
    "拿": ("手", "Bàn tay / cầm nắm"),
    "拾": ("扌", "Bàn tay / nhặt lên"),
    "哈": ("口", "Cái miệng / cười ha ha"),
    "鸽": ("鸟", "Loài chim / chim bồ câu"),
    "恰": ("忄", "Trái tim / vừa vặn, đúng lúc"),
    "盒": ("皿", "Vật chứa / cái hộp"),
    "洽": ("氵", "Nước hòa hợp / hòa thuận, bàn bạc"),
    "都": ("阝", "Thành ấp / kinh đô; đều"),
    "猪": ("犭", "Động vật / con lợn"),
    "煮": ("灬", "Ngọn lửa / nấu luộc"),
    "著": ("艹", "Cây cỏ / nổi tiếng, trước tác"),
    "署": ("罒", "Lưới quản lý / cơ quan, ký tên"),
    "赌": ("贝", "Tiền bạc / đánh bạc"),
    "睹": ("目", "Con mắt / tận mắt thấy"),
    "暑": ("日", "Mặt trời / nắng nóng mùa hè"),
    "绪": ("纟", "Đầu mối sợi tơ / tâm trạng"),
    "诸": ("讠", "Lời nói / các vị, mọi"),
    "堵": ("土", "Đất / chặn lại, tắc đường"),
    "奢": ("大", "To lớn quá mức / xa xỉ"),
    "常": ("巾", "Khăn cờ / thường xuyên"),
    "趟": ("走", "Đi chạy / chuyến, lượt"),
    "堂": ("土", "Nền đất nhà lớn / đại sảnh"),
    "尝": ("小", "Nếm chút ít / nếm thử"),
    "躺": ("身", "Thân thể / nằm xuống"),
    "党": ("儿", "Nhóm người / đảng phái"),
    "倘": ("亻", "Con người / giả sử, nếu"),
    "赏": ("贝", "Tiền bạc / ban thưởng, thưởng thức"),
    "掌": ("手", "Bàn tay / lòng bàn tay, nắm giữ"),
    "敞": ("攵", "Mở rộng / rộng mở"),
    "打": ("扌", "Bàn tay / đánh, gọi điện"),
    "订": ("讠", "Lời nói / đặt trước, đính ước"),
    "灯": ("火", "Ngọn lửa / cái đèn"),
    "顶": ("页", "Đầu / đỉnh đầu, đội"),
    "盯": ("目", "Con mắt / nhìn chằm chằm"),
    "厅": ("厂", "Mái nhà rộng / phòng khách, sảnh"),
    "赶": ("走", "Đi chạy / đuổi theo, vội"),
    "汗": ("氵", "Nước / mồ hôi"),
    "肝": ("月", "Cơ thể / lá gan"),
    "刊": ("刂", "Con dao khắc / xuất bản, tạp chí"),
    "杆": ("木", "Cây gỗ / cây sào, cán"),
    "岸": ("山", "Núi đá ven nước / bờ biển, bờ sông"),
    "旱": ("日", "Mặt trời / hạn hán"),
    "罕": ("罒", "Lưới thưa / hiếm thấy"),
    "说": ("讠", "Lời nói / nói chuyện"),
    "脱": ("月", "Cơ thể / cởi ra, thoát khỏi"),
    "阅": ("门", "Cửa kiểm tra / đọc duyệt"),
    "税": ("禾", "Lúa nộp / thuế"),
    "悦": ("忄", "Trái tim / vui vẻ"),
    "锐": ("钅", "Kim loại / sắc bén"),
    "创": ("刂", "Con dao / sáng tạo, vết thương"),
    "枪": ("木", "Gỗ cán giáo / súng, giáo"),
    "舱": ("舟", "Con thuyền / khoang tàu, máy bay"),
    "抢": ("扌", "Bàn tay / tranh giành, cướp"),
    "苍": ("艹", "Cây cỏ / xanh thẫm, bạc phơ"),
    "啡": ("口", "Cái miệng / cà phê (phiên âm)"),
    "排": ("扌", "Bàn tay / xếp hàng, đẩy ra"),
    "诽": ("讠", "Lời nói / phỉ báng"),
    "罪": ("罒", "Lưới pháp luật / tội lỗi"),
    "匪": ("匚", "Thùng chứa / kẻ cướp"),
    "辈": ("车", "Hàng xe nối nhau / thế hệ"),
    "徘": ("彳", "Bước chân / đi đi lại lại"),
    "悲": ("心", "Trái tim / đau buồn"),
    "签": ("竹", "Thẻ trúc / ký tên, thị thực"),
    "险": ("阝", "Vách núi / nguy hiểm"),
    "检": ("木", "Gỗ niêm phong / kiểm tra"),
    "验": ("马", "Con ngựa (kiểm ngựa) / kiểm nghiệm"),
    "脸": ("月", "Cơ thể / khuôn mặt"),
    "捡": ("扌", "Bàn tay / nhặt lấy"),
    "剑": ("刂", "Con dao / thanh kiếm"),
    "娘": ("女", "Phụ nữ / mẹ, cô gái"),
    "浪": ("氵", "Nước / sóng biển, lãng phí"),
    "酿": ("酉", "Bình rượu / ủ rượu, ấp ủ"),
    "郎": ("阝", "Thành ấp / chàng trai, chức quan"),
    "粮": ("米", "Hạt gạo / lương thực"),
    "狼": ("犭", "Động vật / chó sói"),
    "朗": ("月", "Ánh trăng sáng / sáng sủa, vang rõ"),
    "经": ("纟", "Sợi tơ dọc / trải qua, kinh nghiệm"),
    "轻": ("车", "Xe nhẹ / nhẹ nhàng"),
    "径": ("彳", "Bước chân / lối mòn, đường kính"),
    "氢": ("气", "Chất khí / khí hydro"),
    "着": ("目", "Con mắt / bám vào, trạng thái tiếp diễn"),
    "式": ("工", "Công cụ, khuôn mẫu / kiểu thức"),
    "试": ("讠", "Lời nói / thử nghiệm, thi cử"),
    "代": ("亻", "Con người / thay thế, thời đại"),
    "贷": ("贝", "Tiền bạc / vay mượn, cho vay"),
    "袋": ("衣", "Vải vóc / cái túi, bao"),
}

# 40 strictly verified phonetic series (31 audit high-yield stems + 9 bonus high-yield stems)
CURATED_SERIES: List[Dict[str, Any]] = [
    {
        "series_id": "series_qing_青",
        "phonetic_stem": "青",
        "stem_pinyin": "qīng",
        "stem_han_viet": "Thanh",
        "stem_meaning_vi": "Màu xanh tươi, trong trẻo",
        "sound_pattern_vi": "Họ 青 cực kỳ đều đặn: giữ vần -ing (qīng/qíng/qǐng/jīng), Hán-Việt xoay quanh Thanh / Tình / Thỉnh / Tinh (riêng 猜 đổi sang cāi · Sai).",
        "members": ["清", "晴", "请", "情", "精", "睛", "猜"],
    },
    {
        "series_id": "series_bao_包",
        "phonetic_stem": "包",
        "stem_pinyin": "bāo",
        "stem_han_viet": "Bao",
        "stem_meaning_vi": "Bao bọc, cái túi",
        "sound_pattern_vi": "Họ 包 giữ nguyên vần -ao, chỉ đổi cặp âm môi b/p (bāo/bǎo/bào/pǎo/pào); Hán-Việt tương ứng Bao / Bảo / Bão / Bào / Pháo.",
        "members": ["饱", "泡", "抱", "跑", "炮", "胞", "雹"],
    },
    {
        "series_id": "series_ma_马",
        "phonetic_stem": "马",
        "stem_pinyin": "mǎ",
        "stem_han_viet": "Mã",
        "stem_meaning_vi": "Con ngựa",
        "sound_pattern_vi": "Họ 马 làm thanh phù giữ chuẩn âm ma (mā/mǎ/mà/ma), Hán-Việt là Mã / Mạ. Lưu ý phân biệt với các chữ 马 làm nghĩa phù như 验, 骗, 驰, 闯.",
        "members": ["妈", "吗", "码", "骂"],
    },
    {
        "series_id": "series_ba_巴",
        "phonetic_stem": "巴",
        "stem_pinyin": "bā",
        "stem_han_viet": "Ba",
        "stem_meaning_vi": "Bám dính, mong chờ",
        "sound_pattern_vi": "Họ 巴 giữ vần -a với âm môi b/p (bā/bǎ/bà/ba/pá), Hán-Việt là Ba / Bá / Bả / Bà.",
        "members": ["爸", "吧", "把", "爬", "疤"],
    },
    {
        "series_id": "series_fang_方",
        "phonetic_stem": "方",
        "stem_pinyin": "fāng",
        "stem_han_viet": "Phương",
        "stem_meaning_vi": "Hình vuông, phương hướng",
        "sound_pattern_vi": "Họ 方 giữ chắc vần -ang, đổi nhẹ giữa f và p (fāng/fáng/fǎng/fàng/páng); Hán-Việt tương ứng Phương / Phòng / Phỏng / Phóng / Bàng.",
        "members": ["房", "放", "防", "访", "仿", "妨", "纺", "肪", "旁"],
    },
    {
        "series_id": "series_jiao_交",
        "phonetic_stem": "交",
        "stem_pinyin": "jiāo",
        "stem_han_viet": "Giao",
        "stem_meaning_vi": "Giao nhau, trao đổi",
        "sound_pattern_vi": "Họ 交 giữ vần -ao/-iao (jiāo/jiǎo/jiào/xiào/yǎo); Hán-Việt xoay quanh Giao / Giảo / Hiệu / Giảo.",
        "members": ["饺", "较", "郊", "胶", "狡", "效", "校", "咬"],
    },
    {
        "series_id": "series_gong_工",
        "phonetic_stem": "工",
        "stem_pinyin": "gōng",
        "stem_han_viet": "Công",
        "stem_meaning_vi": "Công việc, thợ thủ công",
        "sound_pattern_vi": "Họ 工 giữ vần mũi -ong/-ang (gōng/gǒng/gòng/hóng/kōng/jiāng/xiàng); Hán-Việt thường là Công / Củng / Cống / Hồng / Không / Giang / Hạng.",
        "members": ["功", "攻", "贡", "巩", "红", "虹", "空", "项", "江", "扛", "杠"],
    },
    {
        "series_id": "series_zhu_主",
        "phonetic_stem": "主",
        "stem_pinyin": "zhǔ",
        "stem_han_viet": "Chủ",
        "stem_meaning_vi": "Chủ nhân, ngọn đèn chính",
        "sound_pattern_vi": "Họ 主 cực dễ nhớ: tất cả thành viên đều đọc zhù (thanh 4), Hán-Việt là Trú / Chú / Trụ.",
        "members": ["住", "注", "驻", "柱"],
    },
    {
        "series_id": "series_xiao_肖",
        "phonetic_stem": "肖",
        "stem_pinyin": "xiào",
        "stem_han_viet": "Tiếu",
        "stem_meaning_vi": "Giống nhau, nhỏ dần",
        "sound_pattern_vi": "Họ 肖 giữ vần -ao/-iao (xiāo/shāo/shào/qiāo), Hán-Việt là Tiêu / Tiếu / Sào (riêng 削 xuē · Tước, 屑 xiè · Tiết theo âm cổ).",
        "members": ["消", "销", "悄", "稍", "梢", "捎", "哨", "削", "屑"],
    },
    {
        "series_id": "series_si_寺",
        "phonetic_stem": "寺",
        "stem_pinyin": "sì",
        "stem_han_viet": "Tự",
        "stem_meaning_vi": "Cơ quan cổ, ngôi chùa",
        "sound_pattern_vi": "Họ 寺 xuất phát từ âm Thượng cổ *s-dəʔ nên tách đều sang hai nhánh d/t (等 děng · Đẳng, 特 tè · Đặc, 待 dài · Đãi) và ch/sh (持 chí · Trì, 诗 shī · Thi).",
        "members": ["等", "特", "待", "持", "诗"],
    },
    {
        "series_id": "series_fen_分",
        "phonetic_stem": "分",
        "stem_pinyin": "fēn",
        "stem_han_viet": "Phân",
        "stem_meaning_vi": "Chia tách, phần",
        "sound_pattern_vi": "Họ 分 giữ vần -en/-an/-in với âm môi f/p/b (fēn/fěn/fèn/pén/pín/bàn/pàn/bān); Hán-Việt tương ứng Phân / Phấn / Phận / Bồn / Bần / Ban.",
        "members": ["份", "吩", "粉", "氛", "纷", "盆", "贫", "扮", "盼", "颁"],
    },
    {
        "series_id": "series_gu_古",
        "phonetic_stem": "古",
        "stem_pinyin": "gǔ",
        "stem_han_viet": "Cổ",
        "stem_meaning_vi": "Cổ xưa, lâu đời",
        "sound_pattern_vi": "Họ 古 giữ vần -u với âm gốc lưỡi g/k/h (gū/gù/kū/kǔ/hú, mở rộng sang 居 jū · Cư và 做 zuò qua 故); Hán-Việt là Cô / Cố / Khô / Khổ / Hồ.",
        "members": ["姑", "估", "辜", "故", "固", "枯", "苦", "胡", "居", "做"],
    },
    {
        "series_id": "series_ke_可",
        "phonetic_stem": "可",
        "stem_pinyin": "kě",
        "stem_han_viet": "Khả",
        "stem_meaning_vi": "Có thể, đồng ý",
        "sound_pattern_vi": "Họ 可 xoay quanh âm gốc lưỡi g/k/h/a (gē/hē/hé/ā/qí); Hán-Việt tương ứng Ca / Hà / A / Kỳ.",
        "members": ["哥", "河", "何", "呵", "阿", "奇"],
    },
    {
        "series_id": "series_pi_皮",
        "phonetic_stem": "皮",
        "stem_pinyin": "pí",
        "stem_han_viet": "Bì",
        "stem_meaning_vi": "Lớp da, vỏ ngoài",
        "sound_pattern_vi": "Họ 皮 giữ thanh mẫu môi b/p (pī/pí/pō/pò/bō/bǒ/bǐ/bèi); Hán-Việt rất đều: Bì / Bỉ / Bị / Ba / Pha / Phá / Phi.",
        "members": ["披", "疲", "坡", "颇", "破", "波", "玻", "簸", "彼", "被"],
    },
    {
        "series_id": "series_ling_令",
        "phonetic_stem": "令",
        "stem_pinyin": "lìng",
        "stem_han_viet": "Lệnh",
        "stem_meaning_vi": "Ra lệnh, khiến cho",
        "sound_pattern_vi": "Họ 令 giữ chắc âm l + vần mũi -ing/-eng/-in/-ian (líng/lǐng/lěng/lín/lián, và 命 mìng · Mệnh có cùng gốc cổ); Hán-Việt là Linh / Lĩnh / Lãnh / Lân / Liên.",
        "members": ["零", "龄", "铃", "领", "冷", "邻", "怜", "命"],
    },
    {
        "series_id": "series_yang_羊",
        "phonetic_stem": "羊",
        "stem_pinyin": "yáng",
        "stem_han_viet": "Dương",
        "stem_meaning_vi": "Con dê, cừu",
        "sound_pattern_vi": "Họ 羊 giữ nguyên vần -ang/-iang (yáng/yǎng/yàng/xiáng); Hán-Việt là Dương / Dưỡng / Dạng / Tường. Loại bỏ 鲜, 善 (羊 chỉ làm nghĩa phù).",
        "members": ["洋", "养", "痒", "氧", "样", "详", "祥", "翔"],
    },
    {
        "series_id": "series_gen_艮",
        "phonetic_stem": "艮",
        "stem_pinyin": "gèn",
        "stem_han_viet": "Cấn",
        "stem_meaning_vi": "Quay đầu nhìn, dừng lại",
        "sound_pattern_vi": "Họ 艮 cực giàu từ: giữ vần -en/-an/-in (gēn/hěn/hén/hèn/kěn/yín/yǎn/xiàn/jiān, riêng 退 tuì đổi vần); Hán-Việt thường là Căn / Hận / Ngân / Nhãn / Hạn / Khẩn.",
        "members": ["跟", "根", "很", "狠", "痕", "恨", "恳", "银", "眼", "限", "艰", "退"],
    },
    {
        "series_id": "series_mo_莫",
        "phonetic_stem": "莫",
        "stem_pinyin": "mò",
        "stem_han_viet": "Mạc",
        "stem_meaning_vi": "Hoàng hôn, chớ/không",
        "sound_pattern_vi": "Họ 莫 giữ tuyệt đối thanh mẫu m- với vần -o/-u (mō/mó/mò/mù); Hán-Việt chỉ xoay quanh Mạc / Mô / Mộ.",
        "members": ["摸", "模", "膜", "寞", "漠", "慕", "幕", "墓"],
    },
    {
        "series_id": "series_qie_且",
        "phonetic_stem": "且",
        "stem_pinyin": "qiě",
        "stem_han_viet": "Thả",
        "stem_meaning_vi": "Vả lại, tạm thời",
        "sound_pattern_vi": "Họ 且 giữ âm đầu lưỡi z/c/zh/j + vần -u/-ü (zū/zǔ/zhù/cū/jǔ, riêng 姐 jiě · Tỷ); Hán-Việt tương ứng Tô / Tổ / Trợ / Trở / Thô.",
        "members": ["租", "组", "阻", "祖", "助", "粗", "沮", "咀", "姐"],
    },
    {
        "series_id": "series_mei_每",
        "phonetic_stem": "每",
        "stem_pinyin": "měi",
        "stem_han_viet": "Mỗi",
        "stem_meaning_vi": "Mỗi, từng",
        "sound_pattern_vi": "Họ 每 có hai nhánh rõ: nhánh m- (méi/mǐn: 梅, 霉, 敏) và nhánh h-/w- (hǎi/huǐ/wǔ: 海, 悔, 侮); Hán-Việt là Mai / Mẫn / Hải / Hối / Vũ.",
        "members": ["梅", "霉", "敏", "海", "悔", "侮"],
    },
    {
        "series_id": "series_zhao_兆",
        "phonetic_stem": "兆",
        "stem_pinyin": "zhào",
        "stem_han_viet": "Triệu",
        "stem_meaning_vi": "Điềm báo, triệu",
        "sound_pattern_vi": "Họ 兆 giữ vần -ao/-iao với âm t- (tiāo/tiào/táo); Hán-Việt tương ứng Khiêu / Đào.",
        "members": ["挑", "跳", "桃", "逃"],
    },
    {
        "series_id": "series_fan_反",
        "phonetic_stem": "反",
        "stem_pinyin": "fǎn",
        "stem_han_viet": "Phản",
        "stem_meaning_vi": "Lật ngược, quay lại",
        "sound_pattern_vi": "Họ 反 giữ nguyên vần -an với âm môi f/b/p (fǎn/fàn/bǎn/pàn); Hán-Việt siêu đều: Phản / Phạn / Bản.",
        "members": ["返", "饭", "贩", "板", "版", "叛"],
    },
    {
        "series_id": "series_ping_平",
        "phonetic_stem": "平",
        "stem_pinyin": "píng",
        "stem_han_viet": "Bình",
        "stem_meaning_vi": "Bằng phẳng, cân bằng",
        "sound_pattern_vi": "Họ 平 giữ vần -ing/-eng (píng/chèng); Hán-Việt là Bình (苹, 评) và Xứng (秤).",
        "members": ["苹", "评", "秤"],
    },
    {
        "series_id": "series_zhong_中",
        "phonetic_stem": "中",
        "stem_pinyin": "zhōng",
        "stem_han_viet": "Trung",
        "stem_meaning_vi": "Ở giữa, trung tâm",
        "sound_pattern_vi": "Họ 中 giữ nguyên vần -ong với âm uốn lưỡi zh/ch (zhōng/zhǒng/chōng); Hán-Việt là Trung / Chủng / Chung / Xung / Thũng.",
        "members": ["忠", "衷", "钟", "种", "肿", "冲"],
    },
    {
        "series_id": "series_shen_申",
        "phonetic_stem": "申",
        "stem_pinyin": "shēn",
        "stem_han_viet": "Thân",
        "stem_meaning_vi": "Kéo dài, trình bày",
        "sound_pattern_vi": "Họ 申 giữ tuyệt đối âm shēn/shén/shěn — chỉ đổi thanh điệu; Hán-Việt là Thân / Thần / Thẩm.",
        "members": ["伸", "呻", "绅", "神", "审"],
    },
    {
        "series_id": "series_tai_台",
        "phonetic_stem": "台",
        "stem_pinyin": "tái",
        "stem_han_viet": "Đài",
        "stem_meaning_vi": "Bệ cao, đài",
        "sound_pattern_vi": "Họ 台 gồm nhánh t- (tāi/tái: 胎, 抬 · Thai/Đài) và nhánh sh-/zh- từ âm cổ *lˤə (始 shǐ · Thủy, 治 zhì · Trị).",
        "members": ["胎", "抬", "始", "治"],
    },
    {
        "series_id": "series_ye_也",
        "phonetic_stem": "也",
        "stem_pinyin": "yě",
        "stem_han_viet": "Dã",
        "stem_meaning_vi": "Cũng vậy",
        "sound_pattern_vi": "Họ 也 gồm nhánh t/d (他/她 tā · Tha, 地 dì · Địa, 拖 tuō · Tha) và nhánh ch- (池/驰 chí · Trì).",
        "members": ["他", "她", "地", "池", "驰", "拖"],
    },
    {
        "series_id": "series_zhan_占",
        "phonetic_stem": "占",
        "stem_pinyin": "zhān",
        "stem_han_viet": "Chiêm",
        "stem_meaning_vi": "Chiêm bốc, chiếm giữ",
        "sound_pattern_vi": "Họ 占 giữ vần mũi -an/-ian hoặc -ie (zhàn/zhān/diǎn/diàn/tiē/zuān); Hán-Việt là Trạm / Chiến / Niêm / Điểm / Điếm / Thiếp / Toản.",
        "members": ["站", "战", "粘", "点", "店", "贴", "钻"],
    },
    {
        "series_id": "series_zhou_周",
        "phonetic_stem": "周",
        "stem_pinyin": "zhōu",
        "stem_han_viet": "Chu",
        "stem_meaning_vi": "Vòng tròn, chu đáo",
        "sound_pattern_vi": "Họ 周 chuyển đều sang vần -ou/-iao (chóu/tiáo/diāo); Hán-Việt tương ứng Trù / Điều / Điêu.",
        "members": ["绸", "调", "雕"],
    },
    {
        "series_id": "series_ge_各",
        "phonetic_stem": "各",
        "stem_pinyin": "gè",
        "stem_han_viet": "Các",
        "stem_meaning_vi": "Mỗi, riêng từng cái",
        "sound_pattern_vi": "Họ 各 từ âm cổ *kˤak tách thành 2 nhánh kinh điển: g/k (格 gé · Cách, 胳 gē · Ca, 客 kè · Khách) và l- (路 lù · Lộ, 络 luò · Lạc, 赂 lù · Lộ, 略 lüè · Lược).",
        "members": ["格", "胳", "客", "路", "络", "赂", "略"],
    },
    {
        "series_id": "series_he_合",
        "phonetic_stem": "合",
        "stem_pinyin": "hé",
        "stem_han_viet": "Hợp",
        "stem_meaning_vi": "Gộp lại, hòa hợp",
        "sound_pattern_vi": "Họ 合 có nguồn nhập thanh cổ (-p) nên Hán-Việt giữ đuôi -p cực rõ (Hạp / Cáp / Cấp / Đáp / Thập / Kháp / Hiệp), Phổ thông đọc hé/hā/gē/gěi/qià/dá/shí.",
        "members": ["盒", "哈", "鸽", "给", "恰", "洽", "答", "拾"],
    },
    {
        "series_id": "series_zhe_者",
        "phonetic_stem": "者",
        "stem_pinyin": "zhě",
        "stem_han_viet": "Giả",
        "stem_meaning_vi": "Người làm việc gì đó",
        "sound_pattern_vi": "Họ 者 năng suất hàng đầu: tách giữa d- (都 dōu/dū, 赌/堵/睹 dǔ · Đô/Đổ) và zh/sh/x (猪/诸 zhū, 煮 zhǔ, 著 zhù, 着 zhe/zháo, 暑/署 shǔ, 绪 xù, 奢 shē).",
        "members": ["都", "堵", "赌", "睹", "猪", "诸", "煮", "著", "着", "暑", "署", "绪", "奢"],
    },
    {
        "series_id": "series_shang_尚",
        "phonetic_stem": "尚",
        "stem_pinyin": "shàng",
        "stem_han_viet": "Thượng",
        "stem_meaning_vi": "Tôn sùng, còn",
        "sound_pattern_vi": "Họ 尚 giữ nguyên vần -ang: ch/sh/zh (常/尝 cháng, 敞 chǎng, 赏 shǎng, 掌 zhǎng) và t/d (堂 táng, 躺 tǎng, 趟 tàng, 倘 tǎng, 党 dǎng); Hán-Việt là Thường / Đường / Thưởng / Chưởng / Đảng.",
        "members": ["常", "尝", "敞", "赏", "掌", "堂", "躺", "趟", "倘", "党"],
    },
    {
        "series_id": "series_ding_丁",
        "phonetic_stem": "丁",
        "stem_pinyin": "dīng",
        "stem_han_viet": "Đinh",
        "stem_meaning_vi": "Cây đinh, người trưởng thành",
        "sound_pattern_vi": "Họ 丁 giữ âm đầu lưỡi d/t + vần -ing/-eng/-a (dīng/dǐng/dìng/dēng/dǎ/tīng); Hán-Việt là Đinh / Đỉnh / Đính / Đăng / Đả / Sảnh.",
        "members": ["盯", "顶", "订", "灯", "打", "厅"],
    },
    {
        "series_id": "series_gan_干",
        "phonetic_stem": "干",
        "stem_pinyin": "gān",
        "stem_han_viet": "Can",
        "stem_meaning_vi": "Thân cây, khô ráo, làm",
        "sound_pattern_vi": "Họ 干 giữ chắc vần -an với âm gốc lưỡi g/k/h/ø (gān/gǎn/kān/hàn/hǎn/àn); Hán-Việt là Can / Cán / Cảm / Hãn / Hạn / Ngạn.",
        "members": ["杆", "肝", "赶", "刊", "汗", "旱", "罕", "岸"],
    },
    {
        "series_id": "series_dui_兑",
        "phonetic_stem": "兑",
        "stem_pinyin": "duì",
        "stem_han_viet": "Đoài",
        "stem_meaning_vi": "Trao đổi, quy đổi",
        "sound_pattern_vi": "Họ 兑 từ âm nhập thanh cổ (-t) nên Hán-Việt giữ vần -uyết/-oát/-uệ rất đẹp (Thuyết / Thoát / Duyệt / Thuế / Nhuệ), Phổ thông đọc shuō/tuō/yuè/shuì/ruì.",
        "members": ["说", "脱", "阅", "悦", "税", "锐"],
    },
    {
        "series_id": "series_cang_仓",
        "phonetic_stem": "仓",
        "stem_pinyin": "cāng",
        "stem_han_viet": "Thương",
        "stem_meaning_vi": "Kho thóc, nhà kho",
        "sound_pattern_vi": "Họ 仓 giữ vần -ang/-iang/-uang với âm bật hơi c/q/ch (cāng/qiāng/qiǎng/chuàng); Hán-Việt tương ứng Thương / Sáng.",
        "members": ["舱", "苍", "枪", "抢", "创"],
    },
    {
        "series_id": "series_fei_非",
        "phonetic_stem": "非",
        "stem_pinyin": "fēi",
        "stem_han_viet": "Phi",
        "stem_meaning_vi": "Không phải, trái ngược",
        "sound_pattern_vi": "Họ 非 giữ thanh mẫu môi f/b/p với vần -ei/-ai (fēi/fěi/bēi/bèi/pái); Hán-Việt là Phi / Phỉ / Bi / Bối / Bài.",
        "members": ["啡", "诽", "匪", "悲", "辈", "排", "徘"],
    },
    {
        "series_id": "series_qian_佥",
        "phonetic_stem": "佥",
        "stem_pinyin": "qiān",
        "stem_han_viet": "Thiêm",
        "stem_meaning_vi": "Tất cả, cùng nhau",
        "sound_pattern_vi": "Họ 佥 giữ nguyên vần -ian/-an (qiān/jiǎn/jiàn/liǎn/xiǎn/yàn); Hán-Việt kết thúc -êm/-iêm cực dễ nhận (Thiêm / Kiểm / Kiếm / Hiểm / Nghiệm). Lưu ý 验 thuộc họ 佥 (马 chỉ là nghĩa phù).",
        "members": ["签", "检", "捡", "剑", "脸", "险", "验"],
    },
    {
        "series_id": "series_liang_良",
        "phonetic_stem": "良",
        "stem_pinyin": "liáng",
        "stem_han_viet": "Lương",
        "stem_meaning_vi": "Tốt lành, lương thiện",
        "sound_pattern_vi": "Họ 良 giữ nguyên vần -ang/-iang với thanh mẫu l/n (liáng/láng/lǎng/làng/niáng/niàng); Hán-Việt tương ứng Lương / Lang / Lãng / Nương / Nhưỡng.",
        "members": ["粮", "郎", "狼", "朗", "浪", "娘", "酿"],
    },
    {
        "series_id": "series_jing_巠",
        "phonetic_stem": "巠",
        "stem_pinyin": "jīng",
        "stem_han_viet": "Kinh",
        "stem_meaning_vi": "Sợi dọc khung cửi (giản thể viết 圣 / 𢀖)",
        "sound_pattern_vi": "Họ 巠 (giản thể rút thành 圣 trong 经, 轻, 径 và 𢀖 trong 氢 — KHÔNG phải họ 工!) giữ chuẩn vần -ing (jīng/jìng/qīng); Hán-Việt là Kinh / Khinh / Kính.",
        "members": ["经", "轻", "径", "氢"],
    },
    # --- P2 Expansion: +40 clean high-yield phonetic series ---
    {
        "series_id": "series_shao_少",
        "phonetic_stem": "少",
        "stem_pinyin": "shǎo",
        "stem_han_viet": "Thiểu",
        "stem_meaning_vi": "Ít, nhỏ",
        "sound_pattern_vi": "Họ 少 giữ vần -ao/-iao/-a (chǎo/miǎo/miào/chāo/shā); Hán-Việt tương ứng Sao / Miểu / Diệu / Sa.",
        "members": ["炒", "吵", "秒", "妙", "抄", "钞", "沙"],
    },
    {
        "series_id": "series_zhui_隹",
        "phonetic_stem": "隹",
        "stem_pinyin": "zhuī",
        "stem_han_viet": "Chuy",
        "stem_meaning_vi": "Chim đuôi ngắn",
        "sound_pattern_vi": "Họ 隹 cực năng suất với vần -ui/-ei/-un (shuí/zhǔn/wéi/tuī/duī/zhuī); Hán-Việt là Thùy / Chuẩn / Duy / Thôi / Đôi.",
        "members": ["谁", "准", "维", "推", "堆", "稚", "椎"],
    },
    {
        "series_id": "series_pan_爿",
        "phonetic_stem": "丬",
        "stem_pinyin": "pán",
        "stem_han_viet": "Tường",
        "stem_meaning_vi": "Mảnh gỗ xẻ (cổ là 爿, giản thể viết 丬)",
        "sound_pattern_vi": "Họ 丬 (爿) rất đều với vần -uang/-iang (zhuàng/jiǎng/jiàng); Hán-Việt là Trạng / Tráng / Trang / Tưởng / Tương.",
        "members": ["状", "奖", "壮", "妆", "酱", "桨"],
    },
    {
        "series_id": "series_zha_乍",
        "phonetic_stem": "乍",
        "stem_pinyin": "zhà",
        "stem_han_viet": "Sạ",
        "stem_meaning_vi": "Chợt, thoạt đầu",
        "sound_pattern_vi": "Họ 乍 giữ nhóm âm xát z/zh (zuò/zuó/zěn/zǎ/zhà/zhǎi); Hán-Việt là Tác / Tạc / Trá / Trách.",
        "members": ["作", "昨", "怎", "咋", "诈", "窄"],
    },
    {
        "series_id": "series_hai_亥",
        "phonetic_stem": "亥",
        "stem_pinyin": "hài",
        "stem_han_viet": "Hợi",
        "stem_meaning_vi": "Địa chi Hợi",
        "sound_pattern_vi": "Họ 亥 giữ nhóm âm gốc lưỡi g/k/h (gāi/hái/kè/hé/ké); Hán-Việt là Cai / Hài / Khắc / Hạch / Khái.",
        "members": ["该", "孩", "刻", "核", "咳", "阂"],
    },
    {
        "series_id": "series_jing_京",
        "phonetic_stem": "京",
        "stem_pinyin": "jīng",
        "stem_han_viet": "Kinh",
        "stem_meaning_vi": "Kinh đô, gò cao",
        "sound_pattern_vi": "Họ 京 tách 2 nhánh cổ *k- và *l-: jīng (惊 Kinh) / jiù (就 Tựu) và liáng/liàng/lüè (凉/谅/晾 Lương/Lượng, 掠 Lược).",
        "members": ["惊", "凉", "谅", "晾", "掠", "就"],
    },
    {
        "series_id": "series_jia_加",
        "phonetic_stem": "加",
        "stem_pinyin": "jiā",
        "stem_han_viet": "Gia",
        "stem_meaning_vi": "Thêm vào",
        "sound_pattern_vi": "Họ 加 giữ chắc vần -a/-ia (jià/jiā/kā/qié); Hán-Việt là Giá / Gia / Ca / Già.",
        "members": ["架", "驾", "嘉", "咖", "茄", "瘸"],
    },
    {
        "series_id": "series_ban_半",
        "phonetic_stem": "半",
        "stem_pinyin": "bàn",
        "stem_han_viet": "Bán",
        "stem_meaning_vi": "Một nửa",
        "sound_pattern_vi": "Họ 半 cực đều với nhóm môi b/p + vần -an/-ang (bàn/pàn/pàng); Hán-Việt là Bạn / Phán / Bàn / Bạn.",
        "members": ["伴", "拌", "判", "胖"],
    },
    {
        "series_id": "series_yao_尧",
        "phonetic_stem": "尧",
        "stem_pinyin": "yáo",
        "stem_han_viet": "Nghiêu",
        "stem_meaning_vi": "Cao lớn, vua Nghiêu",
        "sound_pattern_vi": "Họ 尧 giữ nguyên vần -ao/-iao (shāo/jiāo/rào/xiǎo/qiào/náo); Hán-Việt là Thiêu / Kiêu / Nhiễu / Hiểu / Kiều / Nạo.",
        "members": ["烧", "浇", "绕", "晓", "翘", "挠"],
    },
    {
        "series_id": "series_zhi_支",
        "phonetic_stem": "支",
        "stem_pinyin": "zhī",
        "stem_han_viet": "Chi",
        "stem_meaning_vi": "Cành nhánh, chống đỡ",
        "sound_pattern_vi": "Họ 支 giữ vần -i (zhī/chì/jì/qí); Hán-Việt là Chi / Kỹ / Sí / Kỳ.",
        "members": ["枝", "肢", "技", "翅", "歧"],
    },
    {
        "series_id": "series_he_曷",
        "phonetic_stem": "曷",
        "stem_pinyin": "hé",
        "stem_han_viet": "Hạt",
        "stem_meaning_vi": "Sao lại (văn ngôn)",
        "sound_pattern_vi": "Họ 曷 thuộc nhập thanh cổ (-t) nên Hán-Việt giữ đuôi -át/-iệt (Hát / Khát / Yết / Hiết / Kiệt / Át); Phổ thông đọc hē/kě/jiē/xiē/jié/è.",
        "members": ["喝", "渴", "揭", "歇", "竭", "遏"],
    },
    {
        "series_id": "series_yong_甬",
        "phonetic_stem": "甬",
        "stem_pinyin": "yǒng",
        "stem_han_viet": "Dũng",
        "stem_meaning_vi": "Lối đi, vọt lên",
        "sound_pattern_vi": "Họ 甬 giữ chắc vần -ong (tōng/tòng/tǒng/yǒng/sòng); Hán-Việt là Thông / Thống / Dũng / Tụng / Dũng.",
        "members": ["通", "痛", "桶", "勇", "涌", "诵"],
    },
    {
        "series_id": "series_she_舌",
        "phonetic_stem": "舌",
        "stem_pinyin": "shé",
        "stem_han_viet": "Thiệt",
        "stem_meaning_vi": "Cái lưỡi",
        "sound_pattern_vi": "Họ 舌 (từ nhánh cổ 𠯑) có Hán-Việt đuôi -oại/-oạt/-oát (Thoại / Hoạt / Quát / Quạt); Phổ thông đọc huà/huó/kuò/guā/shì.",
        "members": ["话", "活", "括", "刮", "适"],
    },
    {
        "series_id": "series_pi_辟",
        "phonetic_stem": "辟",
        "stem_pinyin": "pì",
        "stem_han_viet": "Tích / Tỵ",
        "stem_meaning_vi": "Mở mang, tránh né",
        "sound_pattern_vi": "Họ 辟 giữ nguyên thanh mẫu môi b/p + vần -i (bì/pì/pī); Hán-Việt là Tỵ / Bích / Tí / Thí / Tích / Phách.",
        "members": ["避", "壁", "臂", "譬", "僻", "劈"],
    },
    {
        "series_id": "series_yu_予",
        "phonetic_stem": "予",
        "stem_pinyin": "yǔ",
        "stem_han_viet": "Dư / Dữ",
        "stem_meaning_vi": "Trao cho",
        "sound_pattern_vi": "Họ 予 giữ vần tròn môi -u/-ü (yù/xù/shū, riêng 野 yě · Dã); Hán-Việt là Dự / Tự / Thư / Dã.",
        "members": ["预", "豫", "序", "舒", "野"],
    },
    {
        "series_id": "series_fu_付",
        "phonetic_stem": "付",
        "stem_pinyin": "fù",
        "stem_han_viet": "Phó",
        "stem_meaning_vi": "Giao phó, trả tiền",
        "sound_pattern_vi": "Họ 付 đọc gần như giống hệt nhau (fù/fǔ/fú); Hán-Việt cực đều: Phụ / Phủ / Phù / Hủ.",
        "members": ["附", "咐", "府", "符", "腐"],
    },
    {
        "series_id": "series_yu_余",
        "phonetic_stem": "余",
        "stem_pinyin": "yú",
        "stem_han_viet": "Dư",
        "stem_meaning_vi": "Dư thừa",
        "sound_pattern_vi": "Họ 余 chuyển giữa t/ch/x (tú/chá/xié/xù); Hán-Việt là Đồ / Trà / Tà / Tự.",
        "members": ["途", "涂", "茶", "斜", "叙"],
    },
    {
        "series_id": "series_yu_俞",
        "phonetic_stem": "俞",
        "stem_pinyin": "yú",
        "stem_han_viet": "Du",
        "stem_meaning_vi": "Đồng ý, khoét gỗ làm thuyền",
        "sound_pattern_vi": "Họ 俞 giữ vần -ü/-u (yú/yù/shū, riêng 偷 tōu · Thâu); Hán-Việt là Du / Dụ / Dũ / Thâu / Du.",
        "members": ["愉", "喻", "愈", "输", "偷"],
    },
    {
        "series_id": "series_yuan_元",
        "phonetic_stem": "元",
        "stem_pinyin": "yuán",
        "stem_han_viet": "Nguyên",
        "stem_meaning_vi": "Đầu tiên, đơn vị tiền tệ",
        "sound_pattern_vi": "Họ 元 giữ chắc vần -uan (yuán/yuǎn/wán); Hán-Việt là Viên / Viễn / Hoàn / Ngoạn / Ngoan.",
        "members": ["园", "远", "完", "玩", "顽"],
    },
    {
        "series_id": "series_qi_其",
        "phonetic_stem": "其",
        "stem_pinyin": "qí",
        "stem_han_viet": "Kỳ",
        "stem_meaning_vi": "Cái đó, của nó",
        "sound_pattern_vi": "Họ 其 giữ nguyên vần -i với thanh mẫu q/j (qī/qí/jī); Hán-Việt là Kỳ / Cơ / Khi.",
        "members": ["期", "旗", "棋", "欺", "基"],
    },
    {
        "series_id": "series_zhi_只",
        "phonetic_stem": "只",
        "stem_pinyin": "zhī",
        "stem_han_viet": "Chích",
        "stem_meaning_vi": "Thay cho thanh phù cổ 戠 (zhí)",
        "sound_pattern_vi": "Họ 只 (giản hóa từ 戠) giữ nguyên vần -i (zhī/zhí/zhì/shí/jī); Hán-Việt là Chức / Chức / Thức / Tích / Xí.",
        "members": ["织", "职", "帜", "识", "积"],
    },
    {
        "series_id": "series_pou_咅",
        "phonetic_stem": "咅",
        "stem_pinyin": "pǒu",
        "stem_han_viet": "Phẩu",
        "stem_meaning_vi": "Nhổ ra, tách ra",
        "sound_pattern_vi": "Họ 咅 giữ chắc thanh mẫu môi p/b (péi/bèi/bù/pōu); Hán-Việt là Bồi / Bội / Bộ / Phẫu.",
        "members": ["陪", "培", "赔", "倍", "部", "剖"],
    },
    {
        "series_id": "series_gui_圭",
        "phonetic_stem": "圭",
        "stem_pinyin": "guī",
        "stem_han_viet": "Khuê",
        "stem_meaning_vi": "Thẻ ngọc cổ (2 chữ 土 chồng)",
        "sound_pattern_vi": "Họ 圭 giữ vần mở -a/-ia/-ie (guà/jiā/jiē/xié/wa); Hán-Việt là Quải / Giai / Nhai / Hài.",
        "members": ["挂", "佳", "街", "鞋", "哇"],
    },
    {
        "series_id": "series_jian_戋",
        "phonetic_stem": "戋",
        "stem_pinyin": "jiān",
        "stem_han_viet": "Tiên",
        "stem_meaning_vi": "Nhỏ bé, ít ỏi (phồn thể 戔)",
        "sound_pattern_vi": "Họ 戋 giữ nguyên vần mũi -ian/-an (qián/qiǎn/xiàn/jiàn/cán); Hán-Việt là Tiền / Thiển / Tuyến / Tiễn / Tàn.",
        "members": ["钱", "浅", "线", "践", "残"],
    },
    {
        "series_id": "series_dan_旦",
        "phonetic_stem": "旦",
        "stem_pinyin": "dàn",
        "stem_han_viet": "Đán",
        "stem_meaning_vi": "Bình minh, sáng sớm",
        "sound_pattern_vi": "Họ 旦 cực đều với đầu lưỡi d/t + vần -an (dàn/dān/dǎn/tǎn); Hán-Việt là Đãn / Đảm / Đởm / Thản.",
        "members": ["但", "担", "胆", "坦"],
    },
    {
        "series_id": "series_yang_昜",
        "phonetic_stem": "昜",
        "stem_pinyin": "yáng",
        "stem_han_viet": "Dương",
        "stem_meaning_vi": "Ánh sáng mặt trời bừng lên (giản thể viết 𠃓)",
        "sound_pattern_vi": "Họ 昜 (giản thể viết 𠃓) giữ nguyên vần -ang (yáng/tāng/chǎng/cháng/chàng); Hán-Việt là Dương / Thang / Trường / Tràng / Sướng.",
        "members": ["扬", "汤", "场", "肠", "畅"],
    },
    {
        "series_id": "series_sheng_生",
        "phonetic_stem": "生",
        "stem_pinyin": "shēng",
        "stem_han_viet": "Sinh",
        "stem_meaning_vi": "Sinh sôi, nảy mầm",
        "sound_pattern_vi": "Họ 生 giữ nguyên vần -eng/-ing (shēng/shèng/xīng/xìng); Hán-Việt là Sinh / Thắng / Tinh / Tính.",
        "members": ["牲", "胜", "星", "姓", "性"],
    },
    {
        "series_id": "series_you_由",
        "phonetic_stem": "由",
        "stem_pinyin": "yóu",
        "stem_han_viet": "Do",
        "stem_meaning_vi": "Do, bởi, nguồn gốc",
        "sound_pattern_vi": "Họ 由 giữ nguyên vần -ou/-iu (yóu/chōu/xiù/zhòu); Hán-Việt là Du / Bưu / Trừu / Tụ / Trụ.",
        "members": ["油", "邮", "抽", "袖", "宙"],
    },
    {
        "series_id": "series_fu_畐",
        "phonetic_stem": "畐",
        "stem_pinyin": "fú",
        "stem_han_viet": "Phúc",
        "stem_meaning_vi": "Bình rượu đầy ắp",
        "sound_pattern_vi": "Họ 畐 cực đều với nhóm môi f/b (fú/fù/bī); Hán-Việt là Phúc / Phú / Phó / Bức.",
        "members": ["福", "富", "副", "辐", "逼"],
    },
    {
        "series_id": "series_bai_白",
        "phonetic_stem": "白",
        "stem_pinyin": "bái",
        "stem_han_viet": "Bạch",
        "stem_meaning_vi": "Màu trắng, sáng rõ",
        "sound_pattern_vi": "Họ 白 giữ nguyên nhóm môi b/p (bǎi/pāi/pà/pò/bó); Hán-Việt là Bách / Phách / Phạ / Bách / Bạc.",
        "members": ["百", "拍", "怕", "迫", "泊"],
    },
    {
        "series_id": "series_gao_高",
        "phonetic_stem": "高",
        "stem_pinyin": "gāo",
        "stem_han_viet": "Cao",
        "stem_meaning_vi": "Cao lớn",
        "sound_pattern_vi": "Họ 高 giữ nguyên vần -ao với gốc lưỡi g/h/q (gāo/gǎo/háo/qiāo); Hán-Việt là Cao / Cảo / Hào / Xao.",
        "members": ["膏", "稿", "搞", "豪", "敲"],
    },
    {
        "series_id": "series_long_龙",
        "phonetic_stem": "龙",
        "stem_pinyin": "lóng",
        "stem_han_viet": "Long",
        "stem_meaning_vi": "Con rồng",
        "sound_pattern_vi": "Họ 龙 giữ nguyên vần -ong (lóng/lǒng/chǒng); Hán-Việt là Long / Lũng / Sủng.",
        "members": ["笼", "咙", "拢", "垄", "宠"],
    },
    {
        "series_id": "series_bu_不",
        "phonetic_stem": "不",
        "stem_pinyin": "bù",
        "stem_han_viet": "Bất",
        "stem_meaning_vi": "Không",
        "sound_pattern_vi": "Họ 不 chuyển nhẹ sang nhóm vần -ei/-uai (bēi/huài/huái); Hán-Việt là Bôi / Hoại / Hoài.",
        "members": ["杯", "坏", "怀"],
    },
    {
        "series_id": "series_yun_云",
        "phonetic_stem": "云",
        "stem_pinyin": "yún",
        "stem_han_viet": "Vân",
        "stem_meaning_vi": "Đám mây",
        "sound_pattern_vi": "Họ 云 giữ vần mũi -un (yùn/hún); Hán-Việt là Vận / Hồn / Uẩn.",
        "members": ["运", "魂", "酝"],
    },
    {
        "series_id": "series_wang_亡",
        "phonetic_stem": "亡",
        "stem_pinyin": "wáng",
        "stem_han_viet": "Vong",
        "stem_meaning_vi": "Mất đi, trốn chạy",
        "sound_pattern_vi": "Họ 亡 giữ chắc vần -ang với w/m (wàng/máng/máng); Hán-Việt là Vong / Vọng / Mang / Manh.",
        "members": ["忘", "望", "妄", "忙", "盲", "芒", "氓"],
    },
    {
        "series_id": "series_jie_介",
        "phonetic_stem": "介",
        "stem_pinyin": "jiè",
        "stem_han_viet": "Giới",
        "stem_meaning_vi": "Ở giữa, giới thiệu",
        "sound_pattern_vi": "Họ 介 giữ nhóm âm j/g (jiè/jiē/jià/gà); Hán-Việt là Giới / Giai / Giá.",
        "members": ["界", "阶", "价", "尬"],
    },
    {
        "series_id": "series_jian_兼",
        "phonetic_stem": "兼",
        "stem_pinyin": "jiān",
        "stem_han_viet": "Kiêm",
        "stem_meaning_vi": "Kiêm nhiệm, gộp cả hai",
        "sound_pattern_vi": "Họ 兼 giữ nguyên vần -ian/-uan (qiān/qiàn/xián/zhuàn); Hán-Việt là Khiêm / Khiếm / Hiềm / Trám.",
        "members": ["谦", "歉", "嫌", "赚"],
    },
    {
        "series_id": "series_gang_冈",
        "phonetic_stem": "冈",
        "stem_pinyin": "gāng",
        "stem_han_viet": "Cương",
        "stem_meaning_vi": "Sườn núi, gò đồi",
        "sound_pattern_vi": "Họ 冈 đọc gần như giống hệt nhau (gāng/gǎng); Hán-Việt cực đều: Cương / Cảng.",
        "members": ["刚", "钢", "纲", "岗"],
    },
    {
        "series_id": "series_bei_卑",
        "phonetic_stem": "卑",
        "stem_pinyin": "bēi",
        "stem_han_viet": "Ti",
        "stem_meaning_vi": "Thấp kém, khiêm nhường",
        "sound_pattern_vi": "Họ 卑 giữ nhóm môi b/p (bēi/pí/pái); Hán-Việt là Bi / Tỳ / Bài.",
        "members": ["碑", "啤", "脾", "牌"],
    },
    {
        "series_id": "series_bu_卜",
        "phonetic_stem": "卜",
        "stem_pinyin": "bǔ",
        "stem_han_viet": "Bốc",
        "stem_meaning_vi": "Bói toán",
        "sound_pattern_vi": "Họ 卜 giữ nhóm môi b/p/f + vần -u (bǔ/pǔ/pū/fù); Hán-Việt là Bổ / Phác / Phốc / Phó.",
        "members": ["补", "朴", "扑", "赴"],
    },
    # --- Đợt 3: Mở rộng ~75 họ thanh phù sạch (lọc bỏ chữ giả thanh phù) ---
    {
        "series_id": "series_bing_并",
        "phonetic_stem": "并",
        "stem_pinyin": "bìng",
        "stem_han_viet": "Tịnh",
        "stem_meaning_vi": "Gộp chung, song song",
        "sound_pattern_vi": "Họ 并 giữ nhóm môi b/p + vần -ing/-in (píng/pīn/bǐng); Hán-Việt thường gặp: Bình / Bính / Bỉnh.",
        "members": ["瓶", "拼", "屏", "饼"],
    },
    {
        "series_id": "series_zao_喿",
        "phonetic_stem": "喿",
        "stem_pinyin": "zào",
        "stem_han_viet": "Táo",
        "stem_meaning_vi": "Chim hót ồn ào trên cây",
        "sound_pattern_vi": "Họ 喿 cực kỳ đều: zǎo/zào/cāo; Hán-Việt: Tảo / Thao / Táo.",
        "members": ["澡", "操", "燥", "躁"],
    },
    {
        "series_id": "series_ji_及",
        "phonetic_stem": "及",
        "stem_pinyin": "jí",
        "stem_han_viet": "Cập",
        "stem_meaning_vi": "Kịp tới, đạt tới",
        "sound_pattern_vi": "Họ 及 giữ vần -i (jí/jī/xī); Hán-Việt: Cấp / Cực / Hấp.",
        "members": ["级", "极", "吸", "圾"],
    },
    {
        "series_id": "series_sou_叟",
        "phonetic_stem": "叟",
        "stem_pinyin": "sǒu",
        "stem_han_viet": "Tẩu",
        "stem_meaning_vi": "Ông lão",
        "sound_pattern_vi": "Họ 叟 giữ âm s/sh + vần -ou/-ao (sōu/sǎo/shòu); Hán-Việt: Sưu / Tẩu / Sấu.",
        "members": ["搜", "艘", "嫂", "瘦"],
    },
    {
        "series_id": "series_feng_夆",
        "phonetic_stem": "夆",
        "stem_pinyin": "féng",
        "stem_han_viet": "Phùng",
        "stem_meaning_vi": "Gặp gỡ, vươn lên",
        "sound_pattern_vi": "Họ 夆 giữ 100% âm fēng/féng; Hán-Việt đều đặn Phong / Phùng.",
        "members": ["峰", "锋", "蜂", "逢"],
    },
    {
        "series_id": "series_zong_宗",
        "phonetic_stem": "宗",
        "stem_pinyin": "zōng",
        "stem_han_viet": "Tông",
        "stem_meaning_vi": "Tổ tiên, dòng dõi",
        "sound_pattern_vi": "Họ 宗 đọc gần như giống hệt zōng (riêng 崇 biến âm nhẹ sang chóng); Hán-Việt: Tổng / Tung / Tông / Sùng.",
        "members": ["综", "踪", "棕", "崇"],
    },
    {
        "series_id": "series_fu_尃",
        "phonetic_stem": "尃",
        "stem_pinyin": "fū",
        "stem_han_viet": "Phu",
        "stem_meaning_vi": "Trải rộng",
        "sound_pattern_vi": "Họ 尃 giữ nhóm môi b/f (bó/fù); Hán-Việt: Bác / Phược.",
        "members": ["博", "搏", "膊", "缚"],
    },
    {
        "series_id": "series_you_尤",
        "phonetic_stem": "尤",
        "stem_pinyin": "yóu",
        "stem_han_viet": "Vưu",
        "stem_meaning_vi": "Nổi bật, lo lắng",
        "sound_pattern_vi": "Họ 尤 giữ yōu/yóu (riêng 扰 đọc rǎo theo biến âm r-); Hán-Việt: Ưu / Do / Nhiễu.",
        "members": ["优", "忧", "犹", "扰"],
    },
    {
        "series_id": "series_ju_巨",
        "phonetic_stem": "巨",
        "stem_pinyin": "jù",
        "stem_han_viet": "Cự",
        "stem_meaning_vi": "To lớn, cây thước vuông",
        "sound_pattern_vi": "Họ 巨 giữ jù/jǔ (riêng 柜 biến sang guì); Hán-Việt: Cự / Củ / Quỹ.",
        "members": ["拒", "距", "矩", "柜"],
    },
    {
        "series_id": "series_ji_己",
        "phonetic_stem": "己",
        "stem_pinyin": "jǐ",
        "stem_han_viet": "Kỷ",
        "stem_meaning_vi": "Bản thân",
        "sound_pattern_vi": "Họ 己 giữ nhóm j/q + vần -i (jì/qǐ); Hán-Việt: Ký / Khởi / Kỷ / Kỵ.",
        "members": ["记", "起", "纪", "忌"],
    },
    {
        "series_id": "series_bian_扁",
        "phonetic_stem": "扁",
        "stem_pinyin": "biǎn",
        "stem_han_viet": "Biển",
        "stem_meaning_vi": "Dẹt, tấm biển",
        "sound_pattern_vi": "Họ 扁 giữ nhóm b/p + vần -ian (biān/biàn/piān/piàn); Hán-Việt: Biến / Biên / Thiên / Phiến.",
        "members": ["遍", "编", "偏", "骗"],
    },
    {
        "series_id": "series_cai_才",
        "phonetic_stem": "才",
        "stem_pinyin": "cái",
        "stem_han_viet": "Tài",
        "stem_meaning_vi": "Tài năng, mầm cây mới nhú",
        "sound_pattern_vi": "Họ 才 giữ cái (và biến âm zài/cún); Hán-Việt: Tài / Tại / Tồn.",
        "members": ["材", "财", "在", "存"],
    },
    {
        "series_id": "series_zhan_斩",
        "phonetic_stem": "斩",
        "stem_pinyin": "zhǎn",
        "stem_han_viet": "Trảm",
        "stem_meaning_vi": "Chặt, chém",
        "sound_pattern_vi": "Họ 斩 giữ vần -an (jiàn/zàn/cán/zhǎn); Hán-Việt: Tiệm / Tạm / Tàm / Tiệm.",
        "members": ["渐", "暂", "惭", "崭"],
    },
    {
        "series_id": "series_xi_昔",
        "phonetic_stem": "昔",
        "stem_pinyin": "xī",
        "stem_han_viet": "Tích",
        "stem_meaning_vi": "Xưa cũ, từng lớp",
        "sound_pattern_vi": "Họ 昔 biến âm lịch sử sang c/j (cuò/cù/jiè); Hán-Việt: Thác / Thố / Tá.",
        "members": ["错", "醋", "借", "措"],
    },
    {
        "series_id": "series_ci_次",
        "phonetic_stem": "次",
        "stem_pinyin": "cì",
        "stem_han_viet": "Thứ",
        "stem_meaning_vi": "Lần lượt, thứ hai",
        "sound_pattern_vi": "Họ 次 cực đều zī/cí (âm đầu răng z/c + i); Hán-Việt: Tư / Từ.",
        "members": ["资", "姿", "咨", "瓷"],
    },
    {
        "series_id": "series_zhi_止",
        "phonetic_stem": "止",
        "stem_pinyin": "zhǐ",
        "stem_han_viet": "Chỉ",
        "stem_meaning_vi": "Bàn chân, dừng lại",
        "sound_pattern_vi": "Họ 止 giữ âm zhǐ/chǐ (kéo dài qua 扯 chě); Hán-Việt: Chỉ / Sỉ / Xả.",
        "members": ["址", "耻", "扯"],
    },
    {
        "series_id": "series_zheng_正",
        "phonetic_stem": "正",
        "stem_pinyin": "zhèng",
        "stem_han_viet": "Chính",
        "stem_meaning_vi": "Ngay thẳng, đúng đắn",
        "sound_pattern_vi": "Họ 正 đọc cực đều zhèng/zhěng/zhēng; Hán-Việt: Chứng / Chính / Chỉnh / Chinh.",
        "members": ["证", "政", "整", "症", "征"],
    },
    {
        "series_id": "series_deng_登",
        "phonetic_stem": "登",
        "stem_pinyin": "dēng",
        "stem_han_viet": "Đăng",
        "stem_meaning_vi": "Bước lên cao",
        "sound_pattern_vi": "Họ 登 giữ dēng/dèng và nhánh chéng; Hán-Việt: Trừng / Đặng / Chanh.",
        "members": ["瞪", "蹬", "澄", "橙"],
    },
    {
        "series_id": "series_jian_监",
        "phonetic_stem": "监",
        "stem_pinyin": "jiān",
        "stem_han_viet": "Giám",
        "stem_meaning_vi": "Soi xét, giám sát",
        "sound_pattern_vi": "Họ 监 mang hai nhánh cổ âm: lán/làn (Lam/Lạm) và gān (Dam); Hán-Việt: Lam / Lạm.",
        "members": ["蓝", "篮", "滥", "尴"],
    },
    {
        "series_id": "series_zhi_直",
        "phonetic_stem": "直",
        "stem_pinyin": "zhí",
        "stem_han_viet": "Trực",
        "stem_meaning_vi": "Ngay thẳng",
        "sound_pattern_vi": "Họ 直 đọc gần như giống hệt zhí/zhì; Hán-Việt: Trị / Thực / Trí.",
        "members": ["值", "植", "置", "殖"],
    },
    {
        "series_id": "series_xiang_相",
        "phonetic_stem": "相",
        "stem_pinyin": "xiāng",
        "stem_han_viet": "Tương",
        "stem_meaning_vi": "Quan sát lẫn nhau",
        "sound_pattern_vi": "Họ 相 đọc đều xiāng/xiǎng (riêng 霜 biến thành shuāng); Hán-Việt: Tưởng / Tương / Sương.",
        "members": ["想", "箱", "厢", "霜"],
    },
    {
        "series_id": "series_zhen_真",
        "phonetic_stem": "真",
        "stem_pinyin": "zhēn",
        "stem_han_viet": "Chân",
        "stem_meaning_vi": "Chân thật, đầy đủ",
        "sound_pattern_vi": "Họ 真 giữ zhèn/shèn và biến nhánh đầu lưỡi tián/diān; Hán-Việt: Trấn / Thận / Điền / Điên.",
        "members": ["镇", "慎", "填", "颠"],
    },
    {
        "series_id": "series_yu_禺",
        "phonetic_stem": "禺",
        "stem_pinyin": "yú",
        "stem_han_viet": "Ngu",
        "stem_meaning_vi": "Con khỉ cổ, góc",
        "sound_pattern_vi": "Họ 禺 giữ yù/yú/ǒu; Hán-Việt: Ngộ / Ngẫu / Ngu.",
        "members": ["遇", "偶", "愚", "寓"],
    },
    {
        "series_id": "series_gu_谷",
        "phonetic_stem": "谷",
        "stem_pinyin": "gǔ",
        "stem_han_viet": "Cốc",
        "stem_meaning_vi": "Thung lũng, khe nước",
        "sound_pattern_vi": "Họ 谷 giữ vần tròn môi -u/yù (sú/yù); Hán-Việt: Tục / Dục / Dụ.",
        "members": ["俗", "浴", "裕", "欲"],
    },
    {
        "series_id": "series_chen_辰",
        "phonetic_stem": "辰",
        "stem_pinyin": "chén",
        "stem_han_viet": "Thần",
        "stem_meaning_vi": "Canh giờ, rung động",
        "sound_pattern_vi": "Họ 辰 giữ âm đầu lưỡi cong chén/chún/zhèn; Hán-Việt: Thần / Thần / Chấn.",
        "members": ["晨", "唇", "震", "振"],
    },
    {
        "series_id": "series_cai_采",
        "phonetic_stem": "采",
        "stem_pinyin": "cǎi",
        "stem_han_viet": "Thái",
        "stem_meaning_vi": "Hái lượm, màu sắc",
        "sound_pattern_vi": "Họ 采 đọc 100% cùng cǎi/cài; Hán-Việt: Thái / Thải.",
        "members": ["菜", "彩", "睬", "踩"],
    },
    {
        "series_id": "series_men_门",
        "phonetic_stem": "门",
        "stem_pinyin": "mén",
        "stem_han_viet": "Môn",
        "stem_meaning_vi": "Cánh cửa",
        "sound_pattern_vi": "Họ 门 đọc cực đều mén/men/mèn (và nhánh wén/wèn); Hán-Việt: Môn / Muộn / Vấn / Văn.",
        "members": ["们", "问", "闻", "闷"],
    },
    {
        "series_id": "series_ma_麻",
        "phonetic_stem": "麻",
        "stem_pinyin": "má",
        "stem_han_viet": "Ma",
        "stem_meaning_vi": "Cây gai, tê mỏi",
        "sound_pattern_vi": "Họ 麻 đọc 100% âm môi m- (mó/ma); Hán-Việt: Ma.",
        "members": ["魔", "磨", "摩", "嘛"],
    },
    {
        "series_id": "series_you_䍃",
        "phonetic_stem": "䍃",
        "stem_pinyin": "yáo",
        "stem_han_viet": "Dao",
        "stem_meaning_vi": "Chum gốm, dao động",
        "sound_pattern_vi": "Họ 䍃 đọc 100% giống hệt yáo; Hán-Việt đều là Dao / Diêu.",
        "members": ["摇", "谣", "遥"],
    },
    {
        "series_id": "series_kao_丂",
        "phonetic_stem": "丂",
        "stem_pinyin": "kǎo",
        "stem_han_viet": "Khảo",
        "stem_meaning_vi": "Khí nghẽn uốn cong",
        "sound_pattern_vi": "Họ 丂 giữ nhóm gốc lưỡi k/q/h (kǎo/qiǎo/hào); Hán-Việt: Khảo / Xảo / Hiệu.",
        "members": ["考", "巧", "号"],
    },
    {
        "series_id": "series_yi_乙",
        "phonetic_stem": "乙",
        "stem_pinyin": "yǐ",
        "stem_han_viet": "Ất",
        "stem_meaning_vi": "Mầm cây cong, ngôi thứ hai",
        "sound_pattern_vi": "Họ 乙 đọc 100% yì; Hán-Việt: Ức / Nghệ.",
        "members": ["亿", "忆", "艺"],
    },
    {
        "series_id": "series_qi_乞",
        "phonetic_stem": "乞",
        "stem_pinyin": "qǐ",
        "stem_han_viet": "Khất",
        "stem_meaning_vi": "Xin, cầu khẩn",
        "sound_pattern_vi": "Họ 乞 đọc chī/qì/gē; Hán-Việt: Ngật / Cật.",
        "members": ["吃", "迄", "疙"],
    },
    {
        "series_id": "series_zheng_争",
        "phonetic_stem": "争",
        "stem_pinyin": "zhēng",
        "stem_han_viet": "Tranh",
        "stem_meaning_vi": "Giành giật, kéo co",
        "sound_pattern_vi": "Họ 争 giữ zhēng và nhánh jìng; Hán-Việt: Tĩnh / Tịnh / Tranh.",
        "members": ["净", "静", "睁"],
    },
    {
        "series_id": "series_jin_今",
        "phonetic_stem": "今",
        "stem_pinyin": "jīn",
        "stem_han_viet": "Kim",
        "stem_meaning_vi": "Bây giờ, ngậm trong miệng",
        "sound_pattern_vi": "Họ 今 giữ vần mũi cổ -n/-m (hán/tān/yín); Hán-Việt: Hàm / Tham / Ngâm.",
        "members": ["含", "贪", "吟"],
    },
    {
        "series_id": "series_cong_从",
        "phonetic_stem": "从",
        "stem_pinyin": "cóng",
        "stem_han_viet": "Tùng",
        "stem_meaning_vi": "Đi theo nhau",
        "sound_pattern_vi": "Họ 从 giữ nhóm âm răng c/z/s + -ong (cóng/zòng/sǒng); Hán-Việt: Tùng / Tung / Tủng.",
        "members": ["丛", "纵", "耸"],
    },
    {
        "series_id": "series_xian_先",
        "phonetic_stem": "先",
        "stem_pinyin": "xiān",
        "stem_han_viet": "Tiên",
        "stem_meaning_vi": "Đi trước",
        "sound_pattern_vi": "Họ 先 giữ phụ âm x- (xǐ/xuǎn/xiàn); Hán-Việt: Tẩy / Tuyển / Hiến.",
        "members": ["洗", "选", "宪"],
    },
    {
        "series_id": "series_gong_公",
        "phonetic_stem": "公",
        "stem_pinyin": "gōng",
        "stem_han_viet": "Công",
        "stem_meaning_vi": "Chung, công bằng",
        "sound_pattern_vi": "Họ 公 đọc rất đều sōng/sòng; Hán-Việt: Tùng / Tụng.",
        "members": ["松", "讼", "颂"],
    },
    {
        "series_id": "series_lan_兰",
        "phonetic_stem": "兰",
        "stem_pinyin": "lán",
        "stem_han_viet": "Lan",
        "stem_meaning_vi": "Hoa lan, chắn ngang",
        "sound_pattern_vi": "Họ 兰 đọc 100% cùng vần lán/làn; Hán-Việt: Lan / Lạn.",
        "members": ["栏", "拦", "烂"],
    },
    {
        "series_id": "series_zi_兹",
        "phonetic_stem": "兹",
        "stem_pinyin": "zī",
        "stem_han_viet": "Tư",
        "stem_meaning_vi": "Này, sinh sôi dồi dào",
        "sound_pattern_vi": "Họ 兹 đọc 100% zī/cí; Hán-Việt: Từ / Tư.",
        "members": ["磁", "慈", "滋"],
    },
    {
        "series_id": "series_jun_军",
        "phonetic_stem": "军",
        "stem_pinyin": "jūn",
        "stem_han_viet": "Quân",
        "stem_meaning_vi": "Quân đội, bao vây",
        "sound_pattern_vi": "Họ 军 chuyển sang nhóm h/y + -un/-ui (hún/yūn/huī); Hán-Việt: Hồn / Vựng / Huy.",
        "members": ["浑", "晕", "辉"],
    },
    {
        "series_id": "series_chu_出",
        "phonetic_stem": "出",
        "stem_pinyin": "chū",
        "stem_han_viet": "Xuất",
        "stem_meaning_vi": "Bước ra ngoài",
        "sound_pattern_vi": "Họ 出 giữ vần -u (chǔ/qū/zhuō); Hán-Việt: Sở / Khuất / Chuyết.",
        "members": ["础", "屈", "拙"],
    },
    {
        "series_id": "series_lie_列",
        "phonetic_stem": "列",
        "stem_pinyin": "liè",
        "stem_han_viet": "Liệt",
        "stem_meaning_vi": "Sắp hàng, tách ra",
        "sound_pattern_vi": "Họ 列 đọc 100% l- + -ie/-i (lì/liè); Hán-Việt: Lệ / Liệt.",
        "members": ["例", "烈", "裂"],
    },
    {
        "series_id": "series_ze_则",
        "phonetic_stem": "则",
        "stem_pinyin": "zé",
        "stem_han_viet": "Tắc",
        "stem_meaning_vi": "Quy tắc, khuôn mẫu",
        "sound_pattern_vi": "Họ 则 đọc 100% cè; Hán-Việt: Trắc / Xí.",
        "members": ["侧", "测", "厕"],
    },
    {
        "series_id": "series_qian_前",
        "phonetic_stem": "前",
        "stem_pinyin": "qián",
        "stem_han_viet": "Tiền",
        "stem_meaning_vi": "Phía trước",
        "sound_pattern_vi": "Họ 前 đọc đều jiān/jiǎn/jiàn; Hán-Việt: Tiễn / Tiến.",
        "members": ["剪", "箭", "煎"],
    },
    {
        "series_id": "series_gou_勾",
        "phonetic_stem": "勾",
        "stem_pinyin": "gōu",
        "stem_han_viet": "Câu",
        "stem_meaning_vi": "Móc câu, gạch nối",
        "sound_pattern_vi": "Họ 勾 đọc 100% gōu/gòu; Hán-Việt: Cấu / Câu.",
        "members": ["构", "购", "沟"],
    },
    {
        "series_id": "series_tao_匋",
        "phonetic_stem": "匋",
        "stem_pinyin": "táo",
        "stem_han_viet": "Đào",
        "stem_meaning_vi": "Nung gốm",
        "sound_pattern_vi": "Họ 匋 đọc 100% táo/tāo; Hán-Việt: Đào / Bồ.",
        "members": ["淘", "掏", "萄"],
    },
    {
        "series_id": "series_qu_区",
        "phonetic_stem": "区",
        "stem_pinyin": "qū",
        "stem_han_viet": "Khu",
        "stem_meaning_vi": "Khu vực",
        "sound_pattern_vi": "Họ 区 mang 2 âm đọc gốc qū và ōu/ǒu; Hán-Việt: Khu / Ẩu.",
        "members": ["驱", "殴", "呕"],
    },
    {
        "series_id": "series_zu_卒",
        "phonetic_stem": "卒",
        "stem_pinyin": "zú",
        "stem_han_viet": "Tốt",
        "stem_meaning_vi": "Lính, kết thúc",
        "sound_pattern_vi": "Họ 卒 đọc đều z/c/s + -ui (zuì/suì/cuì); Hán-Việt: Túy / Toái / Túy.",
        "members": ["醉", "碎", "粹"],
    },
    {
        "series_id": "series_dan_单",
        "phonetic_stem": "单",
        "stem_pinyin": "dān",
        "stem_han_viet": "Đơn",
        "stem_meaning_vi": "Đơn chiếc",
        "sound_pattern_vi": "Họ 单 giữ dàn/chǎn; Hán-Việt: Đạn / Xiển / Đạn.",
        "members": ["弹", "阐", "惮"],
    },
    {
        "series_id": "series_ang_卬",
        "phonetic_stem": "卬",
        "stem_pinyin": "áng",
        "stem_han_viet": "Ngang",
        "stem_meaning_vi": "Ngẩng đầu nhìn lên",
        "sound_pattern_vi": "Họ 卬 giữ vần mũi ngẩng/ức (áng/yíng/yì); Hán-Việt: Ngang / Nghênh / Ức.",
        "members": ["迎", "抑", "昂"],
    },
    {
        "series_id": "series_qu_去",
        "phonetic_stem": "去",
        "stem_pinyin": "qù",
        "stem_han_viet": "Khứ",
        "stem_meaning_vi": "Rời đi",
        "sound_pattern_vi": "Họ 去 giữ âm gốc lưỡi q/j/k (què/qiè/jié); Hán-Việt: Khước / Khiếp / Kiếp.",
        "members": ["却", "怯", "劫"],
    },
    {
        "series_id": "series_shu_叔",
        "phonetic_stem": "叔",
        "stem_pinyin": "shū",
        "stem_han_viet": "Thúc",
        "stem_meaning_vi": "Chú (em trai cha)",
        "sound_pattern_vi": "Họ 叔 chuyển qua dū/jì/jiāo (biến âm cổ); Hán-Việt: Đốc / Tịch / Tiêu.",
        "members": ["督", "寂", "椒"],
    },
    {
        "series_id": "series_ju_句",
        "phonetic_stem": "句",
        "stem_pinyin": "jù",
        "stem_han_viet": "Cú",
        "stem_meaning_vi": "Câu văn, cái móc câu",
        "sound_pattern_vi": "Họ 句 giữ 2 âm gốc jù (câu) và gōu (móc): jū/gǒu/gòu; Hán-Việt: Câu / Cẩu / Cấu.",
        "members": ["拘", "狗", "够"],
    },
    {
        "series_id": "series_zhao_召",
        "phonetic_stem": "召",
        "stem_pinyin": "zhào",
        "stem_han_viet": "Triệu",
        "stem_meaning_vi": "Gọi mời",
        "sound_pattern_vi": "Họ 召 giữ vần -ao (shào/zhǎo/chāo); Hán-Việt: Thiệu / Chiểu / Siêu.",
        "members": ["绍", "沼", "超"],
    },
    {
        "series_id": "series_si_司",
        "phonetic_stem": "司",
        "stem_pinyin": "sī",
        "stem_han_viet": "Tư",
        "stem_meaning_vi": "Cai quản, phụ trách",
        "sound_pattern_vi": "Họ 司 đọc 100% cùng c/s + -i (cí/sì/cì); Hán-Việt: Từ / Tự / Tứ.",
        "members": ["词", "饲", "伺"],
    },
    {
        "series_id": "series_ji_吉",
        "phonetic_stem": "吉",
        "stem_pinyin": "jí",
        "stem_han_viet": "Cát",
        "stem_meaning_vi": "Tốt lành",
        "sound_pattern_vi": "Họ 吉 đọc đều nhóm j- (jié/jú); Hán-Việt: Kết / Khiết / Quất.",
        "members": ["结", "洁", "桔"],
    },
    {
        "series_id": "series_tong_同",
        "phonetic_stem": "同",
        "stem_pinyin": "tóng",
        "stem_han_viet": "Đồng",
        "stem_meaning_vi": "Cùng nhau, giống nhau",
        "sound_pattern_vi": "Họ 同 giữ nhóm đầu lưỡi t/d + -ong (tóng/tǒng/dòng); Hán-Việt: Đồng / Đồng / Động.",
        "members": ["铜", "筒", "洞"],
    },
    {
        "series_id": "series_wu_吾",
        "phonetic_stem": "吾",
        "stem_pinyin": "wú",
        "stem_han_viet": "Ngô",
        "stem_meaning_vi": "Ta, tôi",
        "sound_pattern_vi": "Họ 吾 đọc đều wù/yǔ; Hán-Việt: Ngữ / Ngộ.",
        "members": ["语", "悟", "晤"],
    },
    {
        "series_id": "series_gao_告",
        "phonetic_stem": "告",
        "stem_pinyin": "gào",
        "stem_han_viet": "Cáo",
        "stem_meaning_vi": "Báo tin",
        "sound_pattern_vi": "Họ 告 giữ vần -ao/-u (kào/zào/kù); Hán-Việt: Kháo / Tạo / Khốc.",
        "members": ["靠", "造", "酷"],
    },
    {
        "series_id": "series_qi_奇",
        "phonetic_stem": "奇",
        "stem_pinyin": "qí",
        "stem_han_viet": "Kỳ",
        "stem_meaning_vi": "Lạ lùng",
        "sound_pattern_vi": "Họ 奇 đọc cực đều qí/yǐ/jì; Hán-Việt: Kỵ / Ỷ / Ký.",
        "members": ["骑", "椅", "寄"],
    },
    {
        "series_id": "series_shou_寿",
        "phonetic_stem": "寿",
        "stem_pinyin": "shòu",
        "stem_han_viet": "Thọ",
        "stem_meaning_vi": "Sống lâu",
        "sound_pattern_vi": "Họ 寿 giữ ch/zh + -ou/-u (chóu/zhù); Hán-Việt: Trù / Chú.",
        "members": ["筹", "畴", "铸"],
    },
    {
        "series_id": "series_tun_屯",
        "phonetic_stem": "屯",
        "stem_pinyin": "tún",
        "stem_han_viet": "Đồn",
        "stem_meaning_vi": "Tụ lại, nảy mầm",
        "sound_pattern_vi": "Họ 屯 giữ vần -un (dūn/dùn/chún); Hán-Việt: Tấn / Đốn / Thuần.",
        "members": ["吨", "顿", "纯"],
    },
    {
        "series_id": "series_fu_弗",
        "phonetic_stem": "弗",
        "stem_pinyin": "fú",
        "stem_han_viet": "Phất",
        "stem_meaning_vi": "Không, uốn chỉnh",
        "sound_pattern_vi": "Họ 弗 giữ 100% âm môi răng f- (fó/fèi); Hán-Việt: Phật / Phí / Phất.",
        "members": ["佛", "费", "沸"],
    },
    {
        "series_id": "series_di_弟",
        "phonetic_stem": "弟",
        "stem_pinyin": "dì",
        "stem_han_viet": "Đệ",
        "stem_meaning_vi": "Em trai, thứ tự",
        "sound_pattern_vi": "Họ 弟 giữ nhóm đầu lưỡi d/t + i (dì/tī/tì); Hán-Việt: Thê / Đệ / Thế.",
        "members": ["梯", "递", "涕"],
    },
    {
        "series_id": "series_ji_既",
        "phonetic_stem": "既",
        "stem_pinyin": "jì",
        "stem_han_viet": "Ký",
        "stem_meaning_vi": "Đã xong",
        "sound_pattern_vi": "Họ 既 giữ gốc lưỡi g/k + -ai (gài/kǎi); Hán-Việt đều là Khái.",
        "members": ["概", "慨", "溉"],
    },
    {
        "series_id": "series_yi_易",
        "phonetic_stem": "易",
        "stem_pinyin": "yì",
        "stem_han_viet": "Dịch",
        "stem_meaning_vi": "Thay đổi, dễ dàng",
        "sound_pattern_vi": "Họ 易 đọc rất đều tī/tì; Hán-Việt: Thích / Dịch.",
        "members": ["踢", "剔", "惕"],
    },
    {
        "series_id": "series_shi_是",
        "phonetic_stem": "是",
        "stem_pinyin": "shì",
        "stem_han_viet": "Thị",
        "stem_meaning_vi": "Đúng, thẳng",
        "sound_pattern_vi": "Họ 是 giữ tí/shi; Hán-Việt: Đề / Thi.",
        "members": ["提", "题", "匙"],
    },
    {
        "series_id": "series_cao_曹",
        "phonetic_stem": "曹",
        "stem_pinyin": "cáo",
        "stem_han_viet": "Tào",
        "stem_meaning_vi": "Nhóm, nha môn",
        "sound_pattern_vi": "Họ 曹 đọc 100% cùng vần cáo/zāo; Hán-Việt: Tào / Tao.",
        "members": ["嘈", "糟", "遭"],
    },
    {
        "series_id": "series_man_曼",
        "phonetic_stem": "曼",
        "stem_pinyin": "màn",
        "stem_han_viet": "Mạn",
        "stem_meaning_vi": "Kéo dài, mềm mại",
        "sound_pattern_vi": "Họ 曼 đọc 100% mãn/màn; Hán-Việt đều là Mạn / Man.",
        "members": ["慢", "漫", "馒"],
    },
    {
        "series_id": "series_wei_未",
        "phonetic_stem": "未",
        "stem_pinyin": "wèi",
        "stem_han_viet": "Vị",
        "stem_meaning_vi": "Chưa, cành lá um tùm",
        "sound_pattern_vi": "Họ 未 đọc 100% m- + -ei (mèi/wèi); Hán-Việt: Muội / Vị.",
        "members": ["妹", "味", "昧"],
    },
    {
        "series_id": "series_mo_末",
        "phonetic_stem": "末",
        "stem_pinyin": "mò",
        "stem_han_viet": "Mạt",
        "stem_meaning_vi": "Ngọn cây, phần cuối",
        "sound_pattern_vi": "Họ 末 giữ mǒ/mò và wà; Hán-Việt: Mạt / Mạt / Miệt.",
        "members": ["抹", "沫", "袜"],
    },
    {
        "series_id": "series_zhu_朱",
        "phonetic_stem": "朱",
        "stem_pinyin": "zhū",
        "stem_han_viet": "Chu",
        "stem_meaning_vi": "Màu đỏ son, lõi cây",
        "sound_pattern_vi": "Họ 朱 đọc đều zhū/shū; Hán-Việt: Châu / Chu / Thù.",
        "members": ["珠", "株", "殊"],
    },
    {
        "series_id": "series_guo_果",
        "phonetic_stem": "果",
        "stem_pinyin": "guǒ",
        "stem_han_viet": "Quả",
        "stem_meaning_vi": "Quả cây, kết quả",
        "sound_pattern_vi": "Họ 果 giữ gốc lưỡi g/k + -e/-uo (kè/kē/guǒ); Hán-Việt: Khóa / Khỏa / Quả.",
        "members": ["课", "棵", "裹"],
    },
    {
        "series_id": "series_mou_某",
        "phonetic_stem": "某",
        "stem_pinyin": "mǒu",
        "stem_han_viet": "Mỗ",
        "stem_meaning_vi": "Một người/vật nào đó",
        "sound_pattern_vi": "Họ 某 đọc 100% méi/móu; Hán-Việt: Mưu / Môi / Than.",
        "members": ["谋", "媒", "煤"],
    },
    {
        "series_id": "series_jian_柬",
        "phonetic_stem": "柬",
        "stem_pinyin": "jiǎn",
        "stem_han_viet": "Giản",
        "stem_meaning_vi": "Chọn lọc, thiệp",
        "sound_pattern_vi": "Họ 柬 đọc đều liàn/jiǎn; Hán-Việt: Luyện / Giản.",
        "members": ["练", "炼", "拣"],
    },
    {
        "series_id": "series_ci_此",
        "phonetic_stem": "此",
        "stem_pinyin": "cǐ",
        "stem_han_viet": "Thử",
        "stem_meaning_vi": "Này, đây",
        "sound_pattern_vi": "Họ 此 giữ âm răng/xì xiē/zǐ/chái; Hán-Việt: Ta / Tử / Sài.",
        "members": ["些", "紫", "柴"],
    },
    {
        "series_id": "series_bi_比",
        "phonetic_stem": "比",
        "stem_pinyin": "bǐ",
        "stem_han_viet": "Tỷ",
        "stem_meaning_vi": "So sánh",
        "sound_pattern_vi": "Họ 比 giữ nhóm âm môi b/p + i (pī/bì/pì); Hán-Việt: Phê / Tất / Thí.",
        "members": ["批", "毕", "屁"],
    },
    {
        "series_id": "series_di_氐",
        "phonetic_stem": "氐",
        "stem_pinyin": "dī",
        "stem_han_viet": "Đê",
        "stem_meaning_vi": "Gốc rễ, thấp xuống",
        "sound_pattern_vi": "Họ 氐 đọc 100% giống hệt dī/dǐ; Hán-Việt đều là Đê / Để / Đ抵.",
        "members": ["低", "底", "抵"],
    },
    {
        "series_id": "series_yan_炎",
        "phonetic_stem": "炎",
        "stem_pinyin": "yán",
        "stem_han_viet": "Viêm",
        "stem_meaning_vi": "Ngọn lửa bùng cháy",
        "sound_pattern_vi": "Họ 炎 biến sang đầu lưỡi t/d + -an (tán/dàn/tǎn); Hán-Việt: Đàm / Đạm / Thảm.",
        "members": ["谈", "淡", "毯"],
    },
    {
        "series_id": "series_ya_牙",
        "phonetic_stem": "牙",
        "stem_pinyin": "yá",
        "stem_han_viet": "Nha",
        "stem_meaning_vi": "Răng nanh, mầm",
        "sound_pattern_vi": "Họ 牙 đọc 100% ya/yà/yá; Hán-Việt: Nha / Nhạ / Nha.",
        "members": ["呀", "讶", "芽"],
    },
    {
        "series_id": "series_wang_王",
        "phonetic_stem": "王",
        "stem_pinyin": "wáng",
        "stem_han_viet": "Vương",
        "stem_meaning_vi": "Vua",
        "sound_pattern_vi": "Họ 王 giữ wǎng (và kuáng biến âm); Hán-Việt: Vãng / Cuồng / Uổng.",
        "members": ["往", "狂", "枉"],
    },
    {
        "series_id": "series_fu_甫",
        "phonetic_stem": "甫",
        "stem_pinyin": "fǔ",
        "stem_han_viet": "Phủ",
        "stem_meaning_vi": "Mới bắt đầu, vườn rộng",
        "sound_pattern_vi": "Họ 甫 giữ nhóm môi f/p/b + -u (fǔ/pù/bǔ); Hán-Việt: Phụ / Phố / Bộ.",
        "members": ["辅", "铺", "捕"],
    },
    {
        "series_id": "series_piao_票",
        "phonetic_stem": "票",
        "stem_pinyin": "piào",
        "stem_han_viet": "Phiếu",
        "stem_meaning_vi": "Tờ phiếu, bay phất phới",
        "sound_pattern_vi": "Họ 票 giữ 100% nhóm môi p/b + -iao (piāo/piào/biāo); Hán-Việt: Phiêu / Tiêu.",
        "members": ["飘", "漂", "标"],
    },
    {
        "series_id": "series_li_立",
        "phonetic_stem": "立",
        "stem_pinyin": "lì",
        "stem_han_viet": "Lập",
        "stem_meaning_vi": "Đứng thẳng",
        "sound_pattern_vi": "Họ 立 đọc 100% âm l- (lā/lì); Hán-Việt: Lạp / Lập.",
        "members": ["拉", "粒", "垃"],
    },
    {
        "series_id": "series_hu_胡",
        "phonetic_stem": "胡",
        "stem_pinyin": "hú",
        "stem_han_viet": "Hồ",
        "stem_meaning_vi": "Râu cằm, hồ nước",
        "sound_pattern_vi": "Họ 胡 đọc 100% giống hệt hú; Hán-Việt đều là Hồ.",
        "members": ["湖", "糊", "蝴"],
    },
    {
        "series_id": "series_xiang_襄",
        "phonetic_stem": "襄",
        "stem_pinyin": "xiāng",
        "stem_han_viet": "Tương",
        "stem_meaning_vi": "Giúp đỡ, mở áo cày",
        "sound_pattern_vi": "Họ 襄 giữ x- chuyển r- + vần -ang (xiāng/rǎng); Hán-Việt: Nhương / Nhưỡng.",
        "members": ["镶", "嚷", "壤"],
    },
    {
        "series_id": "series_bei_贝",
        "phonetic_stem": "贝",
        "stem_pinyin": "bèi",
        "stem_han_viet": "Bối",
        "stem_meaning_vi": "Vỏ sò tiền tệ",
        "sound_pattern_vi": "Họ 贝 giữ bài/bèi (riêng 贼 biến âm zéi); Hán-Việt: Bại / Bối / Tặc.",
        "members": ["败", "狈", "贼"],
    },
    {
        "series_id": "series_li_里",
        "phonetic_stem": "里",
        "stem_pinyin": "lǐ",
        "stem_han_viet": "Lý",
        "stem_meaning_vi": "Làng xóm, bên trong",
        "sound_pattern_vi": "Họ 里 giữ lǐ/lí (riêng 埋 đọc mái); Hán-Việt: Lý / Mai / Ly.",
        "members": ["理", "厘", "埋"],
    },
    {
        "series_id": "series_zhang_长",
        "phonetic_stem": "长",
        "stem_pinyin": "zhǎng",
        "stem_han_viet": "Trưởng",
        "stem_meaning_vi": "Dài, lớn lên",
        "sound_pattern_vi": "Họ 长 đọc 100% zhāng/zhàng; Hán-Việt đều là Trương / Trướng.",
        "members": ["张", "账", "帐"],
    },
    {
        "series_id": "series_wei_韦",
        "phonetic_stem": "韦",
        "stem_pinyin": "wéi",
        "stem_han_viet": "Vi",
        "stem_meaning_vi": "Bao quanh, da mềm",
        "sound_pattern_vi": "Họ 韦 đọc 100% wéi/wěi; Hán-Việt đều là Vi / Vĩ.",
        "members": ["围", "伟", "违"],
    },
    {
        "series_id": "series_tu_土",
        "phonetic_stem": "土",
        "stem_pinyin": "tǔ",
        "stem_han_viet": "Thổ",
        "stem_meaning_vi": "Đất đai",
        "sound_pattern_vi": "Họ 土 giữ nhóm đầu lưỡi d/t + -u (tǔ/dù); Hán-Việt: Thổ / Đỗ.",
        "members": ["吐", "杜", "肚"],
    },
    {
        "series_id": "series_ba_八",
        "phonetic_stem": "八",
        "stem_pinyin": "bā",
        "stem_han_viet": "Bát",
        "stem_meaning_vi": "Số tám, chia tách",
        "sound_pattern_vi": "Họ 八 đọc 100% bā/pā; Hán-Việt: Bát / Ba.",
        "members": ["叭", "扒", "趴"],
    },
    {
        "series_id": "series_jiu_九",
        "phonetic_stem": "九",
        "stem_pinyin": "jiǔ",
        "stem_han_viet": "Cửu",
        "stem_meaning_vi": "Số chín",
        "sound_pattern_vi": "Họ 九 giữ nhóm g/j/ch + -iu/-ui (jiū/guǐ/chóu); Hán-Việt: Cứu / Quỹ / Cừu.",
        "members": ["究", "轨", "仇"],
    },
    {
        "series_id": "series_lu_录",
        "phonetic_stem": "录",
        "stem_pinyin": "lù",
        "stem_han_viet": "Lục",
        "stem_meaning_vi": "Ghi chép, khắc",
        "sound_pattern_vi": "Họ 录 giữ lù/lǜ (riêng 剥 giữ gốc bó); Hán-Việt: Lục / Lục / Bác.",
        "members": ["绿", "碌", "剥"],
    },
    {
        "series_id": "series_zhi_执",
        "phonetic_stem": "执",
        "stem_pinyin": "zhí",
        "stem_han_viet": "Chấp",
        "stem_meaning_vi": "Nắm giữ (cổ âm *-p)",
        "sound_pattern_vi": "Họ 执/埶 giữ biến âm lịch sử nhiệt/thế/điệm; Hán-Việt: Nhiệt / Thế / Điệm.",
        "members": ["热", "势", "垫"],
    },
    {
        "series_id": "series_yi_弋",
        "phonetic_stem": "弋",
        "stem_pinyin": "yì",
        "stem_han_viet": "Dặc",
        "stem_meaning_vi": "Cọc gỗ đánh dấu, mũi tên có dây (cổ âm *lək)",
        "sound_pattern_vi": "Họ 弋 tách hai nhánh đều đặn từ cổ âm *lək: nhánh sh- (式/试 shì · Thức/Thí) và nhánh d- (代/贷/袋 dài · Đại). Lưu ý trong 式 thì 弋 là thanh phù, 工 chỉ là nghĩa phù.",
        "members": ["式", "试", "代", "贷", "袋"],
    },
]

# Confirmed non-phonetic coincidences (Hội ý / Tượng hình / simplified graphic coincidences)
# intentionally excluded from phonetic series to preserve academic integrity (Rule 02):
# - 羊: 差 (Hội ý), 盖 (giản từ 蓋), 善 (Hội ý), 鲜 (Hội ý 鱼+羊)
# - 巴: 色 (Hội ý 𠂊+卩), 肥 (Hội ý ⺼+卩)
# - 工: 毁 (giản từ 毀, 臼+土+殳)
# - 中: 虫 (Tượng hình), 遣 (thanh phù 𠂤/贵 cổ)
# - 马: 闯 (Hội ý 门+马)
# - 方: 愣 (biến thể 楞, thanh phù 棱)
# - 分: 掰 (Hội ý 手+分+手)
# - 且: 县 (giản từ 縣)
# - 合: 拿 (Hội ý 合+手)
NON_PHONETIC_COINCIDENCES: Dict[str, tuple[str, ...]] = {
    "羊": ("差", "盖", "善", "鲜"),
    "巴": ("色", "肥"),
    "工": ("毁",),
    "中": ("虫", "遣"),
    "马": ("闯",),
    "方": ("愣",),
    "分": ("掰",),
    "且": ("县",),
    "合": ("拿",),
}

# Academic notes for special members (2nd-order phonetic chain or simplified variant)
MEMBER_NOTE_VI: Dict[str, str] = {
    "拖": "Biến thể giản hóa từ thanh phù gốc 它 (tuō), viết gần giống 也",
    "做": "Thanh phù bậc 2 qua chuỗi 古 (gǔ) → 故 (gù) → 做 (zuò)",
    "猜": "Biến âm lịch sử từ cổ âm *tsʰ- của họ 青 — xem cầu nối Hán-Việt Sai",
    "退": "Biến âm lịch sử từ họ 艮 — giữ vần -oái (Thoái) trong Hán-Việt",
    "秤": "Biến âm lịch sử từ họ 平 — Hán-Việt Xứng",
    "验": "Chữ giản thể 验 thuộc họ 佥 (马 bên trái là nghĩa phù ngựa)",
    "经": "Chữ giản thể dùng 圣 thay cho thanh phù cổ 巠 (jīng), không phải họ 工",
    "轻": "Chữ giản thể dùng 圣 thay cho thanh phù cổ 巠 (jīng), không phải họ 工",
    "径": "Chữ giản thể dùng 圣 thay cho thanh phù cổ 巠 (jīng), không phải họ 工",
    "氢": "Chữ giản thể dùng 𢀖 thay cho thanh phù cổ 巠 (jīng), không phải họ 工",
    "着": "Tách từ 著 thời Đường–Tống, gốc thanh phù 者 (không phải họ 羊)",
    "式": "Thanh phù gốc là 弋 (yì), còn 工 là nghĩa phù công việc/khuôn mẫu (không phải họ 工)",
}

# Variant equivalence for matching IDS components cleanly
COMPONENT_VARIANTS: Dict[str, set[str]] = {
    "氵": {"氵", "水", "⺡"},
    "水": {"氵", "水", "⺡"},
    "扌": {"扌", "手", "⺘"},
    "手": {"扌", "手", "⺘"},
    "讠": {"讠", "言"},
    "言": {"讠", "言"},
    "忄": {"忄", "心", "⺗"},
    "心": {"忄", "心", "⺗"},
    "纟": {"纟", "糸", "糹"},
    "糸": {"纟", "糸", "糹"},
    "钅": {"钅", "金"},
    "金": {"钅", "金"},
    "饣": {"饣", "食", "飠"},
    "食": {"饣", "食", "飠"},
    "亻": {"亻", "人"},
    "人": {"亻", "人"},
    "足": {"足", "⻊"},
    "⻊": {"足", "⻊"},
    "月": {"月", "⺼", "肉"},
    "⺼": {"月", "⺼", "肉"},
    "竹": {"竹", "⺮"},
    "⺮": {"竹", "⺮"},
    "艹": {"艹", "艸"},
    "刂": {"刂", "刀"},
    "刀": {"刂", "刀"},
    "灬": {"灬", "火", "⺣"},
    "火": {"灬", "火", "⺣"},
    "辶": {"辶", "⻌", "辵"},
    "阝": {"阝", "⻖", "⻏", "阜", "邑"},
    "犭": {"犭", "犬"},
    "礻": {"礻", "示"},
    "衤": {"衤", "衣"},
    "王": {"王", "玉"},
    "网": {"网", "罒", "⺲"},
    "罒": {"网", "罒", "⺲"},
    "攵": {"攵", "攴"},
    "巠": {"巠", "圣", "𢀖"},
    "丬": {"丬", "爿", "将"},
    "昜": {"昜", "𠃓", "易"},
    "戋": {"戋", "戔"},
    "佥": {"佥", "僉"},
    "只": {"只", "戠"},
    "耂": {"耂", "老"},
    "尤": {"尤", "尢"},
    "尃": {"尃", "甫"},
    "斩": {"斩", "車", "车"},
    "监": {"监", "監"},
    "录": {"录", "彔"},
    "执": {"执", "埶"},
    "西": {"西", "覀"},
    "弋": {"弋", "式", "代"},
}

IDS_BINARY_OPS = {"⿰", "⿱", "⿴", "⿵", "⿶", "⿷", "⿸", "⿹", "⿺", "⿻"}
IDS_TERNARY_OPS = {"⿲", "⿳"}
ENCLOSING_OPS = {"⿴", "⿵", "⿶", "⿷", "⿸", "⿹", "⿺"}

POSITION_LABEL_VI: Dict[str, str] = {
    "left": "bên trái",
    "right": "bên phải",
    "top": "bên trên",
    "bottom": "bên dưới",
    "enclosing": "bao quanh",
    "inside": "bên trong",
    "mixed": "kết hợp",
}

_PINYIN_TONE_STRIP: Dict[str, str] = {
    "ā": "a", "á": "a", "ǎ": "a", "à": "a",
    "ē": "e", "é": "e", "ě": "e", "è": "e",
    "ī": "i", "í": "i", "ǐ": "i", "ì": "i",
    "ō": "o", "ó": "o", "ǒ": "o", "ò": "o",
    "ū": "u", "ú": "u", "ǔ": "u", "ù": "u",
    "ǖ": "ü", "ǘ": "ü", "ǚ": "ü", "ǜ": "ü",
}

_INITIALS_LIST = (
    "zh", "ch", "sh",
    "b", "p", "m", "f", "d", "t", "n", "l",
    "g", "k", "h", "j", "q", "x", "r", "z", "c", "s", "y", "w",
)

_CONSONANT_GROUPS = (
    {"b", "p", "m", "f"},
    {"d", "t", "n", "l"},
    {"g", "k", "h", ""},
    {"j", "q", "x", "z", "c", "s", "zh", "ch", "sh"},
)


def _strip_tones(py: str) -> str:
    return "".join(_PINYIN_TONE_STRIP.get(c, c) for c in nfc(py.strip().lower()))


def _split_initial_final(base: str) -> Tuple[str, str]:
    for ini in _INITIALS_LIST:
        if base.startswith(ini) and len(base) > len(ini):
            return ini, base[len(ini):]
    return "", base


def _vowel_core(final: str) -> str:
    f = final.lstrip("iuü")
    return f or final


def compute_sound_similarity(member_py: str, stem_py: str) -> str:
    m = nfc(member_py.strip().lower())
    s = nfc(stem_py.strip().lower())
    if not m or not s:
        return "drifted"
    if m == s:
        return "exact"
    m_base = _strip_tones(m)
    s_base = _strip_tones(s)
    if m_base == s_base:
        return "tone_diff"

    m_ini, m_fin = _split_initial_final(m_base)
    s_ini, s_fin = _split_initial_final(s_base)
    if m_fin == s_fin or _vowel_core(m_fin) == _vowel_core(s_fin):
        return "near_sound"
    if m_ini and m_ini == s_ini:
        return "near_sound"
    for grp in _CONSONANT_GROUPS:
        if m_ini in grp and s_ini in grp and (m_fin[-1:] == s_fin[-1:] or m_fin[:1] == s_fin[:1]):
            return "near_sound"
    return "drifted"


def _parse_ids_children(ids_str: str) -> Tuple[str, List[str]]:
    """Split a top-level IDS expression into (operator, [child_substrings])."""
    if not ids_str:
        return "", []
    op = ids_str[0]
    if op not in IDS_BINARY_OPS and op not in IDS_TERNARY_OPS:
        return "", [ids_str]
    arity = 3 if op in IDS_TERNARY_OPS else 2

    def _consume(pos: int) -> Tuple[str, int]:
        if pos >= len(ids_str):
            return "", pos
        ch = ids_str[pos]
        if ch in IDS_BINARY_OPS:
            c1, p1 = _consume(pos + 1)
            c2, p2 = _consume(p1)
            return ch + c1 + c2, p2
        if ch in IDS_TERNARY_OPS:
            c1, p1 = _consume(pos + 1)
            c2, p2 = _consume(p1)
            c3, p3 = _consume(p2)
            return ch + c1 + c2 + c3, p3
        return ch, pos + 1

    children: List[str] = []
    cur = 1
    for _ in range(arity):
        sub, cur = _consume(cur)
        if sub:
            children.append(sub)
    return op, children


def _subtree_has(subtree: str, symbol: str) -> bool:
    variants = COMPONENT_VARIANTS.get(symbol, {symbol})
    return any(v in subtree for v in variants)


def compute_positions(ids_str: str, sem_rad: str, phon_stem: str) -> Tuple[str, str]:
    """Return (semantic_position, phonetic_position) from IDS layout."""
    op, children = _parse_ids_children(ids_str)
    if op == "⿰" and len(children) == 2:
        left, right = children
        sem_l, sem_r = _subtree_has(left, sem_rad), _subtree_has(right, sem_rad)
        ph_l, ph_r = _subtree_has(left, phon_stem), _subtree_has(right, phon_stem)
        if sem_l and not sem_r:
            return "left", "right"
        if sem_r and not sem_l:
            return "right", "left"
        if ph_r and not ph_l:
            return "left", "right"
        if ph_l and not ph_r:
            return "right", "left"
        return "left", "right"

    if op == "⿱" and len(children) == 2:
        top, bottom = children
        sem_t, sem_b = _subtree_has(top, sem_rad), _subtree_has(bottom, sem_rad)
        ph_t, ph_b = _subtree_has(top, phon_stem), _subtree_has(bottom, phon_stem)
        if sem_t and not sem_b:
            return "top", "bottom"
        if sem_b and not sem_t:
            return "bottom", "top"
        if ph_b and not ph_t:
            return "top", "bottom"
        if ph_t and not ph_b:
            return "bottom", "top"
        return "top", "bottom"

    if op in ENCLOSING_OPS and len(children) == 2:
        outer, inner = children
        sem_o, sem_i = _subtree_has(outer, sem_rad), _subtree_has(inner, sem_rad)
        ph_o, ph_i = _subtree_has(outer, phon_stem), _subtree_has(inner, phon_stem)
        if sem_o and not sem_i:
            return "enclosing", "inside"
        if sem_i and not sem_o:
            return "inside", "enclosing"
        if ph_i and not ph_o:
            return "enclosing", "inside"
        if ph_o and not ph_i:
            return "inside", "enclosing"
        return "enclosing", "inside"

    if op == "⿲" and len(children) == 3:
        if _subtree_has(children[0], sem_rad):
            return "left", "right"
        if _subtree_has(children[2], sem_rad):
            return "right", "left"
    if op == "⿳" and len(children) == 3:
        if _subtree_has(children[0], sem_rad):
            return "top", "bottom"
        if _subtree_has(children[2], sem_rad):
            return "bottom", "top"
    return "mixed", "mixed"


def build_semantic_role_vi(
    sem_rad: str,
    sem_hint: str,
    sem_pos: str,
    phon_stem: str,
    stem_pinyin: str,
    phon_pos: str,
) -> str:
    pos_s = POSITION_LABEL_VI.get(sem_pos, "kết hợp")
    pos_p = POSITION_LABEL_VI.get(phon_pos, "kết hợp")
    extra_trap = ""
    if sem_rad == "阝" and sem_pos == "left":
        extra_trap = " (阜 — đồi đất)"
    elif sem_rad == "阝" and sem_pos == "right":
        extra_trap = " (邑 — thành ấp)"
    elif sem_rad == "月" and sem_pos == "left":
        extra_trap = " (肉 — cơ thể)"
    elif sem_pos == "right":
        extra_trap = " (đảo chiều: âm nằm trái)"
    return nfc(f"{sem_rad} đứng {pos_s}{extra_trap} → {sem_hint}; {phon_stem} {pos_p} gợi âm {stem_pinyin}")


def normalize_semantic_symbol(sym: str) -> str:
    mapping = {"⺼": "月", "⺮": "竹", "⻊": "足", "⺡": "氵", "⺣": "灬", "⻌": "辶"}
    return mapping.get(sym, sym)


def load_corpus() -> Dict[str, Tuple[int, Dict[str, Any]]]:
    corpus: Dict[str, Tuple[int, Dict[str, Any]]] = {}
    patterns = [
        (1, "hanzi_chunk_*.json"),
        (2, "boost_vocab_chunk_*.json"),
        (3, "wave3_chunk_*.json"),
        (4, "wave4_chunk_*.json"),
    ]
    for wave, pat in patterns:
        for path in sorted(DATA_DIR.glob(pat)):
            payload = json.loads(path.read_text(encoding="utf-8"))
            for entry in payload.get("entries", []):
                ch = entry.get("char", "")
                if ch and ch not in corpus:
                    corpus[ch] = (wave, entry)
    return corpus


def load_mmah() -> Dict[str, Dict[str, Any]]:
    mmah: Dict[str, Dict[str, Any]] = {}
    if not MMAH_DICT.exists():
        return mmah
    for line in MMAH_DICT.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        item = json.loads(line)
        ch = item.get("character")
        if ch:
            mmah[ch] = item
    return mmah


def extract_member_fields(
    ch: str,
    wave: int,
    entry: Dict[str, Any],
    mmah: Dict[str, Dict[str, Any]],
    phon_stem: str,
    stem_pinyin: str,
) -> Dict[str, Any]:
    if wave == 1:
        pron = entry.get("pronunciation") or {}
        pinyin = str(pron.get("pinyin") or "")
        han_viet = str(pron.get("han_viet") or "")
        meaning_vi = str(entry.get("meaning_vi_short") or "")
        hsk_level = int(entry.get("hsk_level") or 1)
        ids_str = str((entry.get("structure") or {}).get("ids") or "")
    else:
        pinyin = str(entry.get("pinyin") or "")
        han_viet = str(entry.get("han_viet") or "")
        meaning_vi = str(entry.get("meaning_vi") or entry.get("meaning_vi_short") or "")
        hsk_level = int(entry.get("hsk_level") or (2 if wave == 2 else (4 if wave == 3 else 5)))
        ids_str = str(entry.get("ids") or "")

    mm = mmah.get(ch, {})
    if not ids_str or "？" in ids_str:
        mm_dec = str(mm.get("decomposition") or "")
        if mm_dec and "？" not in mm_dec:
            ids_str = mm_dec
    if not ids_str:
        ids_str = ch

    if ch in SEMANTIC_OVERRIDE:
        sem_rad, sem_hint = SEMANTIC_OVERRIDE[ch]
    else:
        et = mm.get("etymology") or {}
        sem_rad = str(
            entry.get("semantic_part")
            or et.get("semantic")
            or entry.get("radical")
            or mm.get("radical")
            or "—"
        )
        sem_rad = normalize_semantic_symbol(sem_rad)
        sem_hint = SEMANTIC_HINT_VI.get(sem_rad, f"Nghĩa phù {sem_rad}")

    sem_rad = normalize_semantic_symbol(sem_rad)
    sem_pos, phon_pos = compute_positions(ids_str, sem_rad, phon_stem)
    similarity = compute_sound_similarity(pinyin, stem_pinyin)
    sem_role_vi = build_semantic_role_vi(sem_rad, sem_hint, sem_pos, phon_stem, stem_pinyin, phon_pos)

    out: Dict[str, Any] = {
        "char": nfc(ch),
        "pinyin": nfc(pinyin),
        "han_viet": nfc(han_viet),
        "meaning_vi": nfc(meaning_vi),
        "semantic_radical": nfc(sem_rad),
        "semantic_hint_vi": nfc(sem_hint),
        "semantic_role_vi": sem_role_vi,
        "ids_layout": nfc(ids_str),
        "semantic_position": sem_pos,
        "phonetic_position": phon_pos,
        "sound_similarity": similarity,
        "wave": wave,
        "hsk_level": hsk_level,
    }
    if ch in MEMBER_NOTE_VI:
        out["note_vi"] = nfc(MEMBER_NOTE_VI[ch])
    return out


def sync_chunks_single_source_of_truth(
    member_truth: Dict[str, Tuple[str, str, str]],
) -> int:
    """Sync phonetic_part, semantic_part, and phonetic_series_id across Wave 2-4 chunks.

    member_truth maps char -> (phonetic_stem, semantic_radical, series_id).
    Also normalizes Unicode semantic_part variants (⺼->月, ⺮->竹, ⻊->足) across chunks.
    """
    updated_entries = 0
    chunk_dirs = [
        DATA_DIR,
        ROOT / "data" / "curated" / "boost",
        ROOT / "data" / "curated" / "expansion",
    ]
    patterns = ("boost_vocab_chunk_*.json", "wave3_chunk_*.json", "wave4_chunk_*.json")

    for cdir in chunk_dirs:
        if not cdir.exists():
            continue
        for pat in patterns:
            for path in sorted(cdir.glob(pat)):
                payload = json.loads(path.read_text(encoding="utf-8"))
                changed = False
                for entry in payload.get("entries", []):
                    ch = entry.get("char", "")
                    if not ch:
                        continue
                    # Normalize existing semantic_part Unicode variants
                    cur_sem = entry.get("semantic_part")
                    if isinstance(cur_sem, str):
                        norm_sem = normalize_semantic_symbol(cur_sem)
                        if norm_sem != cur_sem:
                            entry["semantic_part"] = norm_sem
                            changed = True

                    if ch in member_truth:
                        stem, sem_rad, sid = member_truth[ch]
                        if entry.get("phonetic_part") != stem:
                            entry["phonetic_part"] = stem
                            changed = True
                        if sem_rad and sem_rad != "—" and entry.get("semantic_part") != sem_rad:
                            entry["semantic_part"] = sem_rad
                            changed = True
                        if entry.get("phonetic_series_id") != sid:
                            entry["phonetic_series_id"] = sid
                            changed = True
                        if changed:
                            updated_entries += 1

                if changed:
                    text = nfc(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
                    raw = text.encode("utf-8")
                    if len(raw) > MAX_BYTES:
                        text = nfc(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
                        raw = text.encode("utf-8")
                    if len(raw) > MAX_BYTES:
                        raise ValueError(f"Synced chunk exceeds 400 KB: {path} ({len(raw)} B)")
                    path.write_bytes(raw)
    return updated_entries


def main() -> int:
    corpus = load_corpus()
    mmah = load_mmah()

    series_out: List[Dict[str, Any]] = []
    seen_chars: set[str] = set()
    member_truth: Dict[str, Tuple[str, str, str]] = {}
    wave_counts = {1: 0, 2: 0, 3: 0, 4: 0}
    sim_totals = {"exact": 0, "tone_diff": 0, "near_sound": 0, "drifted": 0}

    for spec in CURATED_SERIES:
        members_out: List[Dict[str, Any]] = []
        sim_counts = {"exact": 0, "tone_diff": 0, "near_sound": 0, "drifted": 0}
        for ch in spec["members"]:
            if ch in seen_chars:
                print(f"[WARN] Skipping duplicate member {ch} in {spec['series_id']}", file=sys.stderr)
                continue
            if ch not in corpus:
                print(f"[WARN] Missing from 2,500-char corpus: {ch} (in {spec['series_id']})", file=sys.stderr)
                continue
            wave, entry = corpus[ch]
            member = extract_member_fields(
                ch, wave, entry, mmah, spec["phonetic_stem"], spec["stem_pinyin"]
            )
            members_out.append(member)
            seen_chars.add(ch)
            wave_counts[wave] += 1
            sim = member["sound_similarity"]
            sim_counts[sim] = sim_counts.get(sim, 0) + 1
            sim_totals[sim] = sim_totals.get(sim, 0) + 1
            member_truth[ch] = (
                nfc(spec["phonetic_stem"]),
                member["semantic_radical"],
                nfc(spec["series_id"]),
            )

        if not members_out:
            continue

        # Sort members by wave, then hsk_level, then pinyin
        members_out.sort(key=lambda m: (m["wave"], m["hsk_level"], m["pinyin"]))
        hsk_min = min(m["hsk_level"] for m in members_out)
        hsk_max = max(m["hsk_level"] for m in members_out)
        easy_count = sim_counts["exact"] + sim_counts["tone_diff"]

        series_out.append(
            {
                "series_id": nfc(spec["series_id"]),
                "phonetic_stem": nfc(spec["phonetic_stem"]),
                "stem_pinyin": nfc(spec["stem_pinyin"]),
                "stem_han_viet": nfc(spec["stem_han_viet"]),
                "stem_meaning_vi": nfc(spec["stem_meaning_vi"]),
                "sound_pattern_vi": nfc(spec["sound_pattern_vi"]),
                "hsk_min": hsk_min,
                "hsk_max": hsk_max,
                "easy_count": easy_count,
                "similarity_counts": sim_counts,
                "members": members_out,
            }
        )

    def _write_json_strict(path: Path, obj: Dict[str, Any]) -> int:
        encoded = nfc(json.dumps(obj, ensure_ascii=False, indent=2) + "\n")
        encoded_bytes = encoded.encode("utf-8")
        if len(encoded_bytes) > MAX_BYTES:
            encoded = nfc(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n")
            encoded_bytes = encoded.encode("utf-8")
        if len(encoded_bytes) > MAX_BYTES:
            raise ValueError(f"Output exceeds 400 KB: {path} ({len(encoded_bytes)} bytes)")
        path.write_bytes(encoded_bytes)
        return len(encoded_bytes)

    # Sort families so lowest-HSK & largest families load first in Chunk 1
    series_out.sort(key=lambda s: (s["hsk_min"], -len(s["members"]), s["series_id"]))

    total_series = len(series_out)
    chunk_size = (total_series + NUM_CHUNKS - 1) // NUM_CHUNKS
    chunk_urls: List[str] = []
    series_index: List[Dict[str, Any]] = []
    char_to_series: Dict[str, Dict[str, Any]] = {}
    chunk_sizes_kb: List[str] = []

    for idx in range(NUM_CHUNKS):
        chunk_num = idx + 1
        batch = series_out[idx * chunk_size : (idx + 1) * chunk_size]
        chunk_filename = f"phonetic_series_chunk_{chunk_num:02d}.json"
        chunk_url = f"/data/{chunk_filename}"
        chunk_urls.append(chunk_url)
        chunk_payload = normalize_obj(
            {
                "schema_version": "2.0.0",
                "chunk_index": chunk_num,
                "total_series": len(batch),
                "series": batch,
            }
        )
        c_bytes = _write_json_strict(DATA_DIR / chunk_filename, chunk_payload)
        chunk_sizes_kb.append(f"{chunk_filename}={c_bytes / 1024:.1f}KB")

        for s in batch:
            series_index.append(
                {
                    "series_id": s["series_id"],
                    "phonetic_stem": s["phonetic_stem"],
                    "stem_pinyin": s["stem_pinyin"],
                    "stem_han_viet": s["stem_han_viet"],
                    "stem_meaning_vi": s["stem_meaning_vi"],
                    "sound_pattern_vi": s["sound_pattern_vi"],
                    "hsk_min": s["hsk_min"],
                    "hsk_max": s["hsk_max"],
                    "easy_count": s["easy_count"],
                    "member_count": len(s["members"]),
                    "similarity_counts": s["similarity_counts"],
                    "chunk_index": chunk_num,
                    "member_chars": [m["char"] for m in s["members"]],
                }
            )
            for m in s["members"]:
                char_to_series[m["char"]] = {
                    "series_id": s["series_id"],
                    "chunk_index": chunk_num,
                }
            # Also map the phonetic stem itself if not already mapped as another series' member
            stem_char = s["phonetic_stem"]
            if stem_char and stem_char not in char_to_series:
                char_to_series[stem_char] = {
                    "series_id": s["series_id"],
                    "chunk_index": chunk_num,
                }

    manifest_payload = normalize_obj(
        {
            "schema_version": "2.0.0",
            "total_series": total_series,
            "total_members": sum(len(s["members"]) for s in series_out),
            "similarity_totals": sim_totals,
            "chunks": chunk_urls,
            "series_index": series_index,
            "char_to_series": char_to_series,
        }
    )
    m_bytes = _write_json_strict(MANIFEST_PATH, manifest_payload)

    # Remove legacy single-file network JSON so there is zero duplicate data
    if LEGACY_OUTPUT_PATH.exists():
        LEGACY_OUTPUT_PATH.unlink()

    synced = sync_chunks_single_source_of_truth(member_truth)
    print(
        f"Built Option C {MANIFEST_PATH.relative_to(ROOT)} ({m_bytes / 1024:.1f} KB) + "
        f"{', '.join(chunk_sizes_kb)}: "
        f"{manifest_payload['total_series']} series, {manifest_payload['total_members']} members "
        f"({len(seen_chars)} unique chars; waves={wave_counts}; sim={sim_totals}) | "
        f"synced_chunk_entries={synced}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
