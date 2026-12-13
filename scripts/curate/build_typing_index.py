#!/usr/bin/env python3
"""Build compact typing_index.json and handwriting_index.json for Tab 7 (/typing).

All outputs are UTF-8 (no BOM), Unicode NFC, and strictly <= 400 KB.
Zero external APIs required: builds from curated Wave 1-4 chunks, sentence_builder.json,
and Make Me a Hanzi stroke medians in app/public/data/strokes/.
"""

from __future__ import annotations

import glob
import json
import math
import re
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "app" / "public" / "data"
STROKES_DIR = DATA_DIR / "strokes"

TONE_MAP: dict[str, tuple[str, int]] = {
    "ā": ("a", 1), "á": ("a", 2), "ǎ": ("a", 3), "à": ("a", 4),
    "ē": ("e", 1), "é": ("e", 2), "ě": ("e", 3), "è": ("e", 4),
    "ī": ("i", 1), "í": ("i", 2), "ǐ": ("i", 3), "ì": ("i", 4),
    "ō": ("o", 1), "ó": ("o", 2), "ǒ": ("o", 3), "ò": ("o", 4),
    "ū": ("u", 1), "ú": ("u", 2), "ǔ": ("u", 3), "ù": ("u", 4),
    "ǖ": ("v", 1), "ǘ": ("v", 2), "ǚ": ("v", 3), "ǜ": ("v", 4),
    "ü": ("v", 0),
    "ń": ("n", 2), "ň": ("n", 3), "ǹ": ("n", 4),
    "ḿ": ("m", 2),
}

INITIALS = [
    "zh", "ch", "sh",
    "b", "p", "m", "f", "d", "t", "n", "l",
    "g", "k", "h", "j", "q", "x",
    "r", "z", "c", "s", "y", "w",
]

XIAOHE_INITIALS = {
    "zh": "v",
    "ch": "i",
    "sh": "u",
}

XIAOHE_FINALS = {
    "a": "a", "o": "o", "e": "e", "i": "i", "u": "u", "v": "v",
    "iu": "q", "ei": "w", "uan": "r", "ue": "t", "ve": "t", "un": "y",
    "uo": "o", "ie": "p", "ong": "s", "iong": "s", "ai": "d", "en": "f",
    "eng": "g", "ang": "h", "an": "j", "uai": "k", "ing": "k",
    "uang": "l", "iang": "l", "ou": "z", "ia": "x", "ua": "x",
    "ao": "c", "ui": "v", "in": "b", "iao": "n", "ian": "m",
}

XIAOHE_ZERO_INITIAL = {
    "a": "aa", "e": "ee", "o": "oo",
    "ai": "ai", "an": "an", "ao": "ao", "ei": "ei", "en": "en",
    "er": "er", "ou": "ou", "ang": "ah", "eng": "eg",
}

VI_STOPWORDS = {
    "của", "là", "một", "cái", "chiếc", "con", "người", "làm", "dùng", "để",
    "trong", "ngoài", "khi", "có", "bị", "được", "sự", "việc", "rất", "và",
    "hay", "hoặc", "chỉ", "về", "ở", "từ", "với", "cho", "như", "không",
    "đã", "đang", "sẽ", "này", "đó", "ấy", "các", "những", "mọi", "nào",
    "vật", "đồ", "thứ", "nơi", "chỗ", "cách", "theo", "ra", "vào", "lên",
    "xuống", "lại", "đi", "đến", "nhau", "mình", "ta", "họ", "bạn", "tôi",
    "từ ghép", "nghĩa", "hán việt", "tiếng", "bộ", "chữ", "tên", "loại",
    "trạng thái", "tính chất", "hành động", "chỉ sự", "lượng từ",
}


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def normalize_pinyin_plain(pinyin: str) -> tuple[str, int]:
    """Convert accented pinyin syllable to plain ASCII (ü->v) and tone 1..5."""
    s = nfc(pinyin).strip().lower()
    if s.endswith(("1", "2", "3", "4", "5")) and s[:-1].isalpha():
        tone = int(s[-1])
        s = s[:-1]
    else:
        tone = 5
    out_chars: list[str] = []
    for ch in s:
        if ch in TONE_MAP:
            base, t = TONE_MAP[ch]
            out_chars.append(base)
            if t > 0:
                tone = t
        elif "a" <= ch <= "z":
            out_chars.append(ch)
    plain = "".join(out_chars).replace("u:", "v")
    if plain == "r":
        plain = "er"
    return plain, tone


