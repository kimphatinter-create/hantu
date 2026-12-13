#!/usr/bin/env python3
"""Build, validate, chunk, and export Wave 3 (+600 chars -> 1,200) & Wave 4 (+1,300 chars -> 2,500)
to complete the full 4-wave fluency roadmap (200 -> 600 -> 1,200 -> 2,500 live Hanzi).

Data sources (all local in data/raw/ and app/node_modules/hanzi-writer-data/):
  - HSK Complete Vocabulary (drkameleon/complete-hsk-vocabulary) — HSK levels, frequency, authentic compounds
  - Make Me a Hanzi (dictionary.txt) — pinyin, radical, decomposition, semantic/phonetic hints, definitions
  - CJKVI-IDS (ids.txt) — authoritative Unicode IDS structural decompositions
  - Unicode Unihan Database (Unihan.zip) — traditional variants, readings, definitions
  - ph0ngp/hanviet-pinyin-wordlist (MIT hanviet.csv) — pinyin-disambiguated Sino-Vietnamese readings
  - Hanzi Writer Data (app/node_modules/hanzi-writer-data) — exact stroke counts & local stroke JSONs

Outputs (UTF-8 without BOM, Unicode NFC, every public JSON strictly <= 400 KB):
  - app/public/data/expansion_manifest.json
  - app/public/data/wave3_chunk_01..03.json (600 chars, 6 themes)
  - app/public/data/wave4_chunk_01..06.json (1,300 chars, 10 themes)
  - app/public/data/expansion_practice.json (+4 advanced formulas, +8 drills, +6 scenarios)
  - app/public/data/strokes/{char}.json for all 1,900 new chars + practice chars
"""

from __future__ import annotations

import csv
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

