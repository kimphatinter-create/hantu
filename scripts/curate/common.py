"""Shared helper utilities for building the 30-day (200 Hanzi) curated dataset."""

from __future__ import annotations

import json
import sys
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

WORKSPACE_ROOT = Path(__file__).resolve().parent.parent.parent
SCRIPTS_DIR = WORKSPACE_ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from ids_parser import parse_ids  # noqa: E402

STROKE_DATA_DIR = WORKSPACE_ROOT / "app" / "node_modules" / "hanzi-writer-data"

LUC_THU_LABELS: Dict[str, str] = {
    "tuong_hinh": "Tượng hình (Vẽ dáng vật)",
    "chi_su": "Chỉ sự (Ký hiệu ý trừu tượng)",
    "hoi_y": "Hội ý (Ghép hình tạo nghĩa)",
    "hinh_thanh": "Hình thanh (Nghĩa phù + Thanh phù)",
    "chuyen_chu": "Chuyển chú (Mở rộng nghĩa gốc)",
    "gia_ta": "Giả tá (Mượn âm viết nghĩa mới)",
}

ROLE_LABELS: Dict[str, str] = {
    "semantic": "Nghĩa phù (Mảnh gợi nghĩa)",
    "phonetic": "Thanh phù (Mảnh gợi âm)",
    "iconic": "Hình vẽ gốc (Tượng hình)",
    "distinguishing": "Nét chỉ sự (Đánh dấu ý)",
    "corrupted": "Biến dạng Lệ biến",
}

STAGE_META: Tuple[Tuple[str, str, str], ...] = (
    ("giap_cot", "Giáp cốt văn", "Nhà Thương"),
    ("kim_van", "Kim văn", "Nhà Chu"),
    ("tieu_trien", "Tiểu triện", "Nhà Tần"),
    ("le_thu", "Lệ thư", "Nhà Hán"),
    ("khai_thu", "Khải thư", "Hiện đại"),
)

_PINYIN_TONE_MAP: Dict[str, Tuple[str, int]] = {
    "ā": ("a", 1), "á": ("a", 2), "ǎ": ("a", 3), "à": ("a", 4),
    "ē": ("e", 1), "é": ("e", 2), "ě": ("e", 3), "è": ("e", 4),
    "ī": ("i", 1), "í": ("i", 2), "ǐ": ("i", 3), "ì": ("i", 4),
    "ō": ("o", 1), "ó": ("o", 2), "ǒ": ("o", 3), "ò": ("o", 4),
    "ū": ("u", 1), "ú": ("u", 2), "ǔ": ("u", 3), "ù": ("u", 4),
    "ǖ": ("ü", 1), "ǘ": ("ü", 2), "ǚ": ("ü", 3), "ǜ": ("ü", 4),
}

_INITIALS_ORDERED: Tuple[str, ...] = (
    "zh", "ch", "sh",
    "b", "p", "m", "f", "d", "t", "n", "l",
    "g", "k", "h", "j", "q", "x", "r", "z", "c", "s", "y", "w",
)


def parse_pinyin_parts(pinyin: str) -> Tuple[str, int, str, str]:
    """Return (pinyin_numbered, tone, initial, final) strictly synchronized with diacritics."""
    py = unicodedata.normalize("NFC", pinyin.strip())
    tone = 5
    plain_chars: List[str] = []
    for ch in py.lower():
        if ch in _PINYIN_TONE_MAP:
            base, t = _PINYIN_TONE_MAP[ch]
            tone = t
            plain_chars.append(base)
        else:
            plain_chars.append(ch)
    base_syllable = "".join(plain_chars)
    pinyin_numbered = f"{base_syllable}{tone}"

    initial = ""
    final = base_syllable
    for cand in _INITIALS_ORDERED:
        if base_syllable.startswith(cand) and len(base_syllable) > len(cand):
            initial = cand
            final = base_syllable[len(cand):]
            break
    return pinyin_numbered, tone, initial, final