def split_pinyin(plain: str) -> tuple[str, str]:
    """Split plain pinyin (with v for ü) into (initial, final)."""
    for ini in INITIALS:
        if plain.startswith(ini) and len(plain) > len(ini):
            fin = plain[len(ini):]
            return ini, fin
    return "", plain


def to_xiaohe(plain: str) -> str:
    """Convert a plain Mandarin syllable (with v for ü) to 2-key Xiaohe Shuangpin."""
    if not plain:
        return ""
    if plain in XIAOHE_ZERO_INITIAL:
        return XIAOHE_ZERO_INITIAL[plain]
    ini, fin = split_pinyin(plain)
    if not ini:
        # Fallback for unexpected zero-initial
        return (plain[:2] if len(plain) >= 2 else plain * 2)
    ini_key = XIAOHE_INITIALS.get(ini, ini)
    # Normalize j/q/x/y + u* finals cleanly
    if ini in ("j", "q", "x", "y") and fin.startswith("v"):
        fin = "u" + fin[1:]
    fin_key = XIAOHE_FINALS.get(fin)
    if fin_key:
        return ini_key + fin_key
    # Handle rare/erhua/special syllables safely
    if fin == "r" or plain == "er":
        return "er"
    if len(fin) == 1:
        return ini_key + fin
    return ini_key + fin[0]


def tokenize_pinyin_phrase(pinyin_display: str) -> tuple[str, str]:
    """Convert multi-syllable pinyin string into (plain_joined, xiaohe_joined)."""
    raw = nfc(pinyin_display).lower()
    # Split on spaces, apostrophes, hyphens, punctuation
    # Also handle glued syllables like 'nǐhǎo' or 'jìhuà'
    tokens: list[str] = []
    for chunk in re.split(r"[\s'’\-.,!?，。！？、]+", raw):
        if not chunk:
            continue
        # Split glued syllables if multiple vowels/tone marks exist
        sub = split_glued_syllables(chunk)
        tokens.extend(sub)
    plains: list[str] = []
    xiaohes: list[str] = []
    for tok in tokens:
        plain, _ = normalize_pinyin_plain(tok)
        if not plain:
            continue
        plains.append(plain)
        xiaohes.append(to_xiaohe(plain))
    return "".join(plains), "".join(xiaohes)


# Valid plain Mandarin syllables for greedy longest-match splitting
_VALID_SYLLABLES: set[str] | None = None


def _build_valid_syllables() -> set[str]:
    inits = [""] + INITIALS
    finals = list(XIAOHE_FINALS.keys()) + ["er"]
    valid = set(XIAOHE_ZERO_INITIAL.keys())
    for i in inits:
        for f in finals:
            if i or f in XIAOHE_ZERO_INITIAL:
                valid.add(i + f)
    valid.update({"m", "n", "ng", "hm", "hng"})
    return valid


def split_glued_syllables(chunk: str) -> list[str]:
    """Split a possibly glued pinyin chunk (e.g. 'jìhuà') into individual syllables."""
    global _VALID_SYLLABLES
    if _VALID_SYLLABLES is None:
        _VALID_SYLLABLES = _build_valid_syllables()
    plain_all, _ = normalize_pinyin_plain(chunk)
    if not plain_all:
        return []
    if plain_all in _VALID_SYLLABLES:
        return [plain_all]
    res: list[str] = []
    idx = 0
    n = len(plain_all)
    while idx < n:
        matched = None
        for end in range(min(n, idx + 6), idx, -1):
            cand = plain_all[idx:end]
            if cand in _VALID_SYLLABLES:
                # Avoid stranding single consonant 'n'/'g'/'r' unless end of string
                rem = plain_all[end:]
                if rem and rem[0] in ("a", "e", "o", "i", "u", "v") and cand.endswith(("n", "g", "r")) and len(cand) > 1:
                    alt = cand[:-1]
                    if alt in _VALID_SYLLABLES:
                        continue
                matched = cand
                break
        if matched:
            res.append(matched)
            idx += len(matched)
        else:
            res.append(plain_all[idx:])
            break
    return res