CURATE_DIR = Path(__file__).resolve().parent
WORKSPACE_ROOT = CURATE_DIR.parent.parent
SCRIPTS_DIR = WORKSPACE_ROOT / "scripts"
for p in (str(CURATE_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from common import (  # noqa: E402
    build_compact_etymology,
    get_polyphone_readings,
    get_stroke_count,
    parse_pinyin_parts,
)
from expansion_practice_data import (  # noqa: E402
    ADVANCED_SCENARIOS,
    ADVANCED_SCRAMBLE_DRILLS,
    ADVANCED_SENTENCE_FORMULAS,
)
from ids_parser import IDSParseError, parse_ids  # noqa: E402
from workspace_validator import MAX_PUBLIC_JSON_BYTES  # noqa: E402

RAW_DIR = WORKSPACE_ROOT / "data" / "raw"
STROKE_PKG_DIR = WORKSPACE_ROOT / "app" / "node_modules" / "hanzi-writer-data"
VI_CACHE_PATH = RAW_DIR / "vi_gloss_cache.json"

# Manual Sino-Vietnamese overrides for edge simplified forms absent from hanviet.csv / Unihan kVietnamese
MANUAL_HANVIET_OVERRIDES: Dict[str, str] = {
    "卧": "Ngọa",
    "咱": "Tán",
    "俩": "Lưỡng",
    "啥": "Xá",
    "嗯": "Ân",
    "哎": "Ai",
    "哟": "U",
    "哦": "Nga",
    "呀": "Nha",
    "啦": "Lạp",
    "嘛": "Ma",
    "呗": "Bái",
    "咚": "Đông",
    "啪": "Phách",
    "嘀": "Đích",
    "化": "Hóa",
    "与": "Dữ",
    "呵": "Ha",
    "鲜": "Tiên",
    "底": "Để",
    # Round 2 audit confirmed Sino-Vietnamese fixes (Note: 抢=Thương is standard Hán-Việt for 搶, preserved)
    "扛": "Giang / Cáng",
    "钻": "Toản",
    "拾": "Thập",
    "创": "Sáng",
    "奇": "Kỳ",
}

# Curated Vietnamese meaning overrides for high-frequency polysemous characters & interjections
CURATED_CHAR_MEANING_VI: Dict[str, str] = {
    "底": "Đáy, cuối, nền tảng, gốc rễ",
    "呀": "Trợ từ ngữ khí cuối câu (nha, à, ơi)",
    "嗯": "Ừ, ừm (tiếng đáp lời hoặc suy nghĩ)",
    "筑": "Xây dựng, kiến trúc, đắp nền",
    "力": "Sức lực, năng lực, nỗ lực",
    "艘": "Lượng từ cho tàu thuyền",
    "些": "Một vài, một ít, hơi (chỉ số lượng ít)",
    "化": "Biến hóa, chuyển hóa, thay đổi",
    "与": "Cùng với, và, tham dự",
    "法": "Pháp luật, phương pháp, cách thức",
    "管": "Quản lý, phụ trách, đường ống",
    "汗": "Mồ hôi",
    "踏": "Đạp, giẫm bước, thực tế (踏实)",
    "趟": "Chuyến, lượt (lượng từ cho chuyến đi)",
    "谜": "Câu đố, điều bí ẩn",
    "鲜": "Tươi ngon, tươi sáng; ít ỏi",
    "秤": "Cái cân (cân tiểu ly, cân đòn)",
    "呵": "Thở ra; tiếng cười (haha); quát mắng",
    "啥": "Cái gì (khẩu ngữ của 什么)",
    "炸": "Chiên rán ngập dầu; nổ tung",
    "眯": "Nheo mắt, chợp mắt ngủ ngắn",
    "嚼": "Nhai, nghiền ngẫm",
    "吨": "Tấn (đơn vị khối lượng)",
    "暂": "Tạm thời, nhất thời",
    "档": "Hồ sơ, cấp bậc, ngăn, số xe",
    "粘": "Dính, kết dính, dán vào",
    # --- 6 Audit-confirmed MT defects ---
    "杆": "Cây sào, cột; cán (bút, súng)",
    "庞": "To lớn, khổng lồ (庞大); họ Bàng",
    "派": "Phái, trường phái; cử đi, phái đi",
    "致": "Gửi tới; dẫn đến (导致); tinh tế (细致)",
    "届": "Khóa, kỳ, lần (第一届, 应届)",
    "般": "Loại, kiểu; thông thường (一般)",
    # --- Wave 3-4 Polyphones (clear primary + secondary meanings) ---
    "得": "Đạt được (dé); trợ từ bổ ngữ (de); phải, cần (děi)",
    "划": "Lên kế hoạch, vạch định (huà); chèo thuyền, đáng giá (huá)",
    "长": "Dài (cháng); lớn lên, trưởng nhóm (zhǎng)",
    "教": "Dạy học (jiāo); giáo dục, tôn giáo (jiào)",
    "数": "Con số, số lượng (shù); đếm (shǔ)",
    "朝": "Hướng về, triều đại (cháo); buổi sáng (zhāo)",
    "倒": "Ngã đổ (dǎo); đổ rót, đảo ngược (dào)",
    "弹": "Đánh đàn, bật nảy (tán); viên đạn (dàn)",
    "落": "Rơi rụng, hạ cánh (luò); bỏ quên (là)",
    "参": "Tham gia, tham khảo (cān); nhân sâm (shēn)",
    "将": "Sẽ, sắp; đem, lấy (jiāng); tướng quân (jiàng)",
    # --- Comprehensive Wave 3-4 MT defect fixes ---
    "趣": "Thú vị, hứng thú (有趣, 兴趣)",
    "配": "Phối hợp, phân phối, xứng đôi (配合, 分配)",
    "职": "Chức vụ, nghề nghiệp (职业, 职工)",
    "列": "Xếp hàng, liệt kê, dãy, đoàn tàu (排列, 列车)",
    "建": "Xây dựng, thành lập, kiến nghị (建设, 建议)",
    "品": "Sản phẩm, hàng hóa, phẩm chất (产品, 品质)",
    "任": "Đảm nhiệm, bổ nhiệm, nhiệm vụ (任务, 责任)",
    "简": "Đơn giản, ngắn gọn (简单, 简历)",
    "睛": "Nhãn cầu, con ngươi (眼睛 mắt)",
    "媒": "Truyền thông, môi giới (媒体, 媒介)",
    "猫": "Con mèo (小猫)",
    "斤": "Cân Trung Quốc (1 cân = 500g)",
    "朵": "Lượng từ cho hoa, đám mây (一朵花)",
    "源": "Nguồn gốc, tài nguyên, cội nguồn (来源, 资源)",
    "泉": "Suối, nguồn nước (温泉 suối nước nóng)",
    "岸": "Bờ (sông, biển), bờ bến (海岸, 河岸)",
    "党": "Đảng phái, tổ chức, phe nhóm (政党)",
    "宗": "Tông phái, tôn giáo, tổ tiên, tôn chỉ (宗教)",
    "夹": "Kẹp, ép giữa hai bên (夹子 cái kẹp)",
    "雷": "Sấm sét; mìn (地雷)",
    "瓷": "Đồ sứ, gốm sứ (陶瓷)",
    "膜": "Màng mỏng, mặt nạ (面膜)",
    "绕": "Quấn quanh, đi vòng quanh (围绕, 绕路)",
    "盾": "Cái khiên; mâu thuẫn (矛盾)",
    "钻": "Khoan, đục; kim cương (钻石); nghiên cứu sâu",
    "赁": "Thuê mướn, cho thuê (租赁)",
    "戚": "Họ hàng, thân thích (亲戚)",
    "岗": "Vị trí công tác, trạm gác, gò đồi (岗位)",
    "款": "Khoản tiền, kiểu dáng, điều khoản (付款, 款式)",
    "田": "Ruộng đồng, cánh đồng (田地)",
    "野": "Hoang dã, ngoài trời, đồng nội (野外, 野生)",
    "尺": "Thước đo; đơn vị xích (1/3 mét)",
    "框": "Khung, khuôn khổ (框架, 边框)",
    "纤": "Sợi mảnh, tinh tế, chất xơ (纤维)",
    "遗": "Để lại, di sản, bỏ sót, đáng tiếc (遗产, 遗憾)",
    "筹": "Trù bị, chuẩn bị, gây quỹ (筹备, 筹款)",
    "兑": "Quy đổi, đổi tiền, thực hiện (兑换, 兑现)",
    "膏": "Thuốc mỡ, kem đánh răng, cao dán (牙膏)",
    "酱": "Nước tương, sốt, mứt đặc (酱油, 果酱)",
    "胶": "Keo dán, cao su, nhựa (胶水, 塑料)",
    "糊": "Hồ dán; mơ hồ, lơ mơ (糊涂); cháy khét",
    "泥": "Bùn đất, đất sét, xi măng (水泥)",
    "冻": "Đóng băng, đông lạnh; lạnh cóng (冷冻)",
    "苍": "Xanh thẫm; bạc trắng, già nua (苍老, 苍白)",
    "劈": "Bổ, chẻ, chặt đôi (劈开)",
    "酗": "Say xỉn, nghiện rượu (酗酒)",
    "涉": "Liên quan, đề cập, vượt qua (涉及, 干涉)",
    "轨": "Đường ray, quỹ đạo (轨道, 铁轨)",
    "席": "Chỗ ngồi, chiếu, chủ tịch, dự tiệc (主席, 出席)",
    "帝": "Hoàng đế, đế vương (皇帝, 帝国)",
    "宫": "Cung điện, cung văn hóa (故宫, 宫殿)",
    "娃": "Em bé, búp bê (娃娃)",
    "郑": "Trịnh trọng, nghiêm túc (郑重); họ Trịnh",
    "弦": "Dây đàn, dây cung, dây cót (琴弦)",
    "墨": "Mực viết, mực tàu (墨水)",
    "丑": "Xấu xí (丑陋); chú hề; địa chi Sửu",
    "洞": "Hang động, cái lỗ (山洞, 漏洞)",
    "泼": "Hắt nước, tạt; hoạt bát (活泼)",
    "灭": "Dập tắt, tiêu diệt, tắt ngấm (消灭, 灭火)",
    "爆": "Nổ tung, bùng nổ (爆炸, 爆发)",
    "掰": "Bẻ gãy, tách ra bằng tay",
    "戴": "Đeo, đội (kính, mũ, đồng hồ)",
    "咱": "Chúng ta, tụi mình (咱们)",
    "争": "Tranh giành, đấu tranh, cố gắng (争取, 竞争)",
    "著": "Nổi tiếng, trứ danh; tác phẩm (著名, 著作)",
    "博": "Uyên bác, rộng lớn; tiến sĩ (博士), bảo tàng (博物馆)",
    "典": "Điển hình, kinh điển, từ điển (字典, 经典)",
    "堂": "Hội trường, nhà ăn (食堂), tiết học (课堂)",
    "惯": "Thói quen, quen thuộc (习惯); nuông chiều",
    "舞": "Nhảy múa, khiêu vũ (跳舞, 舞台)",
    "封": "Niêm phong, đóng kín; lượng từ cho thư (一封信)",
    "整": "Chỉnh tề, trọn vẹn, cả (整个, 整理)",
    "输": "Thua cuộc; vận chuyển, truyền tải (运输, 输入)",
    "交": "Giao nộp, kết giao, giao thông (交通, 交流)",
    "庭": "Gia đình (家庭); sân vườn; tòa án (法庭)",
    "府": "Chính phủ (政府), phủ đệ",
    "构": "Cấu tạo, kết cấu, cơ quan (结构, 机构)",
    "表": "Biểu đạt, bề ngoài, bảng biểu, đồng hồ đeo tay (表达, 手表)",
    "华": "Trung Hoa (中华), hoa lệ, tinh hoa (豪华)",
    "童": "Trẻ em, nhi đồng (儿童, 童年)",
    "念": "Nhớ nhung (想念), đọc to, quan niệm (观念)",
    "怀": "Hoài nghi (怀疑), nhớ nhung, ôm trong lòng",
    "阶": "Bậc thang, giai đoạn, giai cấp (阶段, 台阶)",
    "鸟": "Con chim (小鸟)",
    "追": "Đuổi theo, theo đuổi (追求)",
    "足": "Bàn chân, bóng đá (足球); đầy đủ (满足)",
    "季": "Mùa trong năm, quý (季节, 冬季)",
    "型": "Kiểu dáng, mô hình, loại hình (类型, 模型)",
    "吊": "Treo lên, cẩu lên, thu hồi (吊销)",
    "肝": "Lá gan (肝脏)",
    "犬": "Con chó, bộ Khuyển",
    "乓": "Bóng bàn (trong 乒乓球)",
    "雄": "Anh hùng (英雄), hùng mạnh, giống đực",
    "甲": "Giáp (hạng nhất, áo giáp, móng tay 指甲)",
    "乙": "Ất (hạng hai, bên B trong hợp đồng)",
    "丙": "Bính (hạng ba, bên C)",
    "亏": "Thiệt thòi, lỗ vốn (吃亏); may mà (幸亏)",
    "舅": "Cậu (anh/em trai của mẹ, 舅舅)",
    "臣": "Bề tôi, đại thần (大臣)",
    "舱": "Khoang tàu, khoang máy bay (船舱, 机舱)",
    "芒": "Quả xoài (芒果); tia sáng (光芒)",
    "灵": "Linh hoạt, nhạy bén, linh hồn (灵活, 心灵)",
    "驾": "Lái xe (驾驶), bằng lái (驾照)",
    "塞": "Nhét vào, tắc nghẽn (堵塞); biên ải",
    "婴": "Em bé, trẻ sơ sinh (婴儿)",
    "纵": "Chiều dọc, buông thả, dù cho (纵横, 放纵)",
    "雕": "Điêu khắc, chạm trổ (雕刻); chim đại bàng",
    "拟": "Soạn thảo, dự định, mô phỏng (模拟, 拟定)",
    "鸽": "Chim bồ câu (鸽子)",
    "鸭": "Con vịt (鸭子)",
    "笼": "Cái lồng, lồng hấp (灯笼, 笼子)",
    "刹": "Phanh xe (刹车); khoảnh khắc (刹那)",
    "凌": "Rạng sáng (凌晨); băng giá; bắt nạt",
    "赠": "Tặng, biếu quà (赠送, 赠品)",
    "晾": "Phơi khô (quần áo); để nguội",
    "渗": "Thấm, rỉ ra, thẩm thấu (渗透)",
    "挠": "Gãi ngứa; cản trở, khuất phục (阻挠)",
    "搁": "Đặt, để; gác lại, trì hoãn (耽搁)",
    "捎": "Gửi nhờ, mang hộ đồ cho ai",
    "聘": "Tuyển dụng, mời làm việc (招聘, 应聘)",
    "素": "Yếu tố (因素), tố chất (素质), ăn chay (吃素)",
    "份": "Phần, suất; lượng từ cho hợp đồng, tài liệu, quà",
    "辆": "Lượng từ cho xe cộ (一辆车)",
    "根": "Gốc rễ, căn bản; lượng từ cho vật dài mảnh",
    "局": "Cục, cơ quan, cục diện; lượng từ cho ván đấu",
    "颗": "Lượng từ cho vật tròn nhỏ (hạt, răng, sao, tim)",
    "册": "Quyển, cuốn, sổ sách; lượng từ cho sách",
    "壶": "Ấm trà, bình nước; lượng từ cho ấm, bình",
    "栋": "Lượng từ cho tòa nhà (一栋楼)",
    "胎": "Thai nhi; lốp xe (轮胎); lứa sinh",
    "幅": "Bức (lượng từ cho tranh, ảnh); biên độ",
    "棵": "Lượng từ cho cây cối (一棵树)",
    "粒": "Hạt (gạo, cát); lượng từ cho hạt nhỏ",
    "枚": "Lượng từ cho đồng xu, huy chương, nhẫn",
    "孔": "Cái lỗ, khe hở (毛孔); họ Khổng",
    "枝": "Cành cây; lượng từ cho hoa có cành, bút",
    "剑": "Thanh kiếm (宝剑)",
    "扇": "Cái quạt (扇子); lượng từ cho cửa, cửa sổ",
    "匹": "Lượng từ cho ngựa, vải vóc (一匹马)",
    "设": "Thiết kế, bố trí, thiết lập (设计, 设备)",
    "责": "Trách nhiệm, bổn phận; trách móc (责任, 负责)",
    "达": "Đạt tới, bày tỏ, phát đạt (达到, 表达)",
    "创": "Sáng tạo, sáng lập, khởi nghiệp (创造, 创业)",
    "银": "Bạc, màu bạc; ngân hàng (银行)",
    "金": "Vàng, kim loại, tiền bạc (金属, 现金)",
    "排": "Xếp hàng, sắp xếp, hàng lối (安排, 排队)",
    "困": "Buồn ngủ (困了); khó khăn (困难); vây hãm",
    "立": "Đứng thẳng, thành lập, lập tức (立刻, 建立)",
    "邮": "Bưu chính, gửi thư (邮局, 邮件)",
    "咱": "Chúng ta, tụi mình (咱们)",
    "校": "Trường học (学校); hiệu đính (校对)",
    "树": "Cây cối, trồng cây, dựng lên (大树)",
    "示": "Biểu thị, chỉ dẫn, cho thấy (表示, 指示)",
    "距": "Khoảng cách, cách xa (距离)",
    "挤": "Chen chúc, đông đúc, nặn ép (拥挤)",
    "哇": "Ôi, chà (trợ từ ngữ khí cảm thán)",
    "州": "Châu, tỉnh, bang (广州, 杭州)",
    "盯": "Nhìn chằm chằm, theo dõi sát sao",
    "舆": "Dư luận (舆论); xe kiệu",
    "姻": "Hôn nhân, thông gia (婚姻)",
    "屏": "Màn hình (屏幕), tấm bình phong",
    "棉": "Bông, vải cotton (棉花)",
    "仓": "Kho hàng, khoang tàu (仓库)",
    "皆": "Đều, tất cả (văn viết)",
    "寸": "Tấc (đơn vị đo độ dài), kích cỡ (尺寸)",
    "丧": "Tang lễ (丧事); chán nản, mất tinh thần (沮丧)",
    "晓": "Rạng sáng (破晓); hiểu biết (知晓)",
    "粹": "Thuần túy, tinh túy (纯粹)",
    "徒": "Học trò, đồ đệ; đi bộ (徒步); vô ích",
    "筹": "Trù bị, chuẩn bị, gây quỹ (筹备, 筹款)",
    # --- Round 2 audit confirmed MT & particle defect fixes ---
    "喇": "Cái kèn, loa (喇叭); Lạt-ma (喇嘛)",
    "核": "Hạt (quả); hạt nhân (核心); kiểm tra, thẩm định (核对)",
    "盆": "Cái chậu, bồn (脸盆 chậu rửa mặt, 花盆 chậu hoa)",
    "阿": "Tiền tố gọi thân mật trước tên/người thân (阿姨 dì, 阿哥 anh)",
    "否": "Không, phủ định (是否 có phải không, 否则 nếu không thì, 否定)",
    "哟": "Ôi, ồ (thán từ / trợ từ cuối câu biểu thị ngạc nhiên)",
    "尔": "Ngươi, như vậy (văn ngôn); thường dùng trong 偶尔 (thỉnh thoảng), 哈尔滨",
    "斯": "Này, ấy (văn ngôn); dùng phiên âm (俄罗斯 nước Nga, 斯文 nho nhã)",
    "戏": "Kịch, vở diễn; trò chơi (游戏 trò chơi, 看戏 xem kịch)",
    "课": "Bài học, môn học, tiết học (上课 lên lớp, 功课 bài tập)",
    "途": "Con đường, chặng đường, tiền đồ (途径 con đường, 前途 tiền đồ)",
    "量": "Số lượng, khối lượng (数量, 质量); đo lường (liáng: 量体温)",
    "秀": "Ưu tú, thanh tú, đẹp đẽ (优秀 xuất sắc, 秀气 thanh tú)",
    "乒": "Bóng bàn (trong 乒乓球 bóng bàn)",
    "乎": "Trợ từ ngữ khí (văn ngôn); hầu như (几乎), quan tâm (在乎)",
    "抄": "Chép, sao chép; chép bài (抄写, 抄袭); đi đường tắt",
    "挣": "Kiếm tiền (挣钱); vùng vẫy, giãy giụa (zhēng: 挣扎)",
    "脱": "Cởi ra (脱鞋 cởi giày); bong tróc; thoát khỏi (脱离)",
    "簸": "Sàng sảy gạo; xóc nảy (颠簸 xóc nảy)",
    "徘": "Đi đi lại lại, do dự, chần chừ (徘徊 bồi hồi)",
    "细": "Mảnh, nhỏ, chi tiết, cẩn thận (仔细 cẩn thận, 细节 chi tiết)",
    "倍": "Lần, gấp bội (两倍 gấp đôi, 加倍 tăng gấp bội)",
    "某": "Nào đó, một người/vật nhất định (某人, 某个)",
    "唉": "Ôi, chao ôi (tiếng thở dài); dạ, ừ (đáp lời)",
    "瘦": "Gầy, ốm (变瘦); thịt nạc (瘦肉); chật (quần áo)",
    "踢": "Đá, đá bóng (踢足球 đá bóng)",
}

# Curated Vietnamese overrides for polysemous compounds that English->Vietnamese MT mistranslates
CURATED_COMPOUND_MEANING_VI: Dict[str, str] = {
    "号召": "Hiệu triệu, kêu gọi",
    "呼吁": "Kêu gọi, thiết tha đề nghị",
    "吸引": "Thu hút, hấp dẫn, lôi cuốn",
    "豪迈": "Hào sảng, mạnh mẽ, phóng khoáng",
    "太极拳": "Thái Cực Quyền",
    "沙发": "Ghế sô-pha",
    "复习": "Ôn tập, xem lại bài",
    "考虑": "Cân nhắc, suy xét",
    "父亲": "Cha, bố",
    "母亲": "Mẹ, má",
    "早晨": "Buổi sáng sớm",
    "下载": "Tải xuống (dữ liệu, tệp tin)",
    "尾巴": "Cái đuôi",
    "抑扬顿挫": "Trầm bổng du dương (giọng đọc, âm điệu)",
    "纪录": "Kỷ lục, ghi chép",
    "词汇": "Từ vựng",
    "收获": "Thu hoạch, gặt hái thành quả",
    "恶心": "Buồn nôn; ghê tởm",
    "仿佛": "Phảng phất, dường như",
    "柜台": "Quầy giao dịch, quầy hàng",
    "凶狠": "Hung dữ, tàn nhẫn",
    "污蔑": "Vu khống, bôi nhọ",
    "动荡": "Biến động, bất ổn",
    "苍白": "Tái nhợt, nhợt nhạt",
    "办法": "Biện pháp, cách giải quyết",
    "方法": "Phương pháp, cách thức",
    "不管": "Bất kể, mặc kệ",
    "喇叭": "Cái kèn, loa phóng thanh",
}

# Concise Vietnamese radical hints for structural breakdown tips
RADICAL_HINT_VI: Dict[str, str] = {
    "氵": "Nước (氵)",
    "水": "Nước (水)",
    "木": "Cây gỗ (木)",
    "亻": "Con người (亻)",
    "人": "Con người (人)",
    "口": "Miệng / lời nói (口)",
    "讠": "Ngôn ngữ / lời nói (讠)",
    "言": "Lời nói (言)",
    "扌": "Hành động bàn tay (扌)",
    "手": "Bàn tay (手)",
    "心": "Tâm trạng / suy nghĩ (心)",
    "忄": "Tâm lý / cảm xúc (忄)",
    "火": "Lửa / nhiệt (火)",
    "灬": "Lửa / nhiệt (灬)",
    "土": "Đất đai / xây dựng (土)",
    "艹": "Thực vật / cây cỏ (艹)",
    "女": "Phụ nữ / gia đình (女)",
    "日": "Mặt trời / thời gian (日)",
    "月": "Trăng / cơ thể (月)",
    "目": "Mắt / quan sát (目)",
    "钅": "Kim loại / tiền tệ (钅)",
    "金": "Kim loại (金)",
    "贝": "Tiền bạc / giá trị (贝)",
    "宀": "Mái nhà / nơi ở (宀)",
    "广": "Mái hiên / công trình (广)",
    "辶": "Di chuyển / con đường (辶)",
    "足": "Bàn chân / bước đi (足)",
    "⻊": "Bàn chân / vận động (⻊)",
    "丝": "Sợi tơ / liên kết (纟)",
    "纟": "Sợi vải / kết nối (纟)",
    "竹": "Tre trúc / văn bản (竹)",
    "⺮": "Tre trúc / công cụ (⺮)",
    "石": "Đá / vật cứng (石)",
    "山": "Núi non / địa hình (山)",
    "雨": "Mưa / thời tiết (雨)",
    "虫": "Côn trùng / sinh vật (虫)",
    "鸟": "Chim chóc (鸟)",
    "鱼": "Cá / thủy sản (鱼)",
    "犬": "Động vật (犭)",
    "犭": "Động vật (犭)",
    "病": "Bệnh tật (疒)",
    "疒": "Sức khỏe / bệnh lý (疒)",
    "衣": "Quần áo / vải vóc (衤)",
    "衤": "Quần áo / trang phục (衤)",
    "食": "Ăn uống / lương thực (饣)",
    "饣": "Ăn uống / thực phẩm (饣)",
    "车": "Xe cộ / vận tải (车)",
    "马": "Ngựa / di chuyển (马)",
    "门": "Cánh cửa / không gian (门)",
    "耳": "Tai / lắng nghe (耳)",
    "页": "Đầu / khuôn mặt (页)",
    "刀": "Dao / cắt chia (刂)",
    "刂": "Dao / tách cắt (刂)",
    "力": "Sức lực / nỗ lực (力)",
    "王": "Ngọc / quý giá (王)",
    "玉": "Ngọc / quý giá (玉)",
    "禾": "Lúa gạo / nông nghiệp (禾)",
    "米": "Gạo / lương thực (米)",
    "田": "Ruộng đồng / phạm vi (田)",
    "阝": "Địa hình / thành thị (阝)",
    "示": "Lễ nghi / tinh thần (礻)",
    "礻": "Lễ nghi / phúc đức (礻)",
    "巾": "Khăn vải / cờ hiệu (巾)",
    "厂": "Vách đá / công xưởng (厂)",
    "尸": "Thân thể / nơi ở (尸)",
    "弓": "Cung tên / kéo căng (弓)",
    "戈": "Vũ khí / xung đột (戈)",
    "舟": "Thuyền bè (舟)",
    "骨": "Xương cốt (骨)",
    "革": "Da thuộc / cải cách (革)",
    "音": "Âm thanh (音)",
    "风": "Gió / phong thái (风)",
    "冰": "Băng lạnh (冫)",
    "冫": "Băng giá / lạnh (冫)",
}

WAVE3_TOPICS: List[Dict[str, Any]] = [
    {
        "id": "w3_office_career",
        "wave": 3,
        "order": 1,
        "badge_vi": "Chặng 3 · Chủ đề 1 · 100 chữ",
        "title_vi": "Công Sở, Phỏng Vấn & Hợp Đồng",
        "goal_vi": "Làm việc công sở, trình bày kế hoạch, trao đổi dự án, phỏng vấn và đọc tài liệu doanh nghiệp.",
        "keywords": ("work", "office", "job", "company", "manage", "plan", "project", "report", "meeting", "duty", "employ", "salary", "task", "profession", "career", "skill", "train", "examine", "test", "record", "file", "department", "chief", "leader", "assist", "cooperate", "compete", "goal", "achieve", "effort", "efficient", "schedule", "organize", "system", "standard", "rule", "method", "measure", "check", "approve", "sign", "contract"),
        "radicals": {"力", "竹", "⺮", "工", "寸", "文"},
        "target_count": 100,
    },
    {
        "id": "w3_banking_admin",
        "wave": 3,
        "order": 2,
        "badge_vi": "Chặng 3 · Chủ đề 2 · 100 chữ",
        "title_vi": "Ngân Hàng, Thủ Tục & Thuê Nhà",
        "goal_vi": "Mở thẻ ngân hàng, thanh toán, ký hợp đồng thuê nhà, làm thủ tục hành chính và giấy tờ tùy thân.",
        "keywords": ("bank", "money", "account", "pay", "fee", "tax", "cost", "rent", "deposit", "house", "room", "build", "floor", "address", "card", "certificate", "passport", "register", "apply", "permit", "law", "legal", "court", "police", "rule", "government", "public", "official", "citizen", "limit", "guarantee", "safe", "protect", "insurance", "loan", "credit", "save", "wealth", "property", "bill", "receipt", "number", "count", "sum", "total", "calculate"),
        "radicals": {"贝", "钅", "金", "宀", "广", "户", "门"},
        "target_count": 100,
    },
    {
        "id": "w3_commerce_life",
        "wave": 3,
        "order": 3,
        "badge_vi": "Chặng 3 · Chủ đề 3 · 100 chữ",
        "title_vi": "Giao Dịch, Đời Sống & Dịch Vụ",
        "goal_vi": "Mua sắm Taobao/JD, vận chuyển, ẩm thực mở rộng, đồ dùng sinh hoạt và dịch vụ hằng ngày.",
        "keywords": ("buy", "sell", "shop", "store", "market", "goods", "product", "brand", "quality", "price", "value", "cheap", "deliver", "send", "mail", "package", "box", "bag", "cloth", "wear", "wash", "cook", "eat", "food", "drink", "taste", "fruit", "vegetable", "meat", "tea", "oil", "salt", "kitchen", "tool", "machine", "electric", "lamp", "cut", "open", "close", "pack", "wrap", "clean", "repair", "use", "supply", "trade", "business", "customer", "service"),
        "radicals": {"食", "饣", "衣", "衤", "纟", "巾", "皿", "车", "扌"},
        "target_count": 100,
    },
    {
        "id": "w3_society_relations",
        "wave": 3,
        "order": 4,
        "badge_vi": "Chặng 3 · Chủ đề 4 · 100 chữ",
        "title_vi": "Xã Hội, Giao Tiếp & Quan Hệ",
        "goal_vi": "Giao tiếp xã giao tinh tế, trao đổi quan điểm, gia đình mở rộng, cộng đồng và truyền thông.",
        "keywords": ("people", "person", "human", "family", "parent", "child", "relative", "friend", "neighbor", "society", "social", "group", "team", "crowd", "member", "guest", "host", "marry", "birth", "age", "young", "elder", "speak", "talk", "say", "ask", "answer", "discuss", "explain", "inform", "notify", "message", "letter", "news", "call", "shout", "invite", "visit", "welcome", "thank", "apologize", "praise", "criticize", "respect", "trust", "help", "support", "share", "culture", "custom", "educate", "school", "teach"),
        "radicals": {"亻", "人", "女", "讠", "言", "口", "子", "耳"},
        "target_count": 100,
    },
    {
        "id": "w3_thinking_logic",
        "wave": 3,
        "order": 5,
        "badge_vi": "Chặng 3 · Chủ đề 5 · 100 chữ",
        "title_vi": "Lập Luận, Cảm Xúc & Liên Từ HSK 4",
        "goal_vi": "Diễn đạt suy nghĩ sâu, tâm trạng sắc thái, lập luận nhân-quả, điều kiện và so sánh mạch lạc.",
        "keywords": ("think", "mind", "heart", "feel", "emotion", "happy", "sad", "angry", "fear", "worry", "anxious", "calm", "quiet", "hope", "wish", "expect", "believe", "doubt", "know", "understand", "realize", "remember", "forget", "decide", "choose", "consider", "compare", "reason", "cause", "result", "effect", "meaning", "idea", "opinion", "attitude", "true", "false", "correct", "wrong", "possible", "necessary", "important", "special", "general", "common", "similar", "different", "same", "only", "still", "already", "always", "often", "never", "whether", "although", "however", "therefore", "because", "even", "almost", "quite", "very", "degree"),
        "radicals": {"心", "忄", "目", "页"},
        "target_count": 100,
    },
    {
        "id": "w3_world_nature",
        "wave": 3,
        "order": 6,
        "badge_vi": "Chặng 3 · Chủ đề 6 · 100 chữ",
        "title_vi": "Đô Thị, Thiên Nhiên & Sức Khỏe",
        "goal_vi": "Di chuyển thành phố, du lịch, khí hậu, môi trường, động thực vật và chăm sóc sức khỏe.",
        "keywords": ("city", "town", "village", "country", "world", "earth", "land", "ground", "mountain", "hill", "river", "sea", "ocean", "lake", "water", "rain", "wind", "cloud", "sky", "sun", "light", "dark", "fire", "heat", "cold", "season", "tree", "forest", "flower", "grass", "leaf", "animal", "bird", "fish", "horse", "dog", "cat", "sheep", "cow", "body", "head", "face", "hand", "foot", "blood", "bone", "skin", "sick", "ill", "pain", "cure", "medicine", "health", "sport", "run", "jump", "swim", "walk", "travel", "road", "way", "distance", "direction", "north", "south", "east", "west"),
        "radicals": {"氵", "水", "木", "艹", "山", "土", "火", "灬", "雨", "辶", "足", "⻊", "疒", "月", "虫", "鸟", "鱼", "犭", "石"},
        "target_count": 100,
    },
]

WAVE4_TOPICS: List[Dict[str, Any]] = [
    {
        "id": "w4_media_news",
        "wave": 4,
        "order": 1,
        "badge_vi": "Chặng 4 · Chủ đề 1 · 130 chữ",
        "title_vi": "Tin Tức, Thời Sự & Truyền Thông",
        "goal_vi": "Đọc báo tin tức, bản tin mạng, phỏng vấn, dư luận và xu hướng xã hội đương đại.",
        "keywords": ("news", "press", "media", "publish", "print", "edit", "broadcast", "report", "announce", "declare", "statement", "speech", "topic", "issue", "event", "incident", "trend", "public", "opinion", "rumor", "comment", "review", "headline", "journal", "magazine", "article", "chapter", "paragraph", "text", "title", "sign", "signal", "information", "spread", "popular", "famous", "focus", "attention", "expose", "reveal", "record", "document", "archive"),
        "radicals": {"讠", "言", "口", "文", "页"},
        "target_count": 130,
    },
    {
        "id": "w4_business_econ",
        "wave": 4,
        "order": 2,
        "badge_vi": "Chặng 4 · Chủ đề 2 · 130 chữ",
        "title_vi": "Kinh Tế, Tài Chính & Doanh Nghiệp",
        "goal_vi": "Đọc tin kinh tế, tài chính, thương mại, đầu tư, sản xuất và vận hành doanh nghiệp.",
        "keywords": ("economy", "finance", "money", "gold", "silver", "coin", "fund", "capital", "invest", "profit", "loss", "debt", "loan", "interest", "tax", "tariff", "trade", "commerce", "export", "import", "market", "stock", "share", "company", "enterprise", "factory", "industry", "produce", "manufacture", "supply", "demand", "consume", "wealth", "rich", "poor", "budget", "cost", "price", "value", "asset", "wage", "bonus", "compensate", "insurance", "contract", "bid", "auction", "warehouse", "goods", "cargo", "merchant"),
        "radicals": {"贝", "钅", "金", "禾", "米"},
        "target_count": 130,
    },
    {
        "id": "w4_law_governance",
        "wave": 4,
        "order": 3,
        "badge_vi": "Chặng 4 · Chủ đề 3 · 130 chữ",
        "title_vi": "Pháp Luật, Quản Trị & Xã Hội Công",
        "goal_vi": "Hiểu văn bản pháp quy, quyền lợi công dân, quản lý hành chính, an ninh và quốc phòng.",
        "keywords": ("law", "legal", "court", "judge", "crime", "guilt", "punish", "prison", "police", "arrest", "investigate", "evidence", "witness", "right", "duty", "obligation", "govern", "state", "nation", "emperor", "king", "official", "minister", "bureau", "policy", "reform", "elect", "vote", "power", "authority", "control", "command", "order", "forbid", "ban", "restrict", "allow", "permit", "army", "military", "war", "battle", "weapon", "defend", "guard", "peace", "treaty", "border", "territory", "regime", "system", "institution"),
        "radicals": {"阝", "戈", "刀", "刂", "广", "宀"},
        "target_count": 130,
    },
    {
        "id": "w4_science_tech",
        "wave": 4,
        "order": 4,
        "badge_vi": "Chặng 4 · Chủ đề 4 · 130 chữ",
        "title_vi": "Khoa Học, Công Nghệ & Kỹ Thuật",
        "goal_vi": "Đọc bài phổ biến khoa học, kỹ thuật số, năng lượng, y sinh và vật liệu hiện đại.",
        "keywords": ("science", "tech", "engine", "machine", "device", "instrument", "tool", "metal", "iron", "steel", "copper", "magnet", "electric", "power", "energy", "nuclear", "light", "ray", "wave", "sound", "heat", "gas", "steam", "liquid", "solid", "chemical", "acid", "medicine", "cell", "gene", "virus", "bacteria", "space", "planet", "star", "orbit", "satellite", "calculate", "data", "number", "measure", "weight", "length", "speed", "rate", "ratio", "formula", "experiment", "research", "invent", "discover", "design", "structure", "build", "construct", "bridge", "tunnel", "ship", "aircraft", "vehicle", "network"),
        "radicals": {"钅", "石", "火", "车", "舟", "工", "矢"},
        "target_count": 130,
    },
    {
        "id": "w4_human_psychology",
        "wave": 4,
        "order": 5,
        "badge_vi": "Chặng 4 · Chủ đề 5 · 130 chữ",
        "title_vi": "Tâm Lý, Tính Cách & Nhân Sinh",
        "goal_vi": "Nắm sắc thái tâm lý sâu sắc, phẩm chất con người, ứng xử và đời sống tinh thần.",
        "keywords": ("heart", "soul", "spirit", "mind", "mood", "emotion", "love", "hate", "envy", "jealous", "proud", "humble", "shame", "regret", "guilt", "grief", "sorrow", "joy", "delight", "surprise", "shock", "panic", "fear", "brave", "courage", "bold", "timid", "gentle", "kind", "cruel", "fierce", "honest", "loyal", "sincere", "selfish", "greedy", "generous", "diligent", "lazy", "smart", "wise", "fool", "stubborn", "patient", "calm", "nervous", "tired", "weary", "lonely", "sympathy", "pity", "admire", "respect", "despise", "suspect", "trust", "forgive", "endure", "suffer"),
        "radicals": {"心", "忄", "亻", "女", "目"},
        "target_count": 130,
    },
    {
        "id": "w4_culture_arts",
        "wave": 4,
        "order": 6,
        "badge_vi": "Chặng 4 · Chủ đề 6 · 130 chữ",
        "title_vi": "Văn Học, Nghệ Thuật & Phim Ảnh",
        "goal_vi": "Thưởng thức phim ảnh, âm nhạc, tiểu thuyết, lịch sử cổ điển, mỹ thuật và kiến trúc.",
        "keywords": ("art", "music", "song", "sing", "dance", "play", "drama", "opera", "film", "movie", "stage", "actor", "paint", "draw", "picture", "color", "ink", "brush", "poem", "poetry", "verse", "rhyme", "novel", "story", "legend", "myth", "history", "ancient", "dynasty", "classic", "temple", "palace", "tower", "pavilion", "monument", "statue", "carve", "engrave", "silk", "embroider", "decorate", "ornament", "jade", "pearl", "treasure", "beauty", "grace", "elegant", "ritual", "ceremony", "festival", "religion", "buddha", "ghost", "god", "spirit"),
        "radicals": {"王", "玉", "礻", "示", "纟", "音", "彡", "竹", "⺮"},
        "target_count": 130,
    },
    {
        "id": "w4_nature_geo",
        "wave": 4,
        "order": 7,
        "badge_vi": "Chặng 4 · Chủ đề 7 · 130 chữ",
        "title_vi": "Địa Lý, Khí Hậu & Sinh Thái",
        "goal_vi": "Đọc hiểu địa lý, thời tiết cực đoan, sinh vật, nông lâm ngư nghiệp và bảo vệ môi trường.",
        "keywords": ("mountain", "peak", "cliff", "valley", "cave", "plain", "desert", "island", "coast", "shore", "beach", "bay", "harbor", "river", "stream", "spring", "waterfall", "flood", "wave", "tide", "ice", "frost", "snow", "hail", "fog", "mist", "thunder", "lightning", "storm", "drought", "earthquake", "soil", "mud", "sand", "dust", "rock", "mineral", "coal", "tree", "wood", "branch", "root", "bark", "seed", "sprout", "bloom", "petal", "fruit", "grain", "wheat", "rice", "bamboo", "pine", "willow", "bird", "eagle", "swan", "duck", "fish", "whale", "insect", "bee", "ant", "butterfly", "snake", "dragon", "tiger", "wolf", "bear", "deer", "monkey", "elephant", "lion", "fox"),
        "radicals": {"氵", "水", "山", "土", "木", "艹", "雨", "虫", "鸟", "鱼", "犭", "冫", "风", "石"},
        "target_count": 130,
    },
    {
        "id": "w4_actions_craft",
        "wave": 4,
        "order": 8,
        "badge_vi": "Chặng 4 · Chủ đề 8 · 130 chữ",
        "title_vi": "Động Từ Tinh Tế & Thực Hành Đời Sống",
        "goal_vi": "Diễn đạt chuẩn xác động tác tay chân, thao tác đời sống, di chuyển và biến đổi vật lý.",
        "keywords": ("push", "pull", "lift", "carry", "hold", "grab", "grasp", "catch", "throw", "toss", "hit", "strike", "beat", "knock", "pat", "rub", "wipe", "sweep", "dig", "bury", "pour", "spill", "shake", "stir", "twist", "bend", "fold", "tear", "rip", "break", "smash", "crack", "split", "cut", "slice", "chop", "carve", "pierce", "stab", "tie", "bind", "wrap", "cover", "hide", "seek", "search", "climb", "crawl", "leap", "rush", "chase", "flee", "escape", "wander", "lean", "lie", "kneel", "bow", "swallow", "chew", "bite", "spit", "breathe", "blow", "burn", "boil", "roast", "fry", "melt", "freeze", "dry", "soak"),
        "radicals": {"扌", "手", "足", "⻊", "辶", "刂", "刀", "火", "灬", "口"},
        "target_count": 130,
    },
    {
        "id": "w4_qualities_logic",
        "wave": 4,
        "order": 9,
        "badge_vi": "Chặng 4 · Chủ đề 9 · 130 chữ",
        "title_vi": "Sắc Thái Miêu Tả & Tư Duy Trừu Tượng",
        "goal_vi": "Miêu tả tinh tế hình dáng, màu sắc, mức độ, thời gian, không gian và quan hệ logic.",
        "keywords": ("wide", "narrow", "thick", "thin", "dense", "sparse", "sharp", "blunt", "smooth", "rough", "soft", "hard", "stiff", "loose", "tight", "straight", "crooked", "flat", "steep", "shallow", "deep", "empty", "hollow", "full", "pure", "turbid", "bright", "dim", "pale", "vivid", "fresh", "rotten", "fragile", "solid", "vast", "tiny", "huge", "giant", "brief", "eternal", "sudden", "gradual", "urgent", "slow", "rapid", "frequent", "rare", "scarce", "abundant", "excess", "lack", "whole", "partial", "single", "double", "mutual", "opposite", "contrary", "parallel", "extreme", "mild", "severe", "strict", "vague", "clear", "obvious", "hidden", "secret", "strange", "weird", "ordinary"),
        "radicals": {"日", "白", "黑", "大", "小", "广"},
        "target_count": 130,
    },
    {
        "id": "w4_formal_idioms",
        "wave": 4,
        "order": 10,
        "badge_vi": "Chặng 4 · Chủ đề 10 · 130 chữ",
        "title_vi": "Văn Viết Trang Trọng & Thành Ngữ Ứng Dụng",
        "goal_vi": "Đọc hiểu văn viết chuẩn mực, báo cáo, diễn văn, thư từ trang trọng và thành ngữ 4 chữ phổ biến.",
        "keywords": ("formal", "literary", "classical", "therefore", "thus", "hence", "moreover", "furthermore", "nevertheless", "unless", "whereas", "meanwhile", "merely", "solely", "entirely", "thoroughly", "gradually", "eventually", "origin", "source", "essence", "principle", "theory", "concept", "phenomenon", "tendency", "situation", "circumstance", "aspect", "factor", "element", "stage", "phase", "process", "progress", "decline", "crisis", "opportunity", "challenge", "fate", "destiny", "fortune", "disaster", "calamity", "merit", "virtue", "honor", "glory", "legacy", "inherit", "pioneer", "advocate", "urge", "strive", "endeavor", "persist", "abandon", "neglect", "cherish", "surname"),
        "radicals": {"艹", "宀", "示", "礻", "尸", "厂", "弓"},
        "target_count": 130,
    },
]


def _nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s)


def _write_json_nfc(path: Path, payload: Any) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = _nfc(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    raw = text.encode("utf-8")
    if len(raw) > MAX_PUBLIC_JSON_BYTES:
        raise ValueError(f"JSON exceeds 400 KB limit ({len(raw)} bytes): {path}")
    path.write_bytes(raw)
    return len(raw)


def _strip_tones_py(py: str) -> str:
    nfd = unicodedata.normalize("NFD", py.strip().lower())
    out = "".join(c for c in nfd if unicodedata.category(c) != "Mn")
    return out.replace("ü", "v")


def _normalize_pinyin_for_match(py: str) -> str:
    return _nfc(py.strip().lower()).replace("u:", "ü")


_NOISE_MEANING_PREFIXES = (
    "surname",
    "abbr.",
    "short name",
    "old name",
    "variant of",
    "old variant",
    "archaic variant",
    "see ",
    "used in ",
    "erhua ",
    "taiwan pr.",
    "also pr.",
    "colloquial pr.",
    "pr. [",
    "lit. ",
    "(equivalent to ",
    "equivalent to ",
)


def _is_noise_meaning_clause(clause: str) -> bool:
    low = clause.strip().lower()
    if not low:
        return True
    if low.startswith(_NOISE_MEANING_PREFIXES):
        return True
    if re.match(r"^(?:also|taiwan|colloquial|old|literary)?\s*pr\.\s*\[", low):
        return True
    return False


def _choose_best_hsk_form(
    forms: List[Dict[str, Any]],
    preferred_py: str = "",
) -> Tuple[Optional[Dict[str, Any]], List[str]]:
    """Select the primary modern, non-surname, non-variant form from complete.min.json."""
    best_form: Optional[Dict[str, Any]] = None
    best_meanings: List[str] = []
    best_score = -10_000
    pref_norm = _normalize_pinyin_for_match(preferred_py) if preferred_py else ""

    for idx, fm in enumerate(forms):
        fm_py = str((fm.get("i") or {}).get("y") or "").strip()
        fm_m_raw = [str(m).strip() for m in (fm.get("m") or []) if m and str(m).strip()]
        if not fm_py or not fm_m_raw:
            continue

        substantive = [m for m in fm_m_raw if not _is_noise_meaning_clause(m)]
        score = 0
        if fm_py[0].isupper():
            score -= 200
        if not substantive:
            score -= 500
        else:
            score += 100 + min(len(substantive), 4) * 10
            # Penalize obscure archaic-only glosses if another modern form exists
            first_low = substantive[0].lower()
            if any(w in first_low for w in ("five-string lute", "ancient ", "archaic", "dynasty")):
                score -= 45

        if pref_norm and _normalize_pinyin_for_match(fm_py.split()[0]) == pref_norm:
            score += 40
        # Slight preference for earlier forms when equally substantive
        score -= idx

        if score > best_score:
            best_score = score
            best_form = fm
            best_meanings = substantive

    return best_form, best_meanings


def _clean_english_gloss(raw: str, max_clauses: int = 3) -> str:
    s = raw.replace("\xa0", " ").strip()
    # Remove technical dictionary annotations: CL:..., [pinyin], (archaic)/(Internet slang...), Taiwan/also pr.
    s = re.sub(r"\bCL:[^;]+", "", s)
    s = re.sub(r"\([^)]*\)", "", s)
    s = re.sub(r"\[[^\]]*\]", "", s)
    s = re.sub(r"\b(?:Taiwan|also|colloquial|literary)?\s*pr\.\s*[^;]*", "", s, flags=re.I)
    clauses = [c.strip(" ;,.") for c in re.split(r"[;]", s) if c.strip(" ;,.")]
    kept: List[str] = []
    for cl in clauses:
        if _is_noise_meaning_clause(cl):
            continue
        # Rewrite "classifier for X" -> "measure word for X" so MT never outputs "Máy phân loại"
        cl = re.sub(r"\bclassifier\b", "measure word", cl, flags=re.I)
        kept.append(cl)
        if len(kept) >= max_clauses:
            break
    res = "; ".join(kept).strip()
    if len(res) > 95:
        res = res[:92].rsplit(",", 1)[0].strip()
    return res


def _clean_vi_gloss(vi: str, fallback_hv: str) -> str:
    s = _nfc(vi.strip())
    # Strip any residual dictionary pronunciation/bracket noise
    s = re.sub(r"\[[^\]]*\]", "", s)
    s = re.sub(r"(?:Đài Loan|cũng|thông tục)\s*pr\.?\s*", "", s, flags=re.I)
    # Fix literal MT of "classifier" -> "Lượng từ"
    s = re.sub(r"\b(?:máy|bộ|trình)\s+phân\s+loại\b", "lượng từ", s, flags=re.I)
    s = re.sub(r"\s+", " ", s)
    # Deduplicate repetitive semicolon/comma clauses like "Máy tính; máy tính" and "Kiểm tra, kiểm tra"
    raw_clauses = [c.strip(" ;,.-") for c in re.split(r"[;]", s) if c.strip(" ;,.-")]
    cleaned: List[str] = []
    seen_low: Set[str] = set()
    for cl in raw_clauses:
        cl2 = re.sub(r"^(?:Để|để)\s+", "", cl).strip()
        if not cl2:
            continue
        # Deduplicate repeated comma sub-phrases inside a clause (e.g., "Kiểm tra, kiểm tra")
        sub_parts: List[str] = []
        sub_seen: Set[str] = set()
        for sp in [p.strip() for p in cl2.split(",") if p.strip()]:
            sp_low = sp.lower()
            if sp_low not in sub_seen:
                sub_seen.add(sp_low)
                sub_parts.append(sp)
        cl2 = ", ".join(sub_parts).strip(" ,.-")
        if not cl2:
            continue
        low = cl2.lower()
        if low in seen_low:
            continue
        seen_low.add(low)
        cleaned.append(cl2)
    res = "; ".join(cleaned).strip(" ;,.-")
    # Global MT post-cleanup rules
    res = re.sub(r"\bĐo từ cho\b", "Lượng từ cho", res)
    res = re.sub(r"\bđo từ cho\b", "lượng từ cho", res)
    res = re.sub(r"\bcủa một người\b", "của mình", res)
    res = re.sub(r"\bquả sung\.\s*", "(nghĩa bóng) ", res, flags=re.IGNORECASE)
    res = re.sub(r"\b([a-zà-ỹA-ZÀ-Ỹ]{2,}(?:\s+[a-zà-ỹ]{2,})?)\s+hoặc\s+\1\b", r"\1", res, flags=re.IGNORECASE)
    res = re.sub(r"\s{2,}", " ", res).strip(" ;,.-")
    if not res:
        return f"Chữ {fallback_hv}"
    return res[0].upper() + res[1:]


def _translate_batch_en_to_vi(texts: List[str]) -> List[str]:
    """Translate a batch of short English glosses to Vietnamese via Google Translate gtx endpoint."""
    if not texts:
        return []
    # Use a clean delimiter unlikely to be altered by translation
    joined = "\n".join(texts)
    url = "https://translate.googleapis.com/translate_a/single?" + urllib.parse.urlencode({
        "client": "gtx",
        "sl": "en",
        "tl": "vi",
        "dt": "t",
        "q": joined,
    })
    last_err = ""
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"},
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            translated_full = "".join(seg[0] for seg in data[0] if seg and seg[0])
            lines = translated_full.split("\n")
            if len(lines) == len(texts):
                return [_nfc(x.strip()) for x in lines]
            # Fallback if line count drifted: translate individually
            break
        except Exception as exc:
            last_err = str(exc)
            time.sleep(0.5 * (attempt + 1))

    # Individual fallback for mismatched batch
    out: List[str] = []
    for t in texts:
        try:
            url1 = "https://translate.googleapis.com/translate_a/single?" + urllib.parse.urlencode({
                "client": "gtx",
                "sl": "en",
                "tl": "vi",
                "dt": "t",
                "q": t,
            })
            req = urllib.request.Request(
                url1,
                headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"},
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            out.append(_nfc("".join(seg[0] for seg in data[0] if seg and seg[0]).strip()))
            time.sleep(0.05)
        except Exception:
            out.append(t)
    if last_err and not out:
        raise RuntimeError(f"Translation failed: {last_err}")
    return out


def _ensure_vi_translations(en_strings: Set[str]) -> Dict[str, str]:
    cache: Dict[str, str] = {}
    if VI_CACHE_PATH.exists():
        try:
            cache = json.loads(VI_CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    missing = sorted(s for s in en_strings if s and s not in cache)
    if not missing:
        return cache

    print(f"[TRANSLATE] Translating {len(missing)} concise English glosses -> Vietnamese (cached to data/raw/vi_gloss_cache.json)...", flush=True)
    # Chunk into safe batches (~35 lines or <= 1,800 chars per request)
    batches: List[List[str]] = []
    cur: List[str] = []
    cur_len = 0
    for s in missing:
        clean_s = s.replace("\n", " ").strip()
        if cur and (len(cur) >= 35 or cur_len + len(clean_s) > 1600):
            batches.append(cur)
            cur = []
            cur_len = 0
        cur.append(clean_s)
        cur_len += len(clean_s) + 1
    if cur:
        batches.append(cur)

    done = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        fut_map = {ex.submit(_translate_batch_en_to_vi, b): b for b in batches}
        for fut in as_completed(fut_map):
            src_batch = fut_map[fut]
            res_batch = fut.result()
            for orig, vi_txt in zip(src_batch, res_batch):
                cache[orig] = vi_txt
            done += len(src_batch)
            if done % 350 < 40 or done == len(missing):
                print(f"  Translated {done}/{len(missing)} glosses...", flush=True)

    VI_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    VI_CACHE_PATH.write_text(
        _nfc(json.dumps(cache, ensure_ascii=False, indent=2) + "\n"),
        encoding="utf-8",
    )
    return cache


def _load_existing_chars() -> Tuple[Set[str], Set[str]]:
    core_manifest = json.loads(
        (WORKSPACE_ROOT / "app" / "public" / "data" / "hanzi_manifest.json").read_text(encoding="utf-8")
    )
    core_chars = {ch for d in core_manifest["days"] for ch in d["chars"]}

    boost_manifest = json.loads(
        (WORKSPACE_ROOT / "app" / "public" / "data" / "boost_manifest.json").read_text(encoding="utf-8")
    )
    boost_chars = {ch for t in boost_manifest["topics"] for ch in t["chars"]}
    return core_chars, boost_chars


def _load_makemeahanzi() -> Dict[str, Dict[str, Any]]:
    mm: Dict[str, Dict[str, Any]] = {}
    path = RAW_DIR / "makemeahanzi" / "dictionary.txt"
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        obj = json.loads(line)
        ch = obj.get("character", "")
        if len(ch) == 1:
            mm[ch] = obj
    return mm


def _load_cjkvi_ids() -> Dict[str, str]:
    ids_map: Dict[str, str] = {}
    path = RAW_DIR / "cjkvi_ids" / "ids.txt"
    if not path.exists():
        return ids_map
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) < 3:
            continue
        ch = parts[1].strip()
        if len(ch) != 1:
            continue
        # Prefer [G] Mainland simplified decomposition or first clean decomposition
        chosen = ""
        for cand in parts[2:]:
            cand_clean = re.sub(r"\[[A-Z]+\]$", "", cand.strip())
            if "[G" in cand or not chosen:
                chosen = cand_clean
                if "[G" in cand:
                    break
        if chosen:
            ids_map[ch] = chosen
    return ids_map


def _load_unihan() -> Tuple[Dict[str, str], Dict[str, str], Dict[str, str], Dict[str, str], Dict[str, str]]:
    trad_v: Dict[str, str] = {}
    z_v: Dict[str, str] = {}
    vn: Dict[str, str] = {}
    defn: Dict[str, str] = {}
    mand: Dict[str, str] = {}
    with zipfile.ZipFile(RAW_DIR / "unihan" / "Unihan.zip") as z:
        for fname, tmap in [
            ("Unihan_Variants.txt", {"kTraditionalVariant": trad_v, "kZVariant": z_v}),
            ("Unihan_Readings.txt", {"kVietnamese": vn, "kDefinition": defn, "kMandarin": mand}),
        ]:
            for line in z.read(fname).decode("utf-8").splitlines():
                if not line or line.startswith("#"):
                    continue
                parts = line.split("\t")
                if len(parts) >= 3 and parts[1] in tmap:
                    ch = chr(int(parts[0][2:], 16))
                    tmap[parts[1]][ch] = parts[2]
    return trad_v, z_v, vn, defn, mand


def _parse_hanviet_cell(raw_hv: str) -> str:
    """Clean hanviet.csv cell such as \"['kế']\" or \"['hành', 'hàng']\" into clean title-case Sino-Vietnamese."""
    s = _nfc(raw_hv.strip())
    if s.startswith("[") and s.endswith("]"):
        items = re.findall(r"['\"]([^'\"]+)['\"]", s)
        if items:
            s = items[0].strip()
    s = s.strip("[]'\" ")
    if not s:
        return ""
    return s[0].upper() + s[1:]


def _load_hanviet_csv() -> Dict[str, List[Tuple[str, str]]]:
    hv_map: Dict[str, List[Tuple[str, str]]] = {}
    path = RAW_DIR / "hanviet" / "hanviet.csv"
    with path.open("r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            c = _nfc(row["char"].strip())
            hv = _parse_hanviet_cell(row["hanviet"])
            py = _nfc(row["pinyin"].strip())
            if c and hv:
                hv_map.setdefault(c, []).append((py, hv))
    return hv_map


def _resolve_hanviet(
    ch: str,
    trads: List[str],
    pinyin: str,
    hv_map: Dict[str, List[Tuple[str, str]]],
    unihan_vn: Dict[str, str],
) -> str:
    if ch in MANUAL_HANVIET_OVERRIDES:
        return MANUAL_HANVIET_OVERRIDES[ch]

    py_norm = _normalize_pinyin_for_match(pinyin)
    py_plain = _strip_tones_py(pinyin)

    # 1. Exact pinyin match in hanviet.csv across trads + char
    for cand in trads:
        rows = hv_map.get(cand)
        if not rows:
            continue
        for row_py, row_hv in rows:
            if row_py == "*" or _normalize_pinyin_for_match(row_py) == py_norm:
                return row_hv
        for row_py, row_hv in rows:
            if _strip_tones_py(row_py) == py_plain:
                return row_hv
        return rows[0][1]

    # 2. Fallback to Unihan kVietnamese
    for cand in trads:
        raw = unihan_vn.get(cand)
        if raw:
            toks = [t for t in raw.split() if t.isalpha()]
            if toks:
                tok = toks[-1]
                return tok[0].upper() + tok[1:]

    return ch


def _safe_ids_and_layout(ch: str, mm_obj: Dict[str, Any], cjkvi_ids: Dict[str, str]) -> Tuple[str, str]:
    candidates = []
    mm_dec = mm_obj.get("decomposition", "")
    if mm_dec and "？" not in mm_dec and "?" not in mm_dec:
        candidates.append(mm_dec)
    cjk = cjkvi_ids.get(ch, "")
    if cjk and "？" not in cjk and "?" not in cjk and "&" not in cjk:
        candidates.append(cjk)
    candidates.append(ch)

    for cand in candidates:
        cand_nfc = _nfc(cand.strip())
        try:
            node = parse_ids(cand_nfc)
            return cand_nfc, node.layout_vi
        except IDSParseError:
            continue
    return ch, parse_ids(ch).layout_vi


def _assign_topics(
    items: List[Dict[str, Any]],
    topic_defs: List[Dict[str, Any]],
) -> Dict[str, List[Dict[str, Any]]]:
    """Assign characters to balanced thematic topics based on semantic keywords & Kangxi radical."""
    buckets: Dict[str, List[Dict[str, Any]]] = {t["id"]: [] for t in topic_defs}
    caps: Dict[str, int] = {t["id"]: int(t["target_count"]) for t in topic_defs}

    # Score every item against every topic
    scored_pairs: List[Tuple[int, int, str, Dict[str, Any]]] = []
    unassigned: List[Dict[str, Any]] = []

    for idx, item in enumerate(items):
        en_low = item["_en_full"].lower()
        rad = item["radical"]
        best_scores: List[Tuple[int, str]] = []
        for t in topic_defs:
            sc = 0
            for kw in t["keywords"]:
                if re.search(rf"\b{re.escape(kw)}", en_low):
                    sc += 3
            if rad in t["radicals"]:
                sc += 2
            best_scores.append((sc, t["id"]))
        best_scores.sort(key=lambda x: (-x[0], x[1]))
        item["_topic_prefs"] = best_scores
        scored_pairs.append((-best_scores[0][0], idx, best_scores[0][1], item))

    # Assign highest-confidence thematic matches first so each topic stays cohesive
    scored_pairs.sort(key=lambda x: (x[0], x[1]))
    for neg_score, _, _, item in scored_pairs:
        placed = False
        for sc, tid in item["_topic_prefs"]:
            if sc > 0 and len(buckets[tid]) < caps[tid]:
                item["topic_id"] = tid
                buckets[tid].append(item)
                placed = True
                break
        if not placed:
            unassigned.append(item)

    # Fill remaining slots cleanly preserving preference order
    for item in unassigned:
        placed = False
        for _, tid in item["_topic_prefs"]:
            if len(buckets[tid]) < caps[tid]:
                item["topic_id"] = tid
                buckets[tid].append(item)
                placed = True
                break
        if not placed:
            for t in topic_defs:
                tid = t["id"]
                if len(buckets[tid]) < caps[tid]:
                    item["topic_id"] = tid
                    buckets[tid].append(item)
                    break

    # Sort characters inside each topic by HSK level + corpus frequency
    for tid in buckets:
        buckets[tid].sort(key=lambda x: (x["hsk_level"], x["_freq"], x["stroke_count"]))
    return buckets


def _build_tip_vi(
    ch: str,
    trad: str,
    han_viet: str,
    radical: str,
    layout_vi: str,
    ids_str: str,
    semantic_part: Optional[str],
    phonetic_part: Optional[str],
    etym_type: Optional[str],
    compounds: List[Dict[str, str]],
) -> str:
    parts: List[str] = []
    if etym_type == "pictophonetic" and semantic_part and phonetic_part:
        sem_hint = RADICAL_HINT_VI.get(semantic_part, f"bộ {semantic_part}")
        parts.append(f"Hình thanh ({ids_str}): gợi nghĩa {sem_hint} + thanh phù {phonetic_part}.")
    elif etym_type == "ideographic" and ids_str != ch:
        parts.append(f"Hội ý ({ids_str}, bố cục {layout_vi.split('(')[0].strip()}).")
    elif ids_str != ch:
        rad_hint = RADICAL_HINT_VI.get(radical, f"bộ {radical}")
        parts.append(f"Cấu tạo {ids_str} ({layout_vi.split('(')[0].strip()}), thuộc {rad_hint}.")
    else:
        parts.append(f"Chữ đơn gốc ({layout_vi.split('(')[0].strip()}), Hán-Việt '{han_viet}'.")

    if compounds:
        c0 = compounds[0]
        parts.append(f"Gặp nhiều nhất trong {c0['word']} ({c0['pinyin']}: {c0['meaning_vi']}).")
    elif trad != ch:
        parts.append(f"Phồn thể là {trad}, âm Hán-Việt '{han_viet}'.")

    return _nfc(" ".join(parts))


def _collect_practice_cjk_chars() -> Set[str]:
    chars: Set[str] = set()
    for f in ADVANCED_SENTENCE_FORMULAS:
        for sl in f["slots"]:
            for opt in sl["options"]:
                for ch in opt["zh"]:
                    if "\u4e00" <= ch <= "\u9fff":
                        chars.add(ch)
    for d in ADVANCED_SCRAMBLE_DRILLS:
        for ch in d["target_zh"]:
            if "\u4e00" <= ch <= "\u9fff":
                chars.add(ch)
    for sc in ADVANCED_SCENARIOS:
        for ph in sc["phrases"]:
            for ch in ph["zh"]:
                if "\u4e00" <= ch <= "\u9fff":
                    chars.add(ch)
    return chars


CURATED_CONTEXT_EXAMPLES: Dict[str, Tuple[str, str, str]] = {
    "课": ("我每天上午都有两节汉语课。", "Wǒ měitiān shàngwǔ dōu yǒu liǎng jié Hànyǔ kè.", "Mỗi sáng tôi đều có hai tiết học tiếng Hán."),
    "戏": ("孩子们很喜欢在公园里做游戏。", "Háizimen hěn xǐhuan zài gōngyuán lǐ zuò yóuxì.", "Bọn trẻ rất thích chơi trò chơi trong công viên."),
    "阿": ("王阿姨今天给我们做了饺子。", "Wáng āyí jīntiān gěi wǒmen zuò le jiǎozi.", "Dì Vương hôm nay đã làm bánh chẻo cho chúng tôi."),
    "否": ("请确认您是否同意这个方案。", "Qǐng quèrèn nín shìfǒu tóngyì zhège fāng'àn.", "Xin xác nhận xem bạn có đồng ý với phương án này không."),
    "乎": ("他几乎每天早上都去跑步。", "Tā jīhū měitiān zǎoshang dōu qù pǎobù.", "Anh ấy hầu như sáng nào cũng đi chạy bộ."),
    "量": ("这款产品的质量非常可靠。", "Zhè kuǎn chǎnpǐn de zhìliàng fēicháng kěkào.", "Chất lượng của sản phẩm này rất đáng tin cậy."),
    "秀": ("她是一位非常优秀的老师。", "Tā shì yí wèi fēicháng yōuxiù de lǎoshī.", "Cô ấy là một giáo viên vô cùng xuất sắc."),
    "脱": ("进屋之前请先脱鞋。", "Jìn wū zhīqián qǐng xiān tuō xié.", "Trước khi vào nhà xin vui lòng cởi giày trước."),
    "创": ("年轻人在这座城市努力创业。", "Niánqīngrén zài zhè zuò chéngshì nǔlì chuàngyè.", "Các bạn trẻ đang nỗ lực khởi nghiệp ở thành phố này."),
    "奇": ("小孩对世界充满了好奇心。", "Xiǎohái duì shìjiè chōngmǎn le hàoqíxīn.", "Trẻ nhỏ tràn đầy sự tò mò với thế giới."),
    "拾": ("出门前请把房间收拾干净。", "Chūmén qián qǐng bǎ fángjiān shōushi gānjìng.", "Trước khi ra ngoài hãy thu dọn phòng cho sạch sẽ."),
    "细": ("请大家仔细阅读这份说明。", "Qǐng dàjiā zǐxì yuèdú zhè fèn shuōmíng.", "Mời mọi người đọc kỹ bản hướng dẫn này."),
    "核": ("请再核对一下账单上的数字。", "Qǐng zài héduì yíxià zhàngdān shàng de shùzì.", "Xin hãy đối chiếu lại con số trên hóa đơn một lần nữa."),
    "盆": ("阳台上摆着几盆盛开的鲜花。", "Yángtái shàng bǎi zhe jǐ pén shèngkāi de xiānhuā.", "Trên ban công đặt mấy chậu hoa tươi đang nở rộ."),
    "挣": ("他每天起早贪黑，努力挣钱养家。", "Tā měitiān qǐzǎo-tānhēi, nǔlì zhèngqián yǎngjiā.", "Anh ấy ngày nào cũng thức khuya dậy sớm, cố gắng kiếm tiền nuôi gia đình."),
    "钻": ("他对这门技术钻研得非常深入。", "Tā duì zhè mén jìshù zuānyán de fēicháng shēnrù.", "Anh ấy nghiên cứu rất sâu về kỹ thuật này."),
    "途": ("这个行业未来很有前途。", "Zhège hángyè wèilái hěn yǒu qiántú.", "Ngành này trong tương lai rất có tiền đồ."),
    "抄": ("考试时绝对不能抄别人的答案。", "Kǎoshì shí juéduì bù néng chāo biérén de dá'àn.", "Khi thi tuyệt đối không được chép đáp án của người khác."),
    "扛": ("他一个人把两大袋米扛上了楼。", "Tā yí ge rén bǎ liǎng dà dài mǐ káng shàng le lóu.", "Một mình anh ấy vác hai bao gạo lớn lên lầu."),
    "抢": ("周末的高铁票很快就被抢光了。", "Zhōumò de gāotiěpiào hěn kuài jiù bèi qiǎngguāng le.", "Vé tàu cao tốc cuối tuần rất nhanh đã bị đặt hết sạch."),
    "乒": ("我周末经常和朋友打乒乓球。", "Wǒ zhōumò jīngcháng hé péngyou dǎ pīngpāngqiú.", "Cuối tuần tôi thường đánh bóng bàn cùng bạn bè."),
    "喇": ("马路上汽车按喇叭的声音很大。", "Mǎlù shàng qìchē àn lǎba de shēngyīn hěn dà.", "Tiếng ô tô bấm còi ngoài đường rất to."),
    "哟": ("哟，好久不见，你最近怎么样？", "Yō, hǎojiǔ bújiàn, nǐ zuìjìn zěnmeyàng?", "Ồ, lâu rồi không gặp, dạo này bạn thế nào?"),
    "尔": ("我周末偶尔会去书店看书。", "Wǒ zhōumò ǒu'ěr huì qù shūdiàn kànshū.", "Cuối tuần tôi thỉnh thoảng đi nhà sách đọc sách."),
    "斯": ("他说话总是很斯文，非常有礼貌。", "Tā shuōhuà zǒngshì hěn sīwen, fēicháng yǒu lǐmào.", "Anh ấy nói chuyện lúc nào cũng rất nhã nhặn và lịch sự."),
    "徘": ("他在门口徘徊了很久才推门进去。", "Tā zài ménkǒu páihuái le hěn jiǔ cái tuīmén jìnqù.", "Anh ấy đi đi lại lại trước cửa rất lâu mới đẩy cửa bước vào."),
    "簸": ("山路有点儿颠簸，请系好安全带。", "Shānlù yǒudiǎnr diānbǒ, qǐng jìhǎo ānquándài.", "Đường núi hơi xóc, xin vui lòng thắt chặt dây an toàn."),
    "趟": ("我昨天去了一趟超市。", "Wǒ zuótiān qù le yí tàng chāoshì.", "Hôm qua tôi đã đi một chuyến ra siêu thị."),
    "扔": ("请把垃圾扔进垃圾桶里。", "Qǐng bǎ lājī rēng jìn lājītǒng lǐ.", "Xin hãy vứt rác vào trong thùng rác."),
    "亿": ("中国有十四亿多人口。", "Zhōngguó yǒu shísì yì duō rénkǒu.", "Trung Quốc có hơn 1,4 tỷ dân."),
    "倍": ("今年的销量比去年增长了两倍。", "Jīnnián de xiāoliàng bǐ qùnián zēngzhǎng le liǎng bèi.", "Doanh số năm nay tăng gấp đôi so với năm ngoái."),
    "俩": ("我们俩从小就是好朋友。", "Wǒmen liǎ cóngxiǎo jiù shì hǎo péngyou.", "Hai đứa chúng tôi từ nhỏ đã là bạn thân."),
    "躺": ("他太累了，躺在沙发上睡着了。", "Tā tài lèi le, tǎng zài shāfā shàng shuìzháo le.", "Anh ấy mệt quá, nằm trên ghế sô-pha ngủ thiếp đi."),
    "腰": ("久坐对腰不好，要经常起来活动。", "Jiǔzuò duì yāo bù hǎo, yào jīngcháng qǐlái huódòng.", "Ngồi lâu không tốt cho thắt lưng, nên thường xuyên đứng dậy vận động."),
    "狗": ("邻居养了一只非常可爱的小狗。", "Línjū yǎng le yì zhī fēicháng kě'ài de xiǎogǒu.", "Hàng xóm nuôi một chú chó con rất dễ thương."),
    "踢": ("周末我们经常一起去公园踢足球。", "Zhōumò wǒmen jīngcháng yìqǐ qù gōngyuán tī zúqiú.", "Cuối tuần chúng tôi thường cùng nhau ra công viên đá bóng."),
    "某": ("这件事情发生在某一个下雨的晚上。", "Zhè jiàn shìqing fāshēng zài mǒu yí ge xiàyǔ de wǎnshang.", "Chuyện này xảy ra vào một buổi tối trời mưa nào đó."),
    "瘦": ("最近你坚持锻炼，看起来瘦了不少。", "Zuìjìn nǐ jiānchí duànliàn, kàn qǐlái shòu le bùshǎo.", "Gần đây bạn kiên trì tập luyện, trông gầy đi khá nhiều."),
    "唉": ("唉，今天怎么又下雨了呢？", "Āi, jīntiān zěnme yòu xiàyǔ le ne?", "Chao ôi, sao hôm nay trời lại mưa nữa rồi?"),
    "骂": ("遇到问题要冷静沟通，不要随便骂人。", "Yùdào wèntí yào lěngjìng gōutōng, búyào suíbiàn màrén.", "Gặp vấn đề cần bình tĩnh trao đổi, đừng tùy tiện mắng người."),
    "吨": ("这艘货船可以装运几千吨货物。", "Zhè sōu huòchuán kěyǐ zhuāngyùn jǐqiān dūn huòwù.", "Con tàu chở hàng này có thể chở vài nghìn tấn hàng hóa."),
    "膜": ("睡前敷一片面膜可以让皮肤更水润。", "Shuìqián fū yí piàn miànmó kěyǐ ràng pífū gèng shuǐrùn.", "Đắp một miếng mặt nạ trước khi ngủ giúp da ẩm mượt hơn."),
    "腮": ("小宝宝笑起来腮帮子圆鼓鼓的。", "Xiǎo bǎobao xiào qǐlái sāibāngzi yuángǔgǔ de.", "Em bé cười lên trông hai má phúng phính."),
    "叭": ("唵嘛呢叭咪吽。", "Ǎn ma ne ba mī hōng.", "Câu thần chú tiếng Phạn 'Úm ma ni bát mê hồng' (chữ 叭 dùng để phiên âm 'ba')."),
}


def _short_vi_gloss(raw: str) -> str:
    head = raw.split(";")[0].split("(")[0].strip().rstrip(".")
    if not head:
        head = raw.strip()
    return head[0].lower() + head[1:] if len(head) > 1 else head.lower()


_TATOEBA_PATH = WORKSPACE_ROOT / "data" / "curated" / "tatoeba_examples.json"
_TATOEBA_CACHE: Optional[Dict[str, Dict[str, str]]] = None


def _load_tatoeba_examples() -> Dict[str, Dict[str, str]]:
    global _TATOEBA_CACHE
    if _TATOEBA_CACHE is not None:
        return _TATOEBA_CACHE
    if _TATOEBA_PATH.exists():
        try:
            payload = json.loads(_TATOEBA_PATH.read_text(encoding="utf-8"))
            ex = payload.get("examples")
            if isinstance(ex, dict):
                _TATOEBA_CACHE = ex
                return _TATOEBA_CACHE
        except Exception:
            pass
    _TATOEBA_CACHE = {}
    return _TATOEBA_CACHE


def _build_contextual_example(
    *,
    ch: str,
    pinyin: str,
    han_viet: str,
    meaning_vi: str,
    compounds: List[Dict[str, str]],
    word_pos_map: Dict[str, List[str]],
) -> Dict[str, str]:
    """Generate a natural, POS-aware contextual Chinese sentence + Vietnamese translation."""
    if ch in CURATED_CONTEXT_EXAMPLES:
        zh, py, vi = CURATED_CONTEXT_EXAMPLES[ch]
        return {"zh": _nfc(zh), "pinyin": _nfc(py), "meaning_vi": _nfc(vi)}

    tatoeba_ex = _load_tatoeba_examples().get(ch)
    if tatoeba_ex and tatoeba_ex.get("zh") and tatoeba_ex.get("meaning_vi") and ch in tatoeba_ex["zh"]:
        return {
            "zh": _nfc(tatoeba_ex["zh"]),
            "pinyin": _nfc(tatoeba_ex["pinyin"]),
            "meaning_vi": _nfc(tatoeba_ex["meaning_vi"]),
        }

    variant_idx = ord(ch) % 3
    if compounds:
        c0 = compounds[0]
        w = c0["word"]
        w_py = c0["pinyin"]
        w_vi = _short_vi_gloss(c0["meaning_vi"])
        pos_list = word_pos_map.get(w, [])
        primary_pos = pos_list[0] if pos_list else ""

        if primary_pos.startswith("v"):
            templates = (
                (f"大家决定一起{w}。", f"Dàjiā juédìng yìqǐ {w_py}.", f"Mọi người quyết định cùng nhau {w_vi}."),
                (f"我们需要认真{w}这件事。", f"Wǒmen xūyào rènzhēn {w_py} zhè jiàn shì.", f"Chúng ta cần nghiêm túc {w_vi} việc này."),
                (f"他已经开始{w}了。", f"Tā yǐjīng kāishǐ {w_py} le.", f"Anh ấy đã bắt đầu {w_vi} rồi."),
            )
            zh, py, vi = templates[variant_idx]
        elif primary_pos.startswith("a") or primary_pos == "b":
            templates = (
                (f"这个方案看起来非常{w}。", f"Zhège fāng'àn kàn qǐlái fēicháng {w_py}.", f"Phương án này trông có vẻ rất {w_vi}."),
                (f"大家都觉得结果很{w}。", f"Dàjiā dōu juéde jiéguǒ hěn {w_py}.", f"Mọi người đều thấy kết quả rất {w_vi}."),
                (f"这里的环境十分{w}。", f"Zhèlǐ de huánjìng shífēn {w_py}.", f"Môi trường ở đây vô cùng {w_vi}."),
            )
            zh, py, vi = templates[variant_idx]
        elif primary_pos == "d":
            templates = (
                (f"他{w}完成了今天的计划。", f"Tā {w_py} wánchéng le jīntiān de jìhuà.", f"Anh ấy đã {w_vi} hoàn thành kế hoạch hôm nay."),
                (f"我们{w}再讨论一下细节吧。", f"Wǒmen {w_py} zài tǎolùn yíxià xìjié ba.", f"Chúng ta {w_vi} thảo luận thêm chi tiết nhé."),
                (f"事情{w}比想象中顺利。", f"Shìqing {w_py} bǐ xiǎngxiàng zhōng shùnlì.", f"Mọi việc {w_vi} thuận lợi hơn tưởng tượng."),
            )
            zh, py, vi = templates[variant_idx]
        elif primary_pos == "t":
            zh = f"我们{w}再仔细商量一下吧。"
            py = f"Wǒmen {w_py} zài zǐxì shāngliang yíxià ba."
            vi = f"Chúng ta hãy bàn kỹ lại vào lúc {w_vi} nhé."
        elif primary_pos in ("ns", "nr", "nz"):
            zh = f"我有机会很想去了解{w}。"
            py = f"Wǒ yǒu jīhuì hěn xiǎng qù liǎojiě {w_py}."
            vi = f"Có cơ hội tôi rất muốn tìm hiểu về {c0['meaning_vi'].split(';')[0].strip()}."
        elif primary_pos in ("c", "p"):
            zh = f"在表达中，常会用“{w}”来连接前后意思。"
            py = f"Zài biǎodá zhōng, cháng huì yòng \"{w_py}\" lái liánjiē qiánhòu yìsi."
            vi = f"Khi diễn đạt, người ta thường dùng \"{w}\" ({w_vi}) để nối ý trước sau."
        else:
            # Default: noun / substantive compound
            templates = (
                (f"今天的{w}对大家很有帮助。", f"Jīntiān de {w_py} duì dàjiā hěn yǒu bāngzhù.", f"{c0['meaning_vi'].split(';')[0].strip()} hôm nay rất có ích cho mọi người."),
                (f"你能给我介绍一下这个{w}吗？", f"Nǐ néng gěi wǒ jièshào yíxià zhège {w_py} ma?", f"Bạn có thể giới thiệu cho tôi về {w_vi} này không?"),
                (f"我对这个{w}非常感兴趣。", f"Wǒ duì zhège {w_py} fēicháng gǎn xìngqù.", f"Tôi rất hứng thú với {w_vi} này."),
            )
            zh, py, vi = templates[variant_idx]
        return {"zh": _nfc(zh), "pinyin": _nfc(py), "meaning_vi": _nfc(vi)}

    return {
        "zh": _nfc(f"请记住“{ch}”这个字的读音和写法。"),
        "pinyin": _nfc(f"Qǐng jìzhù \"{ch}\" ({pinyin}) zhège zì de dúyīn hé xiěfǎ."),
        "meaning_vi": _nfc(f"Hãy ghi nhớ cách đọc ({pinyin}, Hán-Việt: {han_viet}) và cách viết chữ {ch}: {meaning_vi}."),
    }


def build_and_export() -> int:
    core_chars, boost_chars = _load_existing_chars()
    existing_600 = core_chars | boost_chars

    mm = _load_makemeahanzi()
    cjkvi_ids = _load_cjkvi_ids()
    trad_v, z_v, unihan_vn, unihan_defn, _ = _load_unihan()
    hv_map = _load_hanviet_csv()
    stroke_chars = {p.stem for p in STROKE_PKG_DIR.glob("*.json") if len(p.stem) == 1}
    hsk_vocab = json.loads((RAW_DIR / "hsk_vocab" / "complete.min.json").read_text(encoding="utf-8"))

    # Index official HSK levels, frequency, single-char glosses, POS tags, and multi-char compounds
    char_best: Dict[str, Tuple[int, int]] = {}
    single_hsk_info: Dict[str, Tuple[str, str]] = {}  # ch -> (pinyin, en_meaning)
    compounds_by_char: Dict[str, List[Tuple[int, int, str, str, str]]] = {}  # ch -> [(lv, q, word, py, en)]
    word_pos_map: Dict[str, List[str]] = {}

    for item in hsk_vocab:
        s = _nfc(str(item.get("s", "")).strip())
        if not s:
            continue
        pos_list = [str(p).lower() for p in (item.get("p") or []) if p]
        if pos_list and s not in word_pos_map:
            word_pos_map[s] = pos_list
        levels = item.get("l", [])
        q = int(item.get("q") or 999999)
        best_lv = 7
        for lv in levels:
            if isinstance(lv, str) and len(lv) >= 2 and lv[0] in ("o", "n") and lv[1].isdigit():
                best_lv = min(best_lv, int(lv[1]))
        forms = item.get("f") or []
        if not forms:
            continue
        # Prefer primary modern non-surname, non-variant form (aligned with Make Me a Hanzi primary pinyin for single chars)
        pref_py = ""
        if len(s) == 1 and s in mm and mm[s].get("pinyin"):
            pref_py = str(mm[s]["pinyin"][0]).strip().lower()
        chosen_form, meanings_list = _choose_best_hsk_form(forms, preferred_py=pref_py)
        if not chosen_form:
            continue

        py_raw = str((chosen_form.get("i") or {}).get("y") or "").strip()
        en_raw = "; ".join(meanings_list[:3]).strip()

        cjk_in_s = [c for c in s if "\u4e00" <= c <= "\u9fff"]
        if len(s) == 1 and len(cjk_in_s) == 1 and py_raw and en_raw:
            is_pure_surname = py_raw[0].isupper()
            if s not in single_hsk_info and not is_pure_surname:
                single_hsk_info[s] = (py_raw.split()[0].lower(), en_raw)

        for ch in set(cjk_in_s):
            prev = char_best.get(ch)
            if prev is None or (best_lv, q) < prev:
                char_best[ch] = (best_lv, q)
            # Only index substantive (non-variant-only) compounds
            if 2 <= len(s) <= 4 and len(cjk_in_s) == len(s) and py_raw and en_raw:
                compounds_by_char.setdefault(ch, []).append((best_lv, q, s, py_raw, en_raw))

    # Select exact 1,900 strictly disjoint simplified HSK characters
    ranked_cands: List[Tuple[int, int, str]] = []
    for ch, (lv, q) in char_best.items():
        if ch in existing_600:
            continue
        if ch not in stroke_chars or ch not in mm:
            continue
        if not mm[ch].get("pinyin"):
            continue
        ranked_cands.append((lv, q, ch))

    ranked_cands.sort()
    if len(ranked_cands) < 1900:
        raise RuntimeError(f"Expected >= 1,900 HSK candidates, got {len(ranked_cands)}")
    selected_1900 = ranked_cands[:1900]

    # Pre-collect all English glosses (characters + top 2 compounds) for batched translation
    raw_items: List[Dict[str, Any]] = []
    en_to_translate: Set[str] = set()

    for idx, (lv, q, ch) in enumerate(selected_1900):
        wave = 3 if idx < 600 else 4
        mm_obj = mm[ch]
        trads_list: List[str] = []
        for src_map in (trad_v, z_v):
            raw_v = src_map.get(ch, "")
            for tok in raw_v.split():
                if tok.startswith("U+"):
                    tc = chr(int(tok[2:], 16))
                    if tc != ch and tc not in trads_list:
                        trads_list.append(tc)
        trad = trads_list[0] if trads_list else ch
        all_trads = [trad, ch] + [t for t in trads_list[1:] if t not in (trad, ch)]

        # Choose most common modern Pinyin (prefer lowercase non-surname HSK reading if valid, else Make Me a Hanzi)
        mm_py = _nfc(str(mm_obj["pinyin"][0]).strip().lower())
        hsk_py = single_hsk_info.get(ch, ("", ""))[0].lower()
        chosen_py = mm_py
        if hsk_py:
            try:
                py_num_test, _, _, _ = parse_pinyin_parts(hsk_py)
                if re.match(r"^[a-züê]+[1-5]$", py_num_test):
                    chosen_py = _nfc(hsk_py)
            except Exception:
                pass

        py_num, tone, initial, final = parse_pinyin_parts(chosen_py)
        if not re.match(r"^[a-züê]+[1-5]$", py_num):
            chosen_py = mm_py
            py_num, tone, initial, final = parse_pinyin_parts(chosen_py)

        han_viet = _resolve_hanviet(ch, all_trads, chosen_py, hv_map, unihan_vn)
        en_gloss = ""
        for raw_cand in (
            single_hsk_info.get(ch, ("", ""))[1],
            str(mm_obj.get("definition") or ""),
            unihan_defn.get(ch) or "",
            unihan_defn.get(trad) or "",
        ):
            if raw_cand:
                cleaned_cand = _clean_english_gloss(raw_cand, max_clauses=3)
                if cleaned_cand:
                    en_gloss = cleaned_cand
                    break
        if en_gloss and ch not in CURATED_CHAR_MEANING_VI:
            en_to_translate.add(en_gloss)
        en_def_raw = en_gloss or str(mm_obj.get("definition") or "")

        # Pick top 2 real HSK compound words containing ch (skip compounds with empty cleaned gloss)
        raw_cws = compounds_by_char.get(ch, [])
        raw_cws.sort(key=lambda x: (x[0], x[1], len(x[2])))
        seen_w: Set[str] = set()
        picked_cws: List[Tuple[str, str, str]] = []
        for _, _, word, w_py, w_en in raw_cws:
            if word in seen_w:
                continue
            w_en_clean = _clean_english_gloss(w_en, max_clauses=2)
            if not w_en_clean and word not in CURATED_COMPOUND_MEANING_VI:
                continue
            seen_w.add(word)
            if w_en_clean and word not in CURATED_COMPOUND_MEANING_VI:
                en_to_translate.add(w_en_clean)
            picked_cws.append((word, _nfc(w_py.replace(" ", "")), w_en_clean))
            if len(picked_cws) >= 2:
                break

        ids_str, layout_vi = _safe_ids_and_layout(ch, mm_obj, cjkvi_ids)
        radical = _nfc(str(mm_obj.get("radical") or ch))
        etym = mm_obj.get("etymology") or {}
        etym_type = etym.get("type") if isinstance(etym, dict) else None
        semantic_part = _nfc(str(etym["semantic"])) if isinstance(etym, dict) and etym.get("semantic") else None
        phonetic_part = _nfc(str(etym["phonetic"])) if isinstance(etym, dict) and etym.get("phonetic") else None
        if not semantic_part and not phonetic_part:
            semantic_part = radical
        stroke_count = get_stroke_count(ch)
        hsk_level = min(6, max(1, lv))

        raw_items.append({
            "char": ch,
            "traditional": trad,
            "wave": wave,
            "topic_id": "",
            "hsk_level": hsk_level,
            "pinyin": chosen_py,
            "pinyin_numbered": py_num,
            "tone": tone,
            "initial": initial,
            "final": final,
            "han_viet": han_viet,
            "stroke_count": stroke_count,
            "radical": radical,
            "ids": ids_str,
            "layout_vi": layout_vi,
            "semantic_part": semantic_part,
            "phonetic_part": phonetic_part,
            "_etym_type": etym_type,
            "_en_gloss": en_gloss,
            "_en_full": f"{en_def_raw} {' '.join(c[2] for c in picked_cws)}",
            "_picked_cws": picked_cws,
            "_freq": q,
        })

    vi_cache = _ensure_vi_translations(en_to_translate)

    # Finalize Vietnamese meanings, compounds, and structural tips
    wave3_items: List[Dict[str, Any]] = []
    wave4_items: List[Dict[str, Any]] = []
    for item in raw_items:
        if item["char"] in CURATED_CHAR_MEANING_VI:
            meaning_vi = _nfc(CURATED_CHAR_MEANING_VI[item["char"]])
        else:
            meaning_vi = _clean_vi_gloss(vi_cache.get(item["_en_gloss"], item["_en_gloss"]), item["han_viet"])
        compounds_final: List[Dict[str, str]] = []
        for word, w_py, w_en in item["_picked_cws"]:
            if word in CURATED_COMPOUND_MEANING_VI:
                w_vi = _nfc(CURATED_COMPOUND_MEANING_VI[word])
            else:
                w_vi = _clean_vi_gloss(vi_cache.get(w_en, w_en), word)
            compounds_final.append({
                "word": word,
                "pinyin": w_py,
                "meaning_vi": w_vi,
            })

        item["meaning_vi"] = meaning_vi
        item["compounds"] = compounds_final
        rad_hint = RADICAL_HINT_VI.get(item["radical"])
        etym_dict, etym_compact = build_compact_etymology(
            char=item["char"],
            meaning_vi=meaning_vi,
            han_viet=item["han_viet"],
            ids_str=item["ids"],
            radical=item["radical"],
            etym_type=item["_etym_type"],
            semantic_part=item["semantic_part"],
            phonetic_part=item["phonetic_part"],
            radical_hint_vi=rad_hint,
        )
        item["etymology"] = etym_dict
        item["etymology_compact"] = etym_compact
        item["example"] = _build_contextual_example(
            ch=item["char"],
            pinyin=item["pinyin"],
            han_viet=item["han_viet"],
            meaning_vi=meaning_vi,
            compounds=compounds_final,
            word_pos_map=word_pos_map,
        )
        readings = get_polyphone_readings(item["char"])
        if readings:
            item["readings"] = readings
        item["tip_vi"] = _build_tip_vi(
            item["char"],
            item["traditional"],
            item["han_viet"],
            item["radical"],
            item["layout_vi"],
            item["ids"],
            item["semantic_part"],
            item["phonetic_part"],
            item["_etym_type"],
            compounds_final,
        )
        if item["wave"] == 3:
            wave3_items.append(item)
        else:
            wave4_items.append(item)

    assert len(wave3_items) == 600, f"Expected 600 wave3 items, got {len(wave3_items)}"
    assert len(wave4_items) == 1300, f"Expected 1300 wave4 items, got {len(wave4_items)}"

    w3_buckets = _assign_topics(wave3_items, WAVE3_TOPICS)
    w4_buckets = _assign_topics(wave4_items, WAVE4_TOPICS)

    def _strip_private(entry: Dict[str, Any]) -> Dict[str, Any]:
        return {k: v for k, v in entry.items() if not k.startswith("_")}

    # Build Wave 3 chunks (3 chunks x 2 topics = 200 chars each, <= 400 KB)
    w3_topic_summaries: List[Dict[str, Any]] = []
    w3_ordered_entries: List[Dict[str, Any]] = []
    for t in WAVE3_TOPICS:
        tid = t["id"]
        entries = [_strip_private(x) for x in w3_buckets[tid]]
        w3_ordered_entries.extend(entries)
        w3_topic_summaries.append({
            "id": tid,
            "wave": 3,
            "order": t["order"],
            "badge_vi": _nfc(t["badge_vi"]),
            "title_vi": _nfc(t["title_vi"]),
            "goal_vi": _nfc(t["goal_vi"]),
            "char_count": len(entries),
            "chars": [e["char"] for e in entries],
        })

    # Build Wave 4 chunks (6 chunks, ~217 chars each, <= 400 KB)
    w4_topic_summaries: List[Dict[str, Any]] = []
    w4_ordered_entries: List[Dict[str, Any]] = []
    for t in WAVE4_TOPICS:
        tid = t["id"]
        entries = [_strip_private(x) for x in w4_buckets[tid]]
        w4_ordered_entries.extend(entries)
        w4_topic_summaries.append({
            "id": tid,
            "wave": 4,
            "order": t["order"],
            "badge_vi": _nfc(t["badge_vi"]),
            "title_vi": _nfc(t["title_vi"]),
            "goal_vi": _nfc(t["goal_vi"]),
            "char_count": len(entries),
            "chars": [e["char"] for e in entries],
        })

    # Validate advanced scramble drills strictly
    for drill in ADVANCED_SCRAMBLE_DRILLS:
        joined = "".join(drill["tokens"])
        if joined != drill["target_zh"]:
            raise ValueError(f"Advanced drill {drill['id']}: tokens != target_zh")
        if sorted(drill["tokens"]) != sorted(drill["shuffled"]):
            raise ValueError(f"Advanced drill {drill['id']}: shuffled mismatch")
        if drill["tokens"] == drill["shuffled"]:
            raise ValueError(f"Advanced drill {drill['id']}: shuffled equals answer")

    curated_out = WORKSPACE_ROOT / "data" / "curated" / "expansion"
    public_out = WORKSPACE_ROOT / "app" / "public" / "data"
    strokes_out = public_out / "strokes"
    strokes_out.mkdir(parents=True, exist_ok=True)

    # Clean stale wave3/wave4 chunk files before writing
    for d in (curated_out, public_out):
        if d.exists():
            for stale in (*d.glob("wave3_chunk_*.json"), *d.glob("wave4_chunk_*.json")):
                stale.unlink()

    # Split Wave 3 into 4 chunks of 150 chars (strictly <= 400 KB)
    w3_chunk_urls: List[str] = []
    w3_chunk_size = 150
    for c_idx, start in enumerate(range(0, len(w3_ordered_entries), w3_chunk_size)):
        slice_entries = w3_ordered_entries[start : start + w3_chunk_size]
        fname = f"wave3_chunk_{c_idx + 1:02d}.json"
        w3_chunk_urls.append(f"/data/{fname}")
        payload = {
            "schema_version": "1.0.0",
            "wave": 3,
            "chunk_index": c_idx + 1,
            "entries": slice_entries,
        }
        sz = _write_json_nfc(curated_out / fname, payload)
        _write_json_nfc(public_out / fname, payload)
        print(f"[WAVE3] {fname}: {sz / 1024:.2f} KB ({len(slice_entries)} chars)")

    # Split Wave 4 into 9 chunks (~145 chars each, strictly <= 400 KB)
    w4_chunk_urls: List[str] = []
    w4_chunk_size = 145
    for c_idx, start in enumerate(range(0, len(w4_ordered_entries), w4_chunk_size)):
        slice_entries = w4_ordered_entries[start : start + w4_chunk_size]
        fname = f"wave4_chunk_{c_idx + 1:02d}.json"
        w4_chunk_urls.append(f"/data/{fname}")
        payload = {
            "schema_version": "1.0.0",
            "wave": 4,
            "chunk_index": c_idx + 1,
            "entries": slice_entries,
        }
        sz = _write_json_nfc(curated_out / fname, payload)
        _write_json_nfc(public_out / fname, payload)
        print(f"[WAVE4] {fname}: {sz / 1024:.2f} KB ({len(slice_entries)} chars)")

    # Export expansion_practice.json
    practice_payload = {
        "schema_version": "1.0.0",
        "formulas": ADVANCED_SENTENCE_FORMULAS,
        "scramble_drills": ADVANCED_SCRAMBLE_DRILLS,
        "scenarios": ADVANCED_SCENARIOS,
    }
    sz_pr = _write_json_nfc(curated_out / "expansion_practice.json", practice_payload)
    _write_json_nfc(public_out / "expansion_practice.json", practice_payload)
    print(f"[EXPANSION] expansion_practice.json: {sz_pr / 1024:.2f} KB")

    # Export expansion_manifest.json
    manifest_payload = {
        "schema_version": "1.0.0",
        "title_vi": "Kho Mở Rộng Toàn Trình — Chặng 3 (+600 Chữ) & Chặng 4 (+1.300 Chữ)",
        "description_vi": (
            "Hoàn thiện trọn bộ lộ trình 2.500 chữ Hán thông dụng (HSK 1–6, phủ ~98% văn bản hiện đại) "
            "với đầy đủ âm Hán-Việt chuẩn, phân tách cấu tạo IDS, từ ghép thực tế và luyện viết nét cục bộ."
        ),
        "core_characters": len(core_chars),
        "wave2_characters": len(boost_chars),
        "wave3_characters": len(w3_ordered_entries),
        "wave4_characters": len(w4_ordered_entries),
        "total_roadmap_characters": (
            len(core_chars) + len(boost_chars) + len(w3_ordered_entries) + len(w4_ordered_entries)
        ),
        "practice_data": "/data/expansion_practice.json",
        "waves": [
            {
                "wave": 3,
                "id": "tier_3_independent",
                "badge_vi": "Chặng 3 · 600 chữ · HSK 4",
                "title_vi": "Sống Tự Lập & Công Việc Tại Trung Quốc (600 → 1.200 chữ)",
                "goal_vi": "Xử lý trôi chảy ngân hàng, thuê nhà, công sở, Taobao/Meituan và giao tiếp sâu hằng ngày.",
                "char_count": len(w3_ordered_entries),
                "cumulative_chars": len(core_chars) + len(boost_chars) + len(w3_ordered_entries),
                "coverage_pct": 91,
                "chunks": w3_chunk_urls,
                "topics": w3_topic_summaries,
            },
            {
                "wave": 4,
                "id": "tier_4_fluent",
                "badge_vi": "Chặng 4 · 1.300 chữ · HSK 5–6",
                "title_vi": "Thành Thạo Đọc Báo, Xem Phim & Chuyên Sâu (1.200 → 2.500 chữ)",
                "goal_vi": "Đọc báo thời sự, phụ đề phim, sách kỹ năng, hợp đồng và thành ngữ văn viết như người bản xứ.",
                "char_count": len(w4_ordered_entries),
                "cumulative_chars": (
                    len(core_chars) + len(boost_chars) + len(w3_ordered_entries) + len(w4_ordered_entries)
                ),
                "coverage_pct": 98,
                "chunks": w4_chunk_urls,
                "topics": w4_topic_summaries,
            },
        ],
    }
    sz_mf = _write_json_nfc(curated_out / "expansion_manifest.json", manifest_payload)
    _write_json_nfc(public_out / "expansion_manifest.json", manifest_payload)
    print(f"[EXPANSION] expansion_manifest.json: {sz_mf / 1024:.2f} KB")

    # Export local stroke JSONs for all 1,900 new chars + practice CJK chars
    all_new_chars = {e["char"] for e in w3_ordered_entries} | {e["char"] for e in w4_ordered_entries}
    if len(all_new_chars) != 1900:
        raise ValueError(f"Expected 1,900 unique new chars, got {len(all_new_chars)}")
    if all_new_chars & existing_600:
        raise ValueError(f"Overlap with existing 600 chars: {all_new_chars & existing_600}")

    stroke_targets = all_new_chars | _collect_practice_cjk_chars()
    exported_new = 0
    for ch in sorted(stroke_targets):
        src_stroke = STROKE_PKG_DIR / f"{ch}.json"
        if not src_stroke.exists():
            raise ValueError(f"Missing hanzi-writer-data stroke JSON for {ch!r}")
        dest_stroke = strokes_out / f"{ch}.json"
        if not dest_stroke.exists():
            raw_bytes = _nfc(src_stroke.read_text(encoding="utf-8")).encode("utf-8")
            if len(raw_bytes) > MAX_PUBLIC_JSON_BYTES:
                raise ValueError(f"Stroke JSON exceeds 400 KB: {ch!r}")
            dest_stroke.write_bytes(raw_bytes)
            exported_new += 1

    print(
        f"[EXPANSION] Exported {len(w3_ordered_entries)} Wave 3 + {len(w4_ordered_entries)} Wave 4 "
        f"= {len(all_new_chars)} new chars (total live roadmap = {len(existing_600) + len(all_new_chars)} chars). "
        f"Exported {exported_new} new local stroke JSONs."
    )
    print("RESULT: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(build_and_export())
