#!/usr/bin/env python3
"""Enrich app/public/data/strokes/{char}.json with semanticStrokes & phoneticStrokes for Wave 2-4.

Computes exact stroke indices from Make Me a Hanzi dictionary.txt `decomposition` + `matches`
matched against each character's verified `semantic_part` and `phonetic_part`, writing directly
into lazy-loaded per-character files under app/public/data/strokes/ (0 bytes added to chunks!).
"""

from __future__ import annotations

import json
import sys
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "app" / "public" / "data"
STROKES_DIR = DATA_DIR / "strokes"
MMAH_DICT = ROOT / "data" / "raw" / "makemeahanzi" / "dictionary.txt"

BINARY_OPS = {"⿰", "⿱", "⿴", "⿵", "⿶", "⿷", "⿸", "⿹", "⿺", "⿻"}
TERNARY_OPS = {"⿲", "⿳"}

VARIANTS: Dict[str, Set[str]] = {
    "氵": {"氵", "水", "⺡", "洰"}, "水": {"氵", "水", "⺡"}, "⺡": {"氵", "水", "⺡"},
    "扌": {"扌", "手", "⺘"}, "手": {"扌", "手", "⺘"},
    "讠": {"讠", "言"}, "言": {"讠", "言"},
    "忄": {"忄", "心", "⺗"}, "心": {"忄", "心", "⺗"},
    "纟": {"纟", "糸", "糹"}, "糸": {"纟", "糸", "糹"},
    "钅": {"钅", "金"}, "金": {"钅", "金"},
    "饣": {"饣", "食", "飠"}, "食": {"饣", "食", "飠"},
    "亻": {"亻", "人"}, "人": {"亻", "人"},
    "入": {"入", "人"},
    "足": {"足", "⻊"}, "⻊": {"足", "⻊"},
    "月": {"月", "⺼", "肉"}, "⺼": {"月", "⺼", "肉"}, "肉": {"月", "⺼", "肉"},
    "竹": {"竹", "⺮"}, "⺮": {"竹", "⺮"},
    "艹": {"艹", "艸", "⺾"}, "艸": {"艹", "艸", "⺾"},
    "刂": {"刂", "刀"}, "刀": {"刂", "刀"},
    "灬": {"灬", "火", "⺣"}, "火": {"灬", "火", "⺣"},
    "辶": {"辶", "⻌", "辵"}, "⻌": {"辶", "⻌", "辵"},
    "阝": {"阝", "⻖", "⻏", "阜", "邑"}, "⻖": {"阝", "⻖", "阜"}, "⻏": {"阝", "⻏", "邑"},
    "犭": {"犭", "犬"}, "犬": {"犭", "犬"},
    "礻": {"礻", "示", "⺬"}, "示": {"礻", "示", "⺬"},
    "衤": {"衤", "衣"}, "衣": {"衤", "衣"},
    "王": {"王", "玉", "玨"}, "玉": {"王", "玉", "玨"},
    "网": {"网", "罒", "⺲"}, "罒": {"网", "罒", "⺲"},
    "攵": {"攵", "攴"}, "攴": {"攵", "攴"},
    "巠": {"巠", "圣", "𢀖"},
    "丬": {"丬", "爿"}, "爿": {"丬", "爿"},
    "耂": {"耂", "老"}, "老": {"耂", "老"},
    "西": {"西", "覀"}, "覀": {"西", "覀"},
    "夊": {"夊", "夂"}, "夂": {"夊", "夂"},
    "曰": {"曰", "日"},
    "木": {"木", "林"},
    "又": {"又", "叒"},
    "尸": {"尸", "尺"},
    "儿": {"儿", "兀", "兄", "允"},
    "羽": {"羽", "翟"},
    "止": {"止", "正"},
    "立": {"立", "音"},
    "戈": {"戈", "戊"},
    "耳": {"耳", "取"},
    "巾": {"巾", "布"},
    "大": {"大", "天", "夫"},
    "宀": {"宀", "宓"},
    "廴": {"廴", "㢟"},
    "弋": {"弋", "式", "代"},
}


def nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s)


def _split_top_children(decomp: str) -> List[str]:
    if not decomp:
        return []
    chars = list(decomp)

    def parse(idx: int) -> Tuple[str, int]:
        if idx >= len(chars):
            return ("", idx)
        c = chars[idx]
        if c in BINARY_OPS:
            c1, i1 = parse(idx + 1)
            c2, i2 = parse(i1)
            return (c + c1 + c2, i2)
        if c in TERNARY_OPS:
            c1, i1 = parse(idx + 1)
            c2, i2 = parse(i1)
            c3, i3 = parse(i2)
            return (c + c1 + c2 + c3, i3)
        return (c, idx + 1)

    head = chars[0]
    if head in BINARY_OPS:
        a, i1 = parse(1)
        b, _ = parse(i1)
        return [a, b]
    if head in TERNARY_OPS:
        a, i1 = parse(1)
        b, i2 = parse(i1)
        c, _ = parse(i2)
        return [a, b, c]
    return []