def extract_vi_keywords(meaning_vi: str) -> list[str]:
    """Extract clean Vietnamese core meaning keywords for synonym grouping."""
    # Remove parenthetical notes like "(kính ngữ của 你)" or "(huà)"
    cleaned = re.sub(r"\([^)]*\)", " ", nfc(meaning_vi))
    parts = re.split(r"[,;/·•:\.\!\?]+", cleaned)
    keywords: list[str] = []
    seen: set[str] = set()
    for part in parts:
        phrase = re.sub(r"\s+", " ", part).strip(" -–—\"'“”").lower()
        if not phrase or len(phrase) < 2:
            continue
        # Strip leading/trailing stopwords
        words = phrase.split(" ")
        while words and words[0] in VI_STOPWORDS:
            words.pop(0)
        while words and words[-1] in VI_STOPWORDS:
            words.pop()
        if not words:
            continue
        core = " ".join(words)
        if len(core) < 2 or len(core) > 22 or core in VI_STOPWORDS:
            continue
        if core not in seen:
            seen.add(core)
            keywords.append(core)
    return keywords[:4]


def shorten_meaning(meaning_vi: str, max_len: int = 44) -> str:
    s = re.sub(r"\s+", " ", nfc(meaning_vi)).strip()
    if len(s) <= max_len:
        return s
    cut = s[: max_len - 1].rstrip(" ,;/")
    return cut + "…"