def get_stroke_data(char: str) -> Dict[str, Any]:
    path = STROKE_DATA_DIR / f"{char}.json"
    if not path.exists():
        raise FileNotFoundError(f"Missing hanzi-writer-data JSON for {char!r}: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def get_stroke_count(char: str) -> int:
    return len(get_stroke_data(char)["strokes"])


# Verified stroke-index partitions (0-based, matching Make Me a Hanzi `medians`)
# for 3-component characters, characters without `radStrokes`, and merged/special structures.
EXPLICIT_STROKE_PARTITIONS: Dict[str, List[List[int]]] = {
    "老": [[0, 1, 2, 3], [4, 5]],
    "师": [[0, 1], [2, 3, 4, 5]],
    "半": [[0, 1], [2, 3, 4]],
    "买": [[0], [1, 2, 3, 4, 5]],
    "真": [[0, 1], [2, 3, 4, 5, 6, 7, 8, 9]],
    "走": [[0, 1, 2], [3, 4, 5, 6]],
    "再": [[0], [1, 2, 3, 4, 5]],
    "里": [[0, 1, 2, 3], [4, 5, 6]],
    "风": [[0, 1], [2, 3]],
    "爱": [[0, 1, 2, 3], [4, 5], [6, 7, 8, 9]],
    "同": [[0, 1], [2], [3, 4, 5]],
    "候": [[0, 1], [2], [3, 4, 5, 6, 7, 8, 9]],
    "两": [[0], [1, 2], [3, 4, 5, 6]],
    "前": [[0, 1, 2], [3, 4, 5, 6], [7, 8]],
    "后": [[0, 1], [2], [3, 4, 5]],
    "南": [[0, 1], [2, 3], [4, 5, 6, 7, 8]],
    "学": [[0, 1, 2], [3, 4], [5, 6, 7]],
    "做": [[0, 1], [2, 3, 4, 5, 6], [7, 8, 9, 10]],
    "能": [[0, 1], [2, 3, 4, 5], [6, 7, 8, 9]],
    "觉": [[0, 1, 2], [3, 4], [5, 6, 7, 8]],
    "我": [[0, 2, 3], [1, 4, 5, 6]],
    "茶": [[0, 1, 2], [3, 4, 5, 6, 7, 8]],
    "果": [[0, 1, 2, 3], [4, 5, 6, 7]],
    "贵": [[0, 1, 2, 3, 4], [5, 6, 7, 8]],
    "北": [[0, 1, 2], [3, 4]],
    "在": [[0, 1, 2], [3, 4, 5]],
    "看": [[0, 1, 2, 3], [4, 5, 6, 7, 8]],
    "坐": [[0, 1, 2, 3], [4, 5, 6]],
    "太": [[0, 1, 2], [3]],
    "谢": [[0, 1], [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
    "多": [[0, 1, 2], [3, 4, 5]],
    "朋": [[0, 1, 2, 3], [4, 5, 6, 7]],
    "回": [[0, 1, 5], [2, 3, 4]],
    "因": [[0, 1, 5], [2, 3, 4]],
    "国": [[0, 1, 7], [2, 3, 4, 5, 6]],
    "问": [[0, 1, 2], [3, 4, 5]],
    "间": [[0, 1, 2], [3, 4, 5, 6]],
    "可": [[0, 4], [1, 2, 3]],
}

_RADICAL_EQUIV: Dict[str, set[str]] = {
    "人": {"人", "亻"},
    "水": {"水", "氵"},
    "言": {"言", "讠"},
    "心": {"心", "忄"},
    "手": {"手", "扌"},
    "食": {"食", "饣"},
    "足": {"足", "⻊"},
    "刀": {"刀", "刂"},
    "金": {"金", "钅"},
    "糸": {"糸", "纟"},
    "辵": {"辵", "辶"},
    "阜": {"阜", "阝"},
    "邑": {"邑", "阝"},
    "火": {"火", "灬"},
    "玉": {"玉", "王"},
    "肉": {"肉", "月"},
    "艸": {"艸", "艹"},
    "艹": {"艹", "艸"},
    "爪": {"爪", "爫"},
    "襾": {"襾", "覀", "西"},
    "门": {"门", "門"},
    "马": {"马", "馬"},
    "见": {"见", "見"},
    "贝": {"贝", "貝"},
    "车": {"车", "車"},
    "户": {"户", "戶"},
    "风": {"风", "風"},
}


def _symbol_matches_radical(sym: str, radical_sym: str) -> bool:
    if sym == radical_sym:
        return True
    for group in _RADICAL_EQUIV.values():
        if radical_sym in group and sym in group:
            return True
    return False


def _mean_xy(medians: List[List[List[float]]], indices: List[int]) -> Tuple[float, float]:
    xs: List[float] = []
    ys: List[float] = []
    for idx in indices:
        for pt in medians[idx]:
            xs.append(pt[0])
            ys.append(pt[1])
    return (sum(xs) / len(xs), sum(ys) / len(ys))


def compute_component_stroke_indices(
    char: str,
    ids: str,
    radical_sym: str,
    components: List[Tuple[str, str, str]],
    stroke_data: Dict[str, Any],
) -> List[List[int]]:
    """Derive verified 0-based stroke_indices for every component of `char`."""
    n_strokes = len(stroke_data["strokes"])
    n_comps = len(components)
    if n_comps == 1:
        return [list(range(n_strokes))]

    if char in EXPLICIT_STROKE_PARTITIONS:
        part = EXPLICIT_STROKE_PARTITIONS[char]
        if len(part) != n_comps:
            raise ValueError(f"Explicit stroke partition length mismatch for {char}: {len(part)} != {n_comps}")
        covered = {i for grp in part for i in grp}
        if covered != set(range(n_strokes)):
            raise ValueError(f"Explicit stroke partition for {char} does not cover 0..{n_strokes-1}: {covered}")
        return part

    if n_comps != 2:
        raise ValueError(f"Missing EXPLICIT_STROKE_PARTITIONS entry for {n_comps}-component char {char!r}")

    rad_strokes = sorted(int(i) for i in (stroke_data.get("radStrokes") or []) if 0 <= int(i) < n_strokes)
    other_strokes = [i for i in range(n_strokes) if i not in rad_strokes]
    if not rad_strokes or not other_strokes:
        raise ValueError(f"Unusable radStrokes={rad_strokes} for 2-component char {char!r}; add explicit partition")

    s0, s1 = components[0][0], components[1][0]
    m0 = _symbol_matches_radical(s0, radical_sym)
    m1 = _symbol_matches_radical(s1, radical_sym)

    medians = stroke_data["medians"]
    rx, ry = _mean_xy(medians, rad_strokes)
    ox, oy = _mean_xy(medians, other_strokes)

    op = ids[0] if ids else ""
    if m0 and not m1:
        part = [rad_strokes, other_strokes]
    elif m1 and not m0:
        part = [other_strokes, rad_strokes]
    elif op == "⿰":
        part = [rad_strokes, other_strokes] if rx < ox else [other_strokes, rad_strokes]
    elif op == "⿱":
        part = [rad_strokes, other_strokes] if ry > oy else [other_strokes, rad_strokes]
    else:
        part = [rad_strokes, other_strokes] if rad_strokes[0] < other_strokes[0] else [other_strokes, rad_strokes]

    # Spatial sanity guard for ⿰ (left-right) and ⿱ (top-bottom)
    c0x, c0y = _mean_xy(medians, part[0])
    c1x, c1y = _mean_xy(medians, part[1])
    if op == "⿰" and c0x > c1x + 80:
        raise ValueError(f"Spatial X inversion detected for {char!r} ({ids}): comp0 x={c0x:.1f} > comp1 x={c1x:.1f}")
    if op == "⿱" and c0y < c1y - 80:
        raise ValueError(f"Spatial Y inversion detected for {char!r} ({ids}): comp0 y={c0y:.1f} < comp1 y={c1y:.1f}")

    return part


def make_entry(
    *,
    char: str,
    trad: str,
    hsk: int,
    day: int,
    stage_id: str,
    prereqs: List[str],
    meaning_short: str,
    pinyin: str,
    han_viet: str,
    hv_examples: str,
    pron_tip: str,
    ytenx_bridge: str,
    luc_thu: str,
    orig_meaning: str,
    meaning_evolution: str,
    story: str,
    mnemonic: Optional[str],
    stages: Dict[str, Tuple[bool, str]],
    ids: str,
    radical: Tuple[str, int, str],
    components: List[Tuple[str, str, str]],
    formula_short: str,
    formula: str,
    comp_method: str,
    compounds: List[Tuple[str, str, str, str, str]],
    confusables: List[str],
    pos: str,
    usage_notes: str,
    sentences: List[Tuple[str, str, str, str]],
    stroke_rules: str,
    rule_ids: List[str],
    phonetic_series: Optional[str] = None,
    phonetic_family: Optional[List[str]] = None,
    sources: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Construct a schema-valid Hanzi entry with verified stroke count & IDS layout."""
    py_num, tone, initial, final = parse_pinyin_parts(pinyin)
    parsed_ids = parse_ids(ids)
    stroke_data = get_stroke_data(char)
    stroke_count = len(stroke_data["strokes"])
    stroke_partitions = compute_component_stroke_indices(
        char=char,
        ids=ids,
        radical_sym=radical[0],
        components=components,
        stroke_data=stroke_data,
    )

    evo_list: List[Dict[str, Any]] = []
    for st_key, label_vi, dynasty_vi in STAGE_META:
        avail, note_vi = stages[st_key]
        if avail:
            if st_key == "khai_thu":
                glyph_ref = f"makemeahanzi:{char}"
            elif st_key == "le_thu":
                glyph_ref = f"cuhk_multi_function:le_thu:{trad}"
            else:
                glyph_ref = f"xiaoxue_sinica:{st_key}:{trad}"
        else:
            glyph_ref = None
        evo_list.append({
            "stage": st_key,
            "label_vi": label_vi,
            "dynasty_vi": dynasty_vi,
            "available": avail,
            "glyph_ref": glyph_ref,
            "note_vi": note_vi,
        })

    comp_list = [
        {
            "symbol": sym,
            "role": role,
            "role_label_vi": ROLE_LABELS[role],
            "meaning_or_sound_vi": desc,
            "stroke_indices": stroke_partitions[idx],
        }
        for idx, (sym, role, desc) in enumerate(components)
    ]

    cw_list = [
        {
            "word": w,
            "pinyin": py,
            "han_viet": hv,
            "meaning_vi": m,
            "breakdown_vi": bd,
            "false_friend_warning_vi": None,
        }
        for w, py, hv, m, bd in compounds
    ]

    ex_list = [
        {
            "zh": zh,
            "pinyin": py,
            "meaning_vi": m,
            "grammar_note_vi": g,
        }
        for zh, py, m, g in sentences
    ]

    return {
        "char": char,
        "traditional": trad,
        "hsk_level": hsk,
        "meaning_vi_short": meaning_short,
        "learning_stage": {
            "stage_id": stage_id,
            "lesson_id": f"day_{day:02d}",
            "day": day,
            "prerequisites": prereqs,
        },
        "pronunciation": {
            "pinyin": pinyin,
            "pinyin_numbered": py_num,
            "tone": tone,
            "initial": initial,
            "final": final,
            "han_viet": han_viet,
            "han_viet_example_vi": hv_examples,
            "vietnamese_pronunciation_tip": pron_tip,
            "ytenx_sound_bridge": ytenx_bridge,
        },
        "etymology": {
            "luc_thu": luc_thu,
            "luc_thu_label_vi": LUC_THU_LABELS[luc_thu],
            "original_meaning_vi": orig_meaning,
            "meaning_evolution_vi": meaning_evolution,
            "story_vi": story,
            "mnemonic_vi": mnemonic,
            "evolution_stages": evo_list,
            "sources": sources or ["xiaoxue_sinica", "cuhk_multi_function", "zdic", "makemeahanzi"],
            "verification_status": "cross_checked",
        },
        "structure": {
            "ids": ids,
            "layout_vi": parsed_ids.layout_vi,
            "radical_kangxi": {
                "symbol": radical[0],
                "index": radical[1],
                "name_vi": radical[2],
            },
            "components": comp_list,
            "phonetic_series_id": phonetic_series,
            "phonetic_family_examples": phonetic_family or [],
            "composition_formula_vi": formula,
            "formula_short_vi": formula_short,
            "composition_method_vi": comp_method,
            "compound_words": cw_list,
            "confusable_chars": confusables,
        },
        "usage": {
            "part_of_speech_vi": pos,
            "usage_notes_vi": usage_notes,
            "example_sentences": ex_list,
        },
        "writing": {
            "stroke_count": stroke_count,
            "stroke_order_rules_vi": stroke_rules,
            "applied_rule_ids": rule_ids,
            "hanzi_writer_compatible": True,
            "makemeahanzi_source": True,
        },
    }


# ---------------------------------------------------------------------------
# 38 High-Frequency Polyphones (多音字) — Single Source of Truth (Waves 1–4)
# Each tuple: (pinyin, han_viet, meaning_vi, example_word, example_pinyin, example_meaning_vi)
# ---------------------------------------------------------------------------
_POLYPHONE_SPECS: Dict[str, List[Tuple[str, str, str, str, str, str]]] = {
    "得": [
        ("dé", "Đắc", "Đạt được, nhận được", "得到", "dédào", "Đạt được, nhận được"),
        ("de", "Đắc", "Trợ từ kết cấu nối động từ với bổ ngữ", "觉得", "juéde", "Cảm thấy"),
        ("děi", "Đắc", "Phải, cần phải (khẩu ngữ)", "得去", "děi qù", "Phải đi"),
    ],
    "划": [
        ("huà", "Hoạch", "Vạch định, lên kế hoạch, phân chia", "计划", "jìhuà", "Kế hoạch"),
        ("huá", "Hoa", "Chèo thuyền; có lợi, đáng giá", "划船", "huáchuán", "Chèo thuyền"),
    ],
    "了": [
        ("le", "Liễu", "Trợ từ chỉ hành động đã hoàn thành hoặc thay đổi trạng thái", "吃了", "chīle", "Đã ăn rồi"),
        ("liǎo", "Liễu", "Xong, rõ ràng, có thể/không thể (bổ ngữ khả năng)", "了解", "liǎojiě", "Hiểu rõ, tìm hiểu"),
    ],
    "着": [
        ("zhe", "Trứ", "Trợ từ chỉ trạng thái đang tiếp diễn", "看着", "kànzhe", "Đang nhìn"),
        ("zháo", "Trứ", "Chạm tới, trúng, cảm thấy (ngủ được, lo lắng)", "着急", "zháojí", "Lo lắng, sốt ruột"),
        ("zhuó", "Trước", "Mặc vào, đặt vào, bắt tay vào", "着陆", "zhuólù", "Hạ cánh"),
    ],
    "地": [
        ("dì", "Địa", "Mặt đất, vùng đất, địa điểm", "地铁", "dìtiě", "Tàu điện ngầm"),
        ("de", "Địa", "Trợ từ kết cấu biến tính từ/phó từ thành trạng ngữ", "慢慢地", "mànmande", "Một cách từ từ"),
    ],
    "行": [
        ("xíng", "Hành", "Đi lại, thực hiện; được rồi, ổn", "行李", "xíngli", "Hành lý"),
        ("háng", "Hàng", "Hàng lối, ngành nghề, ngân hàng", "银行", "yínháng", "Ngân hàng"),
    ],
    "长": [
        ("cháng", "Trường", "Dài (chiều dài, thời gian), sở trường", "长城", "Chángchéng", "Vạn Lý Trường Thành"),
        ("zhǎng", "Trưởng", "Lớn lên, mọc; người đứng đầu", "长大", "zhǎngdà", "Lớn lên, trưởng thành"),
    ],
    "还": [
        ("hái", "Hoàn", "Vẫn còn, hơn nữa, khá là", "还是", "háishi", "Hay là; vẫn là"),
        ("huán", "Hoàn", "Trả lại, hoàn trả, quay về", "还钱", "huánqián", "Trả tiền"),
    ],
    "都": [
        ("dōu", "Đô", "Đều, tất cả; thậm chí, đã", "都是", "dōu shì", "Đều là"),
        ("dū", "Đô", "Thủ đô, đô thị lớn", "首都", "shǒudū", "Thủ đô"),
    ],
    "觉": [
        ("jué", "Giác", "Cảm thấy, nhận thức, giác ngộ", "觉得", "juéde", "Cảm thấy"),
        ("jiào", "Giác", "Giấc ngủ", "睡觉", "shuìjiào", "Đi ngủ"),
    ],
    "为": [
        ("wèi", "Vị", "Vì, để cho, thay cho", "因为", "yīnwèi", "Bởi vì"),
        ("wéi", "Vi", "Làm, trở thành, coi là", "成为", "chéngwéi", "Trở thành"),
    ],
    "重": [
        ("zhòng", "Trọng", "Nặng, nghiêm trọng, quan trọng", "重要", "zhòngyào", "Quan trọng"),
        ("chóng", "Trùng", "Lặp lại, một lần nữa, trùng lặp", "重新", "chóngxīn", "Làm lại từ đầu"),
    ],
    "乐": [
        ("lè", "Lạc", "Vui vẻ, lạc quan, thích thú", "快乐", "kuàilè", "Vui vẻ, hạnh phúc"),
        ("yuè", "Nhạc", "Âm nhạc, nhạc cụ", "音乐", "yīnyuè", "Âm nhạc"),
    ],
    "调": [
        ("tiáo", "Điều", "Điều chỉnh, pha trộn, hòa hợp", "空调", "kōngtiáo", "Máy điều hòa"),
        ("diào", "Điệu", "Giai điệu, giọng điệu; điều động, điều tra", "调查", "diàochá", "Điều tra, khảo sát"),
    ],
    "便": [
        ("biàn", "Tiện", "Thuận tiện, liền, ngay", "方便", "fāngbiàn", "Thuận tiện, tiện lợi"),
        ("pián", "Tiện", "Rẻ (trong 便宜)", "便宜", "piányi", "Rẻ, giá hời"),
    ],
    "好": [
        ("hǎo", "Hảo", "Tốt đẹp, khỏe, dễ, hoàn thành", "好吃", "hǎochī", "Ngon miệng"),
        ("hào", "Hiếu", "Thích, ham mê, chuộng", "爱好", "àihào", "Sở thích"),
    ],
    "发": [
        ("fā", "Phát", "Gửi đi, phát ra, xảy ra, phát triển", "发现", "fāxiàn", "Phát hiện"),
        ("fà", "Phát", "Tóc", "头发", "tóufa", "Mái tóc"),
    ],
    "干": [
        ("gān", "Can", "Khô ráo, sạch sẽ; thực phẩm khô", "干净", "gānjìng", "Sạch sẽ"),
        ("gàn", "Cán", "Làm việc, thực hiện; thân cây, cốt cán", "干活", "gànhuó", "Làm việc, lao động"),
    ],
    "教": [
        ("jiāo", "Giao", "Dạy học, truyền đạt kỹ năng", "教书", "jiāoshū", "Dạy học"),
        ("jiào", "Giáo", "Giáo dục, giảng dạy, tôn giáo", "教室", "jiàoshì", "Phòng học"),
    ],
    "数": [
        ("shù", "Sổ", "Con số, số lượng, toán học", "数字", "shùzì", "Chữ số"),
        ("shǔ", "Sổ", "Đếm, tính toán, liệt kê", "数钱", "shǔqián", "Đếm tiền"),
    ],
    "朝": [
        ("cháo", "Triều", "Hướng về phía; triều đại", "朝前", "cháo qián", "Hướng về phía trước"),
        ("zhāo", "Triêu", "Buổi sáng, sớm mai", "朝气蓬勃", "zhāoqìpéngbó", "Tràn đầy sức sống thanh xuân"),
    ],
    "倒": [
        ("dǎo", "Đảo", "Ngã, đổ sập, phá sản", "倒闭", "dǎobì", "Phá sản, đóng cửa"),
        ("dào", "Đảo", "Đổ rót (nước); đảo ngược; ngược lại", "倒茶", "dàochá", "Rót trà"),
    ],
    "弹": [
        ("tán", "Đàn", "Gảy đàn, đánh đàn; bật nảy, đàn hồi", "弹钢琴", "tán gāngqín", "Chơi đàn piano"),
        ("dàn", "Đạn", "Viên đạn, bom", "子弹", "zǐdàn", "Viên đạn"),
    ],
    "落": [
        ("luò", "Lạc", "Rơi xuống, hạ cánh, tụt hậu", "降落", "jiàngluò", "Hạ cánh"),
        ("là", "Lạc", "Bỏ quên, để sót lại", "落下", "làxià", "Bỏ quên lại"),
    ],
    "差": [
        ("chà", "Sai", "Kém, thiếu, chênh lệch", "差不多", "chàbuduō", "Gần như, xấp xỉ"),
        ("chā", "Sai", "Sự khác biệt, sai số", "差别", "chābié", "Sự khác biệt"),
        ("chāi", "Sai", "Đi công tác, sai phái", "出差", "chūchāi", "Đi công tác"),
    ],
    "参": [
        ("cān", "Tham", "Tham gia, tham khảo", "参加", "cānjiā", "Tham gia"),
        ("shēn", "Sâm", "Nhân sâm, hải sâm", "人参", "rénshēn", "Nhân sâm"),
    ],
    "给": [
        ("gěi", "Cấp", "Cho, đưa cho, làm giùm ai", "给你", "gěi nǐ", "Đưa cho bạn"),
        ("jǐ", "Cấp", "Cung cấp, cấp phát (văn viết)", "供给", "gōngjǐ", "Cung cấp"),
    ],
    "假": [
        ("jiǎ", "Giả", "Giả mạo, không thật; giả sử", "假货", "jiǎhuò", "Hàng giả"),
        ("jià", "Giá", "Kỳ nghỉ, ngày nghỉ phép", "放假", "fàngjià", "Nghỉ lễ, nghỉ học"),
    ],
    "间": [
        ("jiān", "Gian", "Ở giữa, khoảng thời gian, căn phòng", "时间", "shíjiān", "Thời gian"),
        ("jiàn", "Gián", "Khoảng cách, gián đoạn, gián tiếp", "间接", "jiànjiē", "Gián tiếp"),
    ],
    "将": [
        ("jiāng", "Tương", "Sẽ, sắp; đem, lấy", "将来", "jiānglái", "Tương lai"),
        ("jiàng", "Tướng", "Tướng lĩnh, chỉ huy quân đội", "将军", "jiāngjūn", "Tướng quân"),
    ],
    "种": [
        ("zhǒng", "Chủng", "Loại, kiểu, hạt giống", "一种", "yìzhǒng", "Một loại"),
        ("zhòng", "Chủng", "Trồng trọt, gieo trồng", "种树", "zhòngshù", "Trồng cây"),
    ],
    "难": [
        ("nán", "Nan", "Khó khăn, không dễ, khó chịu", "难过", "nánguò", "Buồn bã, khó chịu"),
        ("nàn", "Nạn", "Tai nạn, thảm họa, trách móc", "灾难", "zāinàn", "Thảm họa, tai ương"),
    ],
    "看": [
        ("kàn", "Khán", "Nhìn, xem, đọc, thăm khám", "看书", "kànshū", "Đọc sách"),
        ("kān", "Khán", "Trông coi, canh giữ, chăm sóc", "看门", "kānmén", "Canh cửa, giữ cổng"),
    ],
    "没": [
        ("méi", "Một", "Không có, chưa (phủ định 有 và quá khứ)", "没有", "méiyǒu", "Không có"),
        ("mò", "Một", "Chìm xuống, ngập lụt, tịch thu", "淹没", "yānmò", "Nhấn chìm, ngập lụt"),
    ],
    "只": [
        ("zhǐ", "Chỉ", "Chỉ, chỉ có, chỉ cần", "只有", "zhǐyǒu", "Chỉ có"),
        ("zhī", "Chích", "Lượng từ cho động vật, vật đi đôi (một chiếc)", "一只猫", "yìzhī māo", "Một con mèo"),
    ],
    "分": [
        ("fēn", "Phân", "Chia tách; phút; điểm số; xu", "十分钟", "shí fēnzhōng", "Mười phút"),
        ("fèn", "Phận", "Thành phần, bổn phận, phần việc", "成分", "chéngfèn", "Thành phần"),
    ],
    "少": [
        ("shǎo", "Thiểu", "Ít, thiếu, giảm bớt", "多少", "duōshao", "Bao nhiêu"),
        ("shào", "Thiếu", "Trẻ tuổi, thiếu niên", "少年", "shàonián", "Thiếu niên"),
    ],
    "要": [
        ("yào", "Yếu", "Muốn, cần, phải; sắp; quan trọng", "重要", "zhòngyào", "Quan trọng"),
        ("yāo", "Yêu", "Yêu cầu, đòi hỏi", "要求", "yāoqiú", "Yêu cầu"),
    ],
    "量": [
        ("liàng", "Lượng", "Số lượng, khối lượng, dung lượng, năng lực", "数量", "shùliàng", "Số lượng"),
        ("liáng", "Lương", "Đo đạc, đo lường (nhiệt độ, kích thước)", "量体温", "liáng tǐwēn", "Đo nhiệt độ cơ thể"),
    ],
    "挣": [
        ("zhèng", "Tránh", "Kiếm tiền, nỗ lực giành lấy", "挣钱", "zhèngqián", "Kiếm tiền"),
        ("zhēng", "Tranh", "Vùng vẫy, giãy giụa", "挣扎", "zhēngzhá", "Giãy giụa, vùng vẫy"),
    ],
    "传": [
        ("chuán", "Truyền", "Truyền đạt, lan truyền, truyền thống", "传统", "chuántǒng", "Truyền thống"),
        ("zhuàn", "Truyện", "Tiểu sử, truyện ký", "自传", "zìzhuàn", "Tự truyện"),
    ],
    "处": [
        ("chù", "Xứ", "Nơi chốn, phòng ban, điểm tốt/xấu", "好处", "hǎochu", "Lợi ích, điều tốt"),
        ("chǔ", "Xử", "Xử lý, chung sống, ở trong trạng thái", "处理", "chǔlǐ", "Xử lý, giải quyết"),
    ],
    "背": [
        ("bèi", "Bối", "Cái lưng, mặt sau; học thuộc lòng", "背景", "bèijǐng", "Bối cảnh"),
        ("bēi", "Bối", "Đeo, vác, cõng trên lưng", "背包", "bēibāo", "Ba lô"),
    ],
    # --- Wave 2–4 Common Polyphones (43 target + 15 high-frequency extras) ---
    "兴": [
        ("xìng", "Hứng", "Hứng thú, vui vẻ, hào hứng", "高兴", "gāoxìng", "Vui vẻ, phấn khởi"),
        ("xīng", "Hưng", "Hưng thịnh, phấn khích, khởi xướng", "兴奋", "xīngfèn", "Hưng phấn, hào hứng"),
    ],
    "应": [
        ("yīng", "Ưng", "Nên, đáng lẽ, phải", "应该", "yīnggāi", "Nên, cần phải"),
        ("yìng", "Ứng", "Đáp lại, ứng phó, phù hợp", "适应", "shìyìng", "Thích nghi"),
    ],
    "当": [
        ("dāng", "Đương", "Làm (nghề), đảm đương; đúng lúc, khi", "当然", "dāngrán", "Đương nhiên, tất nhiên"),
        ("dàng", "Đáng", "Coi như, thích đáng; cầm đồ", "上当", "shàngdàng", "Bị lừa, mắc bẫy"),
    ],
    "折": [
        ("zhé", "Chiết", "Gấp lại, chiết khấu (giảm giá), bẻ gãy", "打折", "dǎzhé", "Giảm giá, chiết khấu"),
        ("shé", "Chiết", "Bị gãy, lỗ vốn", "折本", "shéběn", "Lỗ vốn"),
        ("zhē", "Chiết", "Lăn lộn, giày vò, đổ qua lại", "折腾", "zhēteng", "Lăn lộn, hành hạ"),
    ],
    "担": [
        ("dān", "Đảm", "Gánh vác, lo lắng, đảm nhiệm", "担心", "dānxīn", "Lo lắng"),
        ("dàn", "Đảm", "Gánh nặng, quang gánh", "扁担", "biǎndan", "Đòn gánh"),
    ],
    "任": [
        ("rèn", "Nhiệm", "Đảm nhiệm, bổ nhiệm, nhiệm vụ", "任务", "rènwu", "Nhiệm vụ"),
        ("rén", "Nhâm", "Họ Nhâm; tên địa danh", "任县", "Rénxiàn", "Huyện Nhâm"),
    ],
    "供": [
        ("gōng", "Cung", "Cung cấp, cung ứng", "提供", "tígōng", "Cung cấp"),
        ("gòng", "Cúng", "Cúng tế, khai báo", "供认", "gòngrèn", "Thú nhận, khai nhận"),
    ],
    "切": [
        ("qiē", "Thiết", "Cắt, thái, xắt", "切菜", "qiēcài", "Thái rau"),
        ("qiè", "Thiết", "Thân thiết, khẩn thiết, tất cả", "一切", "yíqiè", "Tất cả, mọi thứ"),
    ],
    "卷": [
        ("juǎn", "Quyển", "Cuộn lại, cuốn vào", "春卷", "chūnjuǎn", "Chả giò, nem rán"),
        ("juàn", "Quyển", "Bài thi, tập sách, quyển", "试卷", "shìjuàn", "Đề thi, bài kiểm tra"),
    ],
    "圈": [
        ("quān", "Khuyên", "Vòng tròn, giới, nhóm (朋友圈)", "朋友圈", "péngyouquān", "Vòng bạn bè (WeChat)"),
        ("juàn", "Quyển", "Chuồng (gia súc)", "猪圈", "zhūjuàn", "Chuồng lợn"),
    ],
    "奇": [
        ("qí", "Kỳ", "Kỳ lạ, đặc biệt, ngạc nhiên", "奇怪", "qíguài", "Kỳ lạ"),
        ("jī", "Cơ", "Số lẻ (trong toán học)", "奇数", "jīshù", "Số lẻ"),
    ],
    "尽": [
        ("jìn", "Tận", "Hết, cạn kiệt, dốc hết sức", "尽力", "jìnlì", "Hết sức mình"),
        ("jǐn", "Tận", "Cố gắng tối đa, mặc dù, cứ tự nhiên", "尽管", "jǐnguǎn", "Mặc dù; cứ tự nhiên"),
    ],
    "强": [
        ("qiáng", "Cường", "Mạnh mẽ, kiên cường, giỏi", "加强", "jiāqiáng", "Tăng cường"),
        ("qiǎng", "Cưỡng", "Miễn cưỡng, ép buộc", "勉强", "miǎnqiǎng", "Miễn cưỡng"),
        ("jiàng", "Cưỡng", "Bướng bỉnh, cứng đầu", "倔强", "juéjiàng", "Bướng bỉnh"),
    ],
    "挑": [
        ("tiāo", "Khiêu", "Chọn lựa, gánh trên vai", "挑选", "tiāoxuǎn", "Lựa chọn"),
        ("tiǎo", "Khiêu", "Khêu lên, khiêu khích, thách thức", "挑战", "tiǎozhàn", "Thử thách"),
    ],
    "散": [
        ("sàn", "Tán", "Tan rã, giải tán, tản bộ", "散步", "sànbù", "Đi dạo, tản bộ"),
        ("sǎn", "Tản", "Rời rạc, lỏng lẻo, tản văn", "散文", "sǎnwén", "Tản văn"),
    ],
    "斗": [
        ("dòu", "Đấu", "Đấu tranh, chiến đấu, thi đấu", "奋斗", "fèndòu", "Phấn đấu"),
        ("dǒu", "Đẩu", "Cái đấu (đơn vị đo); chòm sao Bắc Đẩu", "北斗", "Běidǒu", "Sao Bắc Đẩu"),
    ],
    "曾": [
        ("céng", "Tằng", "Đã từng (phó từ quá khứ)", "曾经", "céngjīng", "Đã từng"),
        ("zēng", "Tăng", "Họ Tăng; đời cháu chắt (tằng tôn)", "曾孙", "zēngsūn", "Chắt"),
    ],
    "相": [
        ("xiāng", "Tương", "Lẫn nhau, tương đương, cùng nhau", "相信", "xiāngxìn", "Tin tưởng"),
        ("xiàng", "Tướng", "Diện mạo, tướng mạo, ảnh chụp", "照相", "zhàoxiàng", "Chụp ảnh"),
    ],
    "丧": [
        ("sàng", "Tang", "Mất đi, chán nản, suy sụp", "沮丧", "jǔsàng", "Chán nản, thất vọng"),
        ("sāng", "Tang", "Tang lễ, ma chay", "丧事", "sāngshì", "Đám tang"),
    ],
    "吐": [
        ("tǔ", "Thổ", "Nhổ ra, phun ra, thổ lộ", "吐露", "tǔlù", "Thổ lộ, bày tỏ"),
        ("tù", "Thổ", "Nôn mửa, ói", "呕吐", "ǒutù", "Nôn mửa"),
    ],
    "塞": [
        ("sāi", "Tắc", "Nhét vào, nút lại, tắc nghẽn", "塞车", "sāichē", "Kẹt xe, tắc đường"),
        ("sè", "Tắc", "Tắc nghẽn (văn viết)", "堵塞", "dǔsè", "Tắc nghẽn"),
        ("sài", "Tái", "Biên ải, cửa ải", "边塞", "biānsài", "Biên ải"),
    ],
    "奔": [
        ("bēn", "Bôn", "Chạy nhanh, bôn ba", "奔跑", "bēnpǎo", "Chạy nhanh"),
        ("bèn", "Bôn", "Hướng thẳng tới, nhắm tới", "投奔", "tóubèn", "Tìm đến nương tựa"),
    ],
    "宁": [
        ("níng", "Ninh", "Yên bình, tĩnh lặng", "安宁", "ānníng", "An ninh, yên bình"),
        ("nìng", "Ninh", "Thà rằng, chấp nhận", "宁可", "nìngkě", "Thà rằng"),
    ],
    "宿": [
        ("sù", "Túc", "Trọ lại qua đêm, ký túc xá", "宿舍", "sùshè", "Ký túc xá"),
        ("xiǔ", "Túc", "Một đêm (lượng từ cho đêm)", "一宿", "yìxiǔ", "Một đêm"),
    ],
    "撒": [
        ("sā", "Tản", "Buông ra, thả ra; nói dối (撒谎)", "撒谎", "sāhuǎng", "Nói dối"),
        ("sǎ", "Tản", "Rắc, vãi, làm đổ rơi vãi", "撒种", "sǎzhǒng", "Gieo hạt"),
    ],
    "曲": [
        ("qū", "Khúc", "Cong queo, quanh co, oan ức", "弯曲", "wānqū", "Uốn lượn, quanh co"),
        ("qǔ", "Khúc", "Bài hát, giai điệu, ca khúc", "歌曲", "gēqǔ", "Bài hát, ca khúc"),
    ],
    "泊": [
        ("bó", "Bạc", "Đậu thuyền, neo đậu; đạm bạc", "停泊", "tíngbó", "Neo đậu"),
        ("pō", "Bạc", "Hồ nước, đầm hồ", "湖泊", "húpō", "Ao hồ"),
    ],
    "混": [
        ("hùn", "Hỗn", "Trộn lẫn, hỗn loạn, sống qua ngày", "混合", "hùnhé", "Trộn lẫn, hỗn hợp"),
        ("hún", "Hỗn", "Đục ngầu, mơ hồ", "混浊", "húnzhuó", "Đục ngầu"),
    ],
    "率": [
        ("lǜ", "Suất", "Tỷ lệ, hiệu suất, tần suất", "效率", "xiàolǜ", "Hiệu suất"),
        ("shuài", "Suất", "Dẫn đầu, thẳng thắn, hấp tấp", "率领", "shuàilǐng", "Dẫn dắt, chỉ huy"),
    ],
    "盛": [
        ("shèng", "Thịnh", "Thịnh vượng, nở rộ, long trọng", "盛开", "shèngkāi", "Nở rộ"),
        ("chéng", "Thịnh", "Múc, xới (cơm), đựng chứa", "盛饭", "chéngfàn", "Xới cơm"),
    ],
    "省": [
        ("shěng", "Tỉnh", "Tỉnh (đơn vị hành chính); tiết kiệm", "省钱", "shěngqián", "Tiết kiệm tiền"),
        ("xǐng", "Tỉnh", "Tự kiểm điểm, thức tỉnh", "反省", "fǎnxǐng", "Tự kiểm điểm"),
    ],
    "系": [
        ("xì", "Hệ", "Hệ thống, khoa (đại học), quan hệ", "关系", "guānxi", "Quan hệ, liên quan"),
        ("jì", "Hệ", "Thắt, buộc (dây giày, dây an toàn)", "系鞋带", "jì xiédài", "Buộc dây giày"),
    ],
    "禁": [
        ("jìn", "Cấm", "Cấm đoán, ngăn cấm", "禁止", "jìnzhǐ", "Cấm, nghiêm cấm"),
        ("jīn", "Cấm", "Chịu đựng nổi, không nhịn được", "不禁", "bùjīn", "Không nhịn được"),
    ],
    "鲜": [
        ("xiān", "Tiên", "Tươi ngon, mới mẻ, sáng sủa", "新鲜", "xīnxiān", "Tươi mới"),
        ("xiǎn", "Tiển", "Hiếm hoi, ít ỏi (văn viết)", "鲜见", "xiǎnjiàn", "Hiếm thấy"),
    ],
    "载": [
        ("zài", "Tải", "Chở, tải xuống (下载), ghi chép", "下载", "xiàzài", "Tải xuống"),
        ("zǎi", "Tải", "Năm (niên đại); đăng tải", "记载", "jìzǎi", "Ghi chép, lưu lại"),
    ],
    "藏": [
        ("cáng", "Tàng", "Giấu kín, cất giữ, ẩn nấp", "收藏", "shōucáng", "Sưu tầm, lưu giữ"),
        ("zàng", "Tạng", "Kho tàng; Tây Tạng", "宝藏", "bǎozàng", "Kho báu"),
    ],
    "降": [
        ("jiàng", "Giáng", "Hạ xuống, giảm xuống, hạ cánh", "降落", "jiàngluò", "Hạ cánh"),
        ("xiáng", "Hàng", "Đầu hàng, khuất phục", "投降", "tóuxiáng", "Đầu hàng"),
    ],
    "露": [
        ("lù", "Lộ", "Sương sớm; lộ ra, bày tỏ", "露出", "lùchū", "Lộ ra, để lộ"),
        ("lòu", "Lộ", "Lộ mặt, để lộ (khẩu ngữ)", "露面", "lòumiàn", "Lộ diện, xuất hiện"),
    ],
    "累": [
        ("lèi", "Lụy", "Mệt mỏi, vất vả", "很累", "hěn lèi", "Rất mệt"),
        ("lěi", "Lũy", "Tích lũy, chồng chất", "积累", "jīlěi", "Tích lũy"),
    ],
    "贴": [
        ("tiē", "Thiếp", "Dán, áp sát, trợ cấp, đăng bài", "补贴", "bǔtiē", "Trợ cấp, phụ cấp"),
        ("tiě", "Thiếp", "Thiếp mời, chữ mẫu tập viết (từ cổ)", "字贴", "zìtiě", "Sách mẫu luyện chữ"),
    ],
    "血": [
        ("xuè", "Huyết", "Máu, huyết thống (văn viết, từ ghép)", "血液", "xuèyè", "Máu, huyết dịch"),
        ("xiě", "Huyết", "Máu (khẩu ngữ đứng một mình)", "流血", "liúxiě", "Chảy máu"),
    ],
    "脏": [
        ("zāng", "Tạng", "Bẩn thỉu, dơ dáy", "很脏", "hěn zāng", "Rất bẩn"),
        ("zàng", "Tạng", "Nội tạng (tim, gan, phổi)", "心脏", "xīnzàng", "Trái tim"),
    ],
    "转": [
        ("zhuǎn", "Chuyển", "Rẽ, chuyển hướng, chuyển khoản", "转弯", "zhuǎnwān", "Rẽ ngoặt"),
        ("zhuàn", "Chuyển", "Xoay vòng, quay tròn", "转动", "zhuàndòng", "Quay tròn"),
    ],
    "空": [
        ("kōng", "Không", "Trống rỗng, bầu trời, không khí", "空气", "kōngqì", "Không khí"),
        ("kòng", "Không", "Thời gian rảnh, chỗ trống", "有空", "yǒukòng", "Có thời gian rảnh"),
    ],
    "结": [
        ("jié", "Kết", "Kết thúc, kết hôn, thanh toán", "结果", "jiéguǒ", "Kết quả"),
        ("jiē", "Kết", "Kết trái, rắn chắc, bền bỉ", "结实", "jiēshi", "Chắc chắn, khỏe mạnh"),
    ],
    "场": [
        ("chǎng", "Trường", "Sân bãi, địa điểm, trận/buổi", "机场", "jīchǎng", "Sân bay"),
        ("cháng", "Trường", "Trận (mưa, bệnh); sân phơi lúa", "一场雨", "yìcháng yǔ", "Một trận mưa"),
    ],
    "校": [
        ("xiào", "Hiệu", "Trường học; sĩ quan cấp tá", "学校", "xuéxiào", "Trường học"),
        ("jiào", "Hiệu", "Hiệu đính, đối chiếu sửa lỗi", "校对", "jiàoduì", "Hiệu đính, soát lỗi"),
    ],
    "磨": [
        ("mó", "Ma", "Mài giũa, ma sát, rèn luyện", "磨练", "móliàn", "Tôi luyện, rèn luyện"),
        ("mò", "Ma", "Cối xay, xay bột", "磨坊", "mòfáng", "Xưởng xay bột"),
    ],
    "模": [
        ("mó", "Mô", "Mô hình, gương mẫu, bắt chước", "模仿", "mófǎng", "Bắt chước, mô phỏng"),
        ("mú", "Mô", "Khuôn đúc, dáng vẻ", "模样", "múyàng", "Dáng vẻ, diện mạo"),
    ],
    "称": [
        ("chēng", "Xưng", "Gọi là, xưng hô, cân đo", "称呼", "chēnghu", "Cách xưng hô"),
        ("chèn", "Xứng", "Tương xứng, vừa vặn, phù hợp", "称心", "chènxīn", "Vừa lòng, ưng ý"),
    ],
    "喝": [
        ("hē", "Hát", "Uống (nước, trà, canh)", "喝水", "hēshuǐ", "Uống nước"),
        ("hè", "Hát", "Hò reo cổ vũ, quát lớn", "喝彩", "hècǎi", "Hò reo tán thưởng"),
    ],
    "铺": [
        ("pū", "Phố", "Trải ra, lát đường, bày ra", "铺路", "pūlù", "Lát đường, mở đường"),
        ("pù", "Phố", "Cửa hàng, tiệm; giường nằm", "店铺", "diànpù", "Cửa tiệm, cửa hàng"),
    ],
    "漂": [
        ("piào", "Phiêu", "Xinh đẹp (trong 漂亮)", "漂亮", "piàoliang", "Xinh đẹp"),
        ("piāo", "Phiêu", "Trôi nổi trên mặt nước", "漂浮", "piāofú", "Trôi nổi"),
    ],
    "钻": [
        ("zuān", "Toản", "Khoan đục, chui vào, nghiên cứu sâu", "钻研", "zuānyán", "Nghiên cứu chuyên sâu"),
        ("zuàn", "Toản", "Kim cương, mũi khoan", "钻石", "zuànshí", "Kim cương"),
    ],
    "扇": [
        ("shàn", "Phiến", "Cái quạt; lượng từ cho cửa, cửa sổ", "扇子", "shànzi", "Cái quạt"),
        ("shān", "Phiến", "Quạt gió, vỗ cánh", "扇风", "shānfēng", "Quạt gió"),
    ],
    "似": [
        ("sì", "Tự", "Giống như, dường như, tương tự", "似乎", "sìhū", "Dường như"),
        ("shì", "Tự", "Giống như (trong 似的)", "似的", "shìde", "Giống như là"),
    ],
    "埋": [
        ("mái", "Mai", "Chôn vùi, che giấu, cúi đầu", "埋藏", "máicáng", "Chôn giấu"),
        ("mán", "Man", "Oán trách, phàn nàn", "埋怨", "mányuàn", "Oán trách, than phiền"),
    ],
    "粘": [
        ("zhān", "Niêm", "Dán vào, dính chặt", "粘贴", "zhāntiē", "Dán (copy-paste)"),
        ("nián", "Niêm", "Dẻo dính, kết dính", "粘稠", "niánchóu", "Sánh đặc, dính"),
    ],
}


def get_polyphone_readings(char: str) -> Optional[List[Dict[str, Any]]]:
    """Return structured readings[] for any of the 38 mandatory polyphones, else None."""
    specs = _POLYPHONE_SPECS.get(unicodedata.normalize("NFC", char))
    if not specs:
        return None
    out: List[Dict[str, Any]] = []
    for py, hv, meaning_vi, ex_w, ex_py, ex_m in specs:
        py_nfc = unicodedata.normalize("NFC", py)
        py_num, tone, _, _ = parse_pinyin_parts(py_nfc)
        out.append({
            "pinyin": py_nfc,
            "pinyin_numbered": py_num,
            "tone": tone,
            "han_viet": unicodedata.normalize("NFC", hv),
            "meaning_vi": unicodedata.normalize("NFC", meaning_vi),
            "example_word": unicodedata.normalize("NFC", ex_w),
            "example_pinyin": unicodedata.normalize("NFC", ex_py),
            "example_meaning_vi": unicodedata.normalize("NFC", ex_m),
        })
    return out


_ETYM_TYPE_TO_LUC_THU: Dict[str, str] = {
    "pictophonetic": "hinh_thanh",
    "ideographic": "hoi_y",
    "pictographic": "tuong_hinh",
}


_CURATED_COMPACT_ETYMOLOGY_OVERRIDES: Dict[str, Tuple[str, str, str, str]] = {
    "您": (
        "hinh_thanh",
        "Đặt chữ 你 (bạn — gợi âm nǐ) phía trên 心 (trái tim — gợi lòng kính trọng) để tạo đại từ ngôi hai trang trọng.",
        "Nghĩa gốc là cách xưng hô tôn kính 'đặt bạn trong lòng', dùng phổ biến với nghĩa 'Ngài, ông/bà, anh/chị' (Hán-Việt: Nâm).",
        "Hình thanh (⿱你心): 你 gợi âm + 心 gợi lòng kính trọng → Ngài, bạn (kính ngữ).",
    ),
    "划": (
        "hinh_thanh",
        "Chữ giản thể của 劃, gồm nghĩa phù 刂 (con dao — hành động vạch, rạch) kết hợp phần 戈 rút gọn gợi âm cổ.",
        "Nghĩa gốc là dùng dao vạch đường rạch, mở rộng thành 'lên kế hoạch, vạch định (huà)' và 'chèo thuyền, đáng giá (huá)' (Hán-Việt: Hoạch/Hoa).",
        "Hình thanh (⿰戈刂): 刂 (dao) gợi nghĩa cắt vạch → lên kế hoạch (huà); chèo thuyền (huá).",
    ),
}


_PRIORITY_ETYM_PATH = Path(__file__).resolve().parents[2] / "data" / "curated" / "priority_etymologies.json"
_PRIORITY_ETYM_CACHE: Optional[Dict[str, Dict[str, str]]] = None


def _load_priority_etymologies() -> Dict[str, Dict[str, str]]:
    global _PRIORITY_ETYM_CACHE
    if _PRIORITY_ETYM_CACHE is not None:
        return _PRIORITY_ETYM_CACHE
    if _PRIORITY_ETYM_PATH.exists():
        try:
            data = json.loads(_PRIORITY_ETYM_PATH.read_text(encoding="utf-8"))
            et = data.get("etymologies")
            if isinstance(et, dict):
                _PRIORITY_ETYM_CACHE = et
                return _PRIORITY_ETYM_CACHE
        except Exception:
            pass
    _PRIORITY_ETYM_CACHE = {}
    return _PRIORITY_ETYM_CACHE


def build_compact_etymology(
    *,
    char: str,
    meaning_vi: str,
    han_viet: str,
    ids_str: str,
    radical: str,
    etym_type: Optional[str],
    semantic_part: Optional[str],
    phonetic_part: Optional[str],
    radical_hint_vi: Optional[str] = None,
) -> Tuple[Dict[str, Any], str]:
    """Build compact Vietnamese etymology dict + 1-line summary for Waves 2–4.

    Follows Rule 02 strictly:
    - Auto-generated structural templates MUST be marked 'ai_drafted' (never 'cross_checked' or 'verified').
    - Only explicitly curated academic overrides may be marked 'cross_checked'.
    """
    char_nfc = unicodedata.normalize("NFC", char)
    if char_nfc in _CURATED_COMPACT_ETYMOLOGY_OVERRIDES:
        luc_thu, orig, evo, compact = _CURATED_COMPACT_ETYMOLOGY_OVERRIDES[char_nfc]
        etym_dict: Dict[str, Any] = {
            "luc_thu": luc_thu,
            "luc_thu_label_vi": unicodedata.normalize("NFC", LUC_THU_LABELS[luc_thu]),
            "original_meaning_vi": unicodedata.normalize("NFC", orig),
            "meaning_evolution_vi": unicodedata.normalize("NFC", evo),
            "verification_status": "cross_checked",
        }
        return etym_dict, unicodedata.normalize("NFC", compact)

    priority_map = _load_priority_etymologies()
    if char_nfc in priority_map:
        p = priority_map[char_nfc]
        luc_thu = str(p.get("luc_thu") or "hinh_thanh")
        if luc_thu not in LUC_THU_LABELS:
            luc_thu = "hinh_thanh"
        etym_dict = {
            "luc_thu": luc_thu,
            "luc_thu_label_vi": unicodedata.normalize("NFC", LUC_THU_LABELS[luc_thu]),
            "original_meaning_vi": unicodedata.normalize("NFC", str(p.get("original_meaning_vi") or "")),
            "meaning_evolution_vi": unicodedata.normalize("NFC", str(p.get("meaning_evolution_vi") or "")),
            "verification_status": "cross_checked",
        }
        compact_str = unicodedata.normalize("NFC", str(p.get("compact") or ""))
        return etym_dict, compact_str

    luc_thu = _ETYM_TYPE_TO_LUC_THU.get(etym_type or "", "")
    if not luc_thu:
        if semantic_part and phonetic_part:
            luc_thu = "hinh_thanh"
        elif ids_str and ids_str != char:
            luc_thu = "hoi_y"
        else:
            luc_thu = "tuong_hinh"

    luc_thu_label = LUC_THU_LABELS[luc_thu]
    rad_desc = radical_hint_vi or f"bộ {radical}"

    if luc_thu == "hinh_thanh" and semantic_part and phonetic_part:
        orig = f"Chữ Hình thanh ({ids_str}): ghép nghĩa phù {semantic_part} ({rad_desc}) với thanh phù {phonetic_part} gợi âm."
        evo = f"Mượn âm của {phonetic_part} kết hợp phạm trù {rad_desc} để biểu đạt nghĩa '{meaning_vi}' (Hán-Việt: {han_viet})."
        compact = f"Hình thanh ({ids_str}): {semantic_part} gợi nghĩa + {phonetic_part} gợi âm → {meaning_vi}."
        status = "ai_drafted"
    elif luc_thu == "hoi_y" and ids_str and ids_str != char:
        orig = f"Chữ Hội ý ({ids_str}): kết hợp các bộ kiện quanh {rad_desc} để tạo nghĩa mới."
        evo = f"Từ hình ảnh ghép bộ kiện ({ids_str}) mở rộng thành nghĩa hiện đại '{meaning_vi}' (Hán-Việt: {han_viet})."
        compact = f"Hội ý ({ids_str}): ghép các mảnh quanh {rad_desc} → {meaning_vi}."
        status = "ai_drafted"
    else:
        orig = f"Chữ gốc thuộc {rad_desc}, khắc họa trực tiếp sự vật/khái niệm cơ bản."
        evo = f"Dùng rộng rãi trong tiếng Trung hiện đại với nghĩa '{meaning_vi}' (Hán-Việt: {han_viet})."
        compact = f"{luc_thu_label.split('(')[0].strip()} ({rad_desc}) → {meaning_vi}."
        status = "needs_review" if not etym_type else "ai_drafted"

    etym_dict = {
        "luc_thu": luc_thu,
        "luc_thu_label_vi": unicodedata.normalize("NFC", luc_thu_label),
        "original_meaning_vi": unicodedata.normalize("NFC", orig),
        "meaning_evolution_vi": unicodedata.normalize("NFC", evo),
        "verification_status": status,
    }
    return etym_dict, unicodedata.normalize("NFC", compact)