def _matches_target(subtree: str, target: Optional[str]) -> bool:
    if not target or not subtree:
        return False
    cands = VARIANTS.get(target, {target})
    return any(c in subtree for c in cands)


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")

    mmah: Dict[str, Dict[str, Any]] = {}
    for line in MMAH_DICT.read_text(encoding="utf-8").splitlines():
        if line.strip():
            d = json.loads(line)
            mmah[d["character"]] = d

    entries_by_char: Dict[str, Dict[str, Any]] = {}
    for pat in ("boost_vocab_chunk_*.json", "wave3_chunk_*.json", "wave4_chunk_*.json"):
        for p in sorted(DATA_DIR.glob(pat)):
            for e in json.loads(p.read_text(encoding="utf-8")).get("entries", []):
                ch = e.get("char")
                if ch:
                    entries_by_char[ch] = e

    updated = 0
    with_both = 0
    with_sem_only = 0
    skipped = 0

    for ch, entry in entries_by_char.items():
        stroke_path = STROKES_DIR / f"{ch}.json"
        if not stroke_path.exists():
            skipped += 1
            continue
        mm = mmah.get(ch)
        if not mm:
            skipped += 1
            continue

        decomp = str(mm.get("decomposition") or "")
        matches = mm.get("matches") or []
        if not decomp or not matches:
            skipped += 1
            continue

        children = _split_top_children(decomp)
        if not children:
            skipped += 1
            continue

        sem_part = entry.get("semantic_part")
        phon_part = entry.get("phonetic_part")
        mm_etym = mm.get("etymology") or {}
        if not sem_part and isinstance(mm_etym, dict):
            sem_part = mm_etym.get("semantic")
        if not phon_part and isinstance(mm_etym, dict):
            phon_part = mm_etym.get("phonetic")

        sem_child_idx: Optional[int] = None
        phon_child_idx: Optional[int] = None

        # Prefer clean unambiguous direct child matches first
        for idx, sub in enumerate(children):
            sub_clean = "".join(c for c in sub if c not in BINARY_OPS and c not in TERNARY_OPS)
            if sem_part and sub_clean == sem_part and sem_child_idx is None:
                sem_child_idx = idx
            if phon_part and sub_clean == phon_part and phon_child_idx is None:
                phon_child_idx = idx

        # Second pass allowing variant or nested match when different child index
        for idx, sub in enumerate(children):
            if sem_child_idx is None and sem_part and idx != phon_child_idx and _matches_target(sub, sem_part):
                sem_child_idx = idx
            if phon_child_idx is None and phon_part and idx != sem_child_idx and _matches_target(sub, phon_part):
                phon_child_idx = idx

        # Binary layout deduction: if one role is matched cleanly, the other child holds the complementary role
        if len(children) == 2:
            if sem_child_idx is not None and phon_child_idx is None and phon_part:
                phon_child_idx = 1 - sem_child_idx
            elif phon_child_idx is not None and sem_child_idx is None and sem_part:
                sem_child_idx = 1 - phon_child_idx

        if sem_child_idx is None and phon_child_idx is None:
            skipped += 1
            continue

        stroke_payload = json.loads(stroke_path.read_text(encoding="utf-8"))
        stroke_count = len(stroke_payload.get("strokes", []))
        if len(matches) != stroke_count:
            skipped += 1
            continue

        sem_strokes = [
            i for i, m in enumerate(matches)
            if sem_child_idx is not None and isinstance(m, list) and len(m) > 0 and m[0] == sem_child_idx
        ]
        phon_strokes = [
            i for i, m in enumerate(matches)
            if phon_child_idx is not None and isinstance(m, list) and len(m) > 0 and m[0] == phon_child_idx
        ]

        if not sem_strokes and not phon_strokes:
            skipped += 1
            continue

        stroke_payload["semanticStrokes"] = sem_strokes
        stroke_payload["phoneticStrokes"] = phon_strokes
        if sem_part:
            stroke_payload["semanticPart"] = nfc(str(sem_part))
        if phon_part:
            stroke_payload["phoneticPart"] = nfc(str(phon_part))

        raw = nfc(json.dumps(stroke_payload, ensure_ascii=False, separators=(",", ":"))).encode("utf-8")
        stroke_path.write_bytes(raw)
        updated += 1
        if sem_strokes and phon_strokes:
            with_both += 1
        elif sem_strokes:
            with_sem_only += 1

    print(
        f"[STROKE-COLOR] Enriched {updated}/{len(entries_by_char)} Wave 2-4 stroke JSONs "
        f"(both_sem_and_phon={with_both}, sem_only={with_sem_only}, skipped={skipped}; 0 B added to chunks)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