def encode_medians_hex(medians: list[list[list[float]]]) -> str:
    """Encode Make Me a Hanzi stroke medians (Y-up) into 6-hex-per-stroke string (Y-down)."""
    if not medians:
        return ""
    pts_all: list[tuple[float, float]] = []
    converted_strokes: list[list[tuple[float, float]]] = []
    for stroke in medians:
        if not stroke:
            continue
        pts: list[tuple[float, float]] = []
        for pt in stroke:
            if len(pt) >= 2:
                # Invert Y from MMAH (Y-up, max ~900) to Canvas (Y-down)
                pts.append((float(pt[0]), 900.0 - float(pt[1])))
        if pts:
            converted_strokes.append(pts)
            pts_all.extend(pts)
    if not pts_all:
        return ""
    min_x = min(p[0] for p in pts_all)
    max_x = max(p[0] for p in pts_all)
    min_y = min(p[1] for p in pts_all)
    max_y = max(p[1] for p in pts_all)
    w = max_x - min_x
    h = max_y - min_y
    side = max(w, h, 1.0)
    pad_x = (side - w) / 2.0
    pad_y = (side - h) / 2.0

    encoded_parts: list[str] = []
    for pts in converted_strokes:
        # Compute arc-length midpoint
        if len(pts) == 1:
            samples = [pts[0], pts[0], pts[0]]
        else:
            dists = [0.0]
            for i in range(1, len(pts)):
                dx = pts[i][0] - pts[i - 1][0]
                dy = pts[i][1] - pts[i - 1][1]
                dists.append(dists[-1] + math.hypot(dx, dy))
            total_len = dists[-1]
            if total_len <= 1e-6:
                mid_pt = pts[len(pts) // 2]
            else:
                half = total_len * 0.5
                mid_pt = pts[-1]
                for i in range(1, len(pts)):
                    if dists[i] >= half:
                        seg = dists[i] - dists[i - 1]
                        ratio = (half - dists[i - 1]) / seg if seg > 1e-6 else 0.0
                        mid_pt = (
                            pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * ratio,
                            pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * ratio,
                        )
                        break
            samples = [pts[0], mid_pt, pts[-1]]
        for sx, sy in samples:
            nx = max(0.0, min(1.0, (sx - min_x + pad_x) / side))
            ny = max(0.0, min(1.0, (sy - min_y + pad_y) / side))
            qx = min(15, max(0, int(round(nx * 15))))
            qy = min(15, max(0, int(round(ny * 15))))
            encoded_parts.append(f"{qx:x}{qy:x}")
    return "".join(encoded_parts)


def load_all_wave_entries() -> list[tuple[int, dict[str, Any]]]:
    entries: list[tuple[int, dict[str, Any]]] = []
    wave_patterns = [
        (1, "hanzi_chunk_*.json"),
        (2, "boost_vocab_chunk_*.json"),
        (3, "wave3_chunk_*.json"),
        (4, "wave4_chunk_*.json"),
    ]
    for wave, pat in wave_patterns:
        for path_str in sorted(glob.glob(str(DATA_DIR / pat))):
            data = json.loads(Path(path_str).read_text(encoding="utf-8"))
            for item in data.get("entries", []):
                entries.append((wave, item))
    return entries


def build_indices() -> tuple[dict[str, Any], dict[str, Any]]:
    raw_entries = load_all_wave_entries()
    char_records: list[dict[str, Any]] = []
    char_set: set[str] = set()
    kw_buckets: dict[str, list[str]] = {}
    compounds_seen: set[str] = set()
    compounds_list: list[list[str]] = []
    handwriting_entries: dict[str, str] = {}

    for wave, item in raw_entries:
        ch = nfc(item["char"])
        if ch in char_set:
            continue
        char_set.add(ch)

        if wave == 1:
            pron = item.get("pronunciation", {})
            pinyin_disp = nfc(pron.get("pinyin", ""))
            han_viet = nfc(pron.get("han_viet", ""))
            meaning_full = nfc(item.get("meaning_vi_short", ""))
            stroke_count = int(item.get("writing", {}).get("stroke_count", 0))
            readings = item.get("readings") or []
            raw_compounds = item.get("compounds") or []
        else:
            pinyin_disp = nfc(item.get("pinyin", ""))
            han_viet = nfc(item.get("han_viet", ""))
            meaning_full = nfc(item.get("meaning_vi", ""))
            stroke_count = int(item.get("stroke_count", 0))
            readings = item.get("readings") or []
            raw_compounds = item.get("compounds") or []

        plain, tone = normalize_pinyin_plain(pinyin_disp)
        ini, fin = split_pinyin(plain)
        xiaohe = to_xiaohe(plain)

        rec: dict[str, Any] = {
            "c": ch,
            "p": pinyin_disp,
            "k": plain,
            "i": ini,
            "f": fin,
            "t": tone,
            "x": xiaohe,
            "hv": han_viet,
            "m": shorten_meaning(meaning_full),
            "w": wave,
            "s": stroke_count,
        }

        # Polyphone alternate readings
        alts: list[dict[str, Any]] = []
        seen_alt_plain = {plain}
        for rd in readings:
            alt_p = nfc(rd.get("pinyin", ""))
            if not alt_p:
                continue
            alt_plain, alt_tone = normalize_pinyin_plain(alt_p)
            if not alt_plain or alt_plain in seen_alt_plain:
                continue
            seen_alt_plain.add(alt_plain)
            alt_ini, alt_fin = split_pinyin(alt_plain)
            alts.append({
                "p": alt_p,
                "k": alt_plain,
                "i": alt_ini,
                "f": alt_fin,
                "t": alt_tone,
                "x": to_xiaohe(alt_plain),
            })
        if alts:
            rec["a"] = alts

        char_records.append(rec)

        # Vietnamese synonym keyword buckets
        for kw in extract_vi_keywords(meaning_full):
            bucket = kw_buckets.setdefault(kw, [])
            if ch not in bucket and len(bucket) < 12:
                bucket.append(ch)

        # High-frequency 2-3 char compounds from Waves 1-2
        if wave in (1, 2) and len(compounds_list) < 220:
            for comp in raw_compounds:
                word = nfc(comp.get("word", "")).strip()
                cp_pinyin = nfc(comp.get("pinyin", "")).strip()
                cp_meaning = shorten_meaning(comp.get("meaning_vi", ""), 48)
                if (
                    2 <= len(word) <= 3
                    and word not in compounds_seen
                    and cp_pinyin
                    and cp_meaning
                ):
                    cp_plain, cp_xiaohe = tokenize_pinyin_phrase(cp_pinyin)
                    if cp_plain and len(cp_xiaohe) == 2 * len(word):
                        compounds_seen.add(word)
                        compounds_list.append([word, cp_plain, cp_xiaohe, cp_pinyin, cp_meaning])

        # Handwriting stroke medians from local Make Me a Hanzi files
        stroke_path = STROKES_DIR / f"{ch}.json"
        if stroke_path.exists():
            sdata = json.loads(stroke_path.read_text(encoding="utf-8"))
            encoded = encode_medians_hex(sdata.get("medians", []))
            if encoded:
                handwriting_entries[ch] = encoded

    # Keep only synonym groups with >= 2 characters
    meaning_groups = {
        kw: "".join(chars)
        for kw, chars in sorted(kw_buckets.items())
        if len(chars) >= 2
    }

    # Extract practical sentences from sentence_builder.json
    sb = json.loads((DATA_DIR / "sentence_builder.json").read_text(encoding="utf-8"))
    sentences: list[list[str]] = []
    seen_sent: set[str] = set()
    for sc in sb.get("scenarios", []):
        for ph in sc.get("phrases", []):
            zh = nfc(ph.get("zh", "")).strip()
            py = nfc(ph.get("pinyin", "")).strip()
            vi = shorten_meaning(ph.get("meaning_vi", ""), 64)
            if not zh or not py or zh in seen_sent:
                continue
            plain_j, xh_j = tokenize_pinyin_phrase(py)
            if plain_j and xh_j:
                seen_sent.add(zh)
                sentences.append([zh, plain_j, xh_j, py, vi])
            if len(sentences) >= 36:
                break
        if len(sentences) >= 36:
            break

    v_warmup = ["女", "绿", "旅", "律", "略", "虑", "句", "去", "许", "鱼", "学", "月"]

    typing_index = {
        "schema_version": "1.0.0",
        "total_chars": len(char_records),
        "v_warmup": v_warmup,
        "chars": char_records,
        "meaning_groups": meaning_groups,
        "compounds": compounds_list,
        "sentences": sentences,
    }
    handwriting_index = {
        "schema_version": "1.0.0",
        "total_chars": len(handwriting_entries),
        "entries": handwriting_entries,
    }
    return typing_index, handwriting_index


def main() -> None:
    typing_index, handwriting_index = build_indices()
    typing_path = DATA_DIR / "typing_index.json"
    hw_path = DATA_DIR / "handwriting_index.json"

    typing_json = nfc(json.dumps(typing_index, ensure_ascii=False, separators=(",", ":")))
    hw_json = nfc(json.dumps(handwriting_index, ensure_ascii=False, separators=(",", ":")))

    typing_path.write_text(typing_json, encoding="utf-8")
    hw_path.write_text(hw_json, encoding="utf-8")

    t_kb = typing_path.stat().st_size / 1024.0
    h_kb = hw_path.stat().st_size / 1024.0
    print(
        f"Generated typing_index.json: {t_kb:.2f} KB "
        f"(chars={typing_index['total_chars']}, groups={len(typing_index['meaning_groups'])}, "
        f"compounds={len(typing_index['compounds'])}, sentences={len(typing_index['sentences'])})"
    )
    print(
        f"Generated handwriting_index.json: {h_kb:.2f} KB "
        f"(chars={handwriting_index['total_chars']})"
    )
    if t_kb > 400.0 or h_kb > 400.0:
        raise SystemExit(f"ERROR: Size exceeds 400 KB limit! typing={t_kb:.2f} KB, hw={h_kb:.2f} KB")


if __name__ == "__main__":
    main()
