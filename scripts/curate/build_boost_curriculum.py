#!/usr/bin/env python3
"""Assemble, validate, chunk, and export the /boost expansion curriculum:
  - 400 Everyday Boost Hanzi across 10 real-life topics (bringing app total to 600 chars)
  - 8 Practical Sentence-Building Formulas ("hiểu đúng, không hiểu sai")
  - 16 Anti-Misunderstanding Scramble Drills
  - 10 Real-Life Survival Scenario Phrasebooks (40 dialogues)
  - 4-Stage Master Daily-Life Fluency Roadmap (200 -> 600 -> 1,200 -> 2,500 chars)

Outputs (all UTF-8 without BOM, Unicode NFC, strictly <= 400 KB per JSON):
  - data/curated/boost/boost_manifest.json
  - data/curated/boost/boost_vocab_chunk_01.json (Topics 1-4, 160 chars)
  - data/curated/boost/boost_vocab_chunk_02.json (Topics 5-7, 120 chars)
  - data/curated/boost/boost_vocab_chunk_03.json (Topics 8-10, 120 chars)
  - data/curated/boost/sentence_builder.json
  - Mirrors all 4 files into app/public/data/ and exports local stroke JSONs into app/public/data/strokes/.
"""

from __future__ import annotations

import json
import sys
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Set

CURATE_DIR = Path(__file__).resolve().parent
WORKSPACE_ROOT = CURATE_DIR.parent.parent
SCRIPTS_DIR = WORKSPACE_ROOT / "scripts"
for p in (str(CURATE_DIR), str(SCRIPTS_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from boost_sentences_data import (  # noqa: E402
    FLUENCY_ROADMAP,
    SCRAMBLE_DRILLS,
    SENTENCE_FORMULAS,
    SURVIVAL_SCENARIOS,
)
from boost_vocab_part1 import BOOST_TOPICS_PART1  # noqa: E402
from boost_vocab_part2 import BOOST_TOPICS_PART2  # noqa: E402
from common import (  # noqa: E402
    build_compact_etymology,
    get_polyphone_readings,
    get_stroke_count,
    parse_pinyin_parts,
)
from ids_parser import IDSParseError, parse_ids  # noqa: E402
from workspace_validator import MAX_PUBLIC_JSON_BYTES  # noqa: E402

RAW_DIR = WORKSPACE_ROOT / "data" / "raw"
STROKE_PKG_DIR = WORKSPACE_ROOT / "app" / "node_modules" / "hanzi-writer-data"


def _load_makemeahanzi() -> Dict[str, Dict[str, Any]]:
    mm: Dict[str, Dict[str, Any]] = {}
    path = RAW_DIR / "makemeahanzi" / "dictionary.txt"
    if not path.exists():
        return mm
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        obj = json.loads(line)
        ch = _nfc(str(obj.get("character", "")))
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
        ch = _nfc(parts[1].strip())
        if len(ch) != 1:
            continue
        for cand in parts[2:]:
            cand_clean = _nfc(cand.split("[")[0].strip())
            if cand_clean and "？" not in cand_clean and "?" not in cand_clean and "&" not in cand_clean:
                ids_map[ch] = cand_clean
                break
    return ids_map


def _safe_ids_and_layout(ch: str, mm_obj: Dict[str, Any], cjkvi_ids: Dict[str, str]) -> tuple[str, str]:
    for cand in (cjkvi_ids.get(ch, ""), str(mm_obj.get("decomposition") or "")):
        cand_clean = _nfc(cand.strip())
        if not cand_clean or "？" in cand_clean or "?" in cand_clean:
            continue
        try:
            parsed = parse_ids(cand_clean)
            return cand_clean, parsed.layout_vi
        except IDSParseError:
            continue
    return ch, "Độc thể (Chữ đơn không tách rời)"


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


def _load_core_chars() -> Set[str]:
    manifest_path = WORKSPACE_ROOT / "app" / "public" / "data" / "hanzi_manifest.json"
    if not manifest_path.exists():
        manifest_path = WORKSPACE_ROOT / "data" / "curated" / "characters" / "hanzi_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    return {ch for day in manifest.get("days", []) for ch in day.get("chars", [])}


def _collect_cjk_chars_from_formulas() -> Set[str]:
    chars: Set[str] = set()
    for formula in SENTENCE_FORMULAS:
        for slot in formula["slots"]:
            for opt in slot["options"]:
                for ch in opt["zh"]:
                    if "\u4e00" <= ch <= "\u9fff":
                        chars.add(ch)
    for drill in SCRAMBLE_DRILLS:
        for ch in drill["target_zh"]:
            if "\u4e00" <= ch <= "\u9fff":
                chars.add(ch)
    for sc in SURVIVAL_SCENARIOS:
        for ph in sc["phrases"]:
            for ch in ph["zh"]:
                if "\u4e00" <= ch <= "\u9fff":
                    chars.add(ch)
    return chars


def build_and_export() -> int:
    core_chars = _load_core_chars()
    mm = _load_makemeahanzi()
    cjkvi_ids = _load_cjkvi_ids()
    all_topics = BOOST_TOPICS_PART1 + BOOST_TOPICS_PART2
    if len(all_topics) != 10:
        raise ValueError(f"Expected 10 boost topics, got {len(all_topics)}")

    seen_boost: Set[str] = set()
    chunk1_entries: List[Dict[str, Any]] = []
    chunk2_entries: List[Dict[str, Any]] = []
    chunk3_entries: List[Dict[str, Any]] = []
    topic_summaries: List[Dict[str, Any]] = []

    for topic in all_topics:
        t_id = str(topic["id"])
        t_order = int(topic["order"])
        raw_entries = topic["entries"]
        if len(raw_entries) != 40:
            raise ValueError(f"Topic {t_id} must contain exactly 40 entries, got {len(raw_entries)}")

        topic_chars: List[str] = []
        for idx, tup in enumerate(raw_entries):
            char, trad, hsk, pinyin, han_viet, meaning_vi, compounds, sentence, tip_vi = tup
            char = _nfc(char.strip())
            trad = _nfc(trad.strip())
            if len(char) != 1 or len(trad) != 1:
                raise ValueError(f"Topic {t_id}[{idx}] invalid char/trad: {char!r}/{trad!r}")
            if char in core_chars:
                raise ValueError(f"Boost char {char!r} duplicates 200-char core curriculum!")
            if char in seen_boost:
                raise ValueError(f"Duplicate boost char {char!r} in topic {t_id}!")
            seen_boost.add(char)

            for w, _, _ in compounds:
                w_nfc = _nfc(w)
                if char not in w_nfc or len(w_nfc) < 2:
                    raise ValueError(f"Topic {t_id} char {char!r}: compound {w_nfc!r} must contain {char!r} and have len >= 2")
            if char not in _nfc(sentence[0]):
                raise ValueError(f"Topic {t_id} char {char!r}: example sentence must contain {char!r}")

            py_num, tone, initial, final = parse_pinyin_parts(pinyin)
            stroke_count = get_stroke_count(char)
            mm_obj = mm.get(char, {})
            ids_str, layout_vi = _safe_ids_and_layout(char, mm_obj, cjkvi_ids)
            radical = _nfc(str(mm_obj.get("radical") or char))
            etym_raw = mm_obj.get("etymology") or {}
            etym_type = etym_raw.get("type") if isinstance(etym_raw, dict) else None
            semantic_part = _nfc(str(etym_raw["semantic"])) if isinstance(etym_raw, dict) and etym_raw.get("semantic") else None
            phonetic_part = _nfc(str(etym_raw["phonetic"])) if isinstance(etym_raw, dict) and etym_raw.get("phonetic") else None
            if not semantic_part and not phonetic_part:
                semantic_part = radical

            meaning_nfc = _nfc(meaning_vi.strip())
            hv_nfc = _nfc(han_viet.strip())
            etym_dict, etym_compact = build_compact_etymology(
                char=char,
                meaning_vi=meaning_nfc,
                han_viet=hv_nfc,
                ids_str=ids_str,
                radical=radical,
                etym_type=etym_type,
                semantic_part=semantic_part,
                phonetic_part=phonetic_part,
            )

            entry_obj: Dict[str, Any] = {
                "char": char,
                "traditional": trad,
                "topic_id": t_id,
                "hsk_level": int(hsk),
                "pinyin": _nfc(pinyin.strip()),
                "pinyin_numbered": py_num,
                "tone": tone,
                "initial": initial,
                "final": final,
                "han_viet": hv_nfc,
                "meaning_vi": meaning_nfc,
                "stroke_count": stroke_count,
                "radical": radical,
                "ids": ids_str,
                "layout_vi": layout_vi,
                "semantic_part": semantic_part,
                "phonetic_part": phonetic_part,
                "etymology": etym_dict,
                "etymology_compact": etym_compact,
                "compounds": [
                    {
                        "word": _nfc(w),
                        "pinyin": _nfc(p),
                        "meaning_vi": _nfc(m),
                    }
                    for (w, p, m) in compounds
                ],
                "example": {
                    "zh": _nfc(sentence[0]),
                    "pinyin": _nfc(sentence[1]),
                    "meaning_vi": _nfc(sentence[2]),
                },
                "tip_vi": _nfc(tip_vi.strip()),
            }
            readings = get_polyphone_readings(char)
            if readings:
                entry_obj["readings"] = readings
            topic_chars.append(char)
            if t_order <= 4:
                chunk1_entries.append(entry_obj)
            elif t_order <= 7:
                chunk2_entries.append(entry_obj)
            else:
                chunk3_entries.append(entry_obj)

        topic_summaries.append({
            "id": t_id,
            "order": t_order,
            "badge_vi": _nfc(str(topic["badge_vi"])),
            "title_vi": _nfc(str(topic["title_vi"])),
            "goal_vi": _nfc(str(topic["goal_vi"])),
            "char_count": len(topic_chars),
            "chars": topic_chars,
        })

    # Validate scramble drills token consistency
    for drill in SCRAMBLE_DRILLS:
        joined = "".join(drill["tokens"])
        if joined != drill["target_zh"]:
            raise ValueError(f"Drill {drill['id']}: tokens {joined!r} != target_zh {drill['target_zh']!r}")
        if sorted(drill["tokens"]) != sorted(drill["shuffled"]):
            raise ValueError(f"Drill {drill['id']}: shuffled tokens mismatch")
        if drill["tokens"] == drill["shuffled"]:
            raise ValueError(f"Drill {drill['id']}: shuffled tokens are identical to answer!")

    manifest_payload: Dict[str, Any] = {
        "schema_version": "1.0.0",
        "title_vi": "Kho Tăng Tốc Đời Sống (+400 Chữ · 10 Chủ Đề Đời Sống)",
        "description_vi": (
            "400 chữ Hán đời sống thiết yếu mở rộng trực tiếp từ 200 chữ nền tảng lên 600 chữ "
            "(~80% hội thoại hàng ngày tại Trung Quốc), đầy đủ phát âm, Hán-Việt, câu giao tiếp và luyện viết chuẩn nét."
        ),
        "core_characters": len(core_chars),
        "boost_characters": len(seen_boost),
        "combined_live_characters": len(core_chars) + len(seen_boost),
        "vocab_chunks": [
            "/data/boost_vocab_chunk_01.json",
            "/data/boost_vocab_chunk_02.json",
            "/data/boost_vocab_chunk_03.json",
        ],
        "sentence_builder_data": "/data/sentence_builder.json",
        "topics": topic_summaries,
    }

    chunk1_payload = {
        "schema_version": "1.0.0",
        "chunk_index": 1,
        "topic_ids": [t["id"] for t in topic_summaries[:4]],
        "entries": chunk1_entries,
    }
    chunk2_payload = {
        "schema_version": "1.0.0",
        "chunk_index": 2,
        "topic_ids": [t["id"] for t in topic_summaries[4:7]],
        "entries": chunk2_entries,
    }
    chunk3_payload = {
        "schema_version": "1.0.0",
        "chunk_index": 3,
        "topic_ids": [t["id"] for t in topic_summaries[7:]],
        "entries": chunk3_entries,
    }
    sentence_payload = {
        "schema_version": "1.0.0",
        "roadmap": FLUENCY_ROADMAP,
        "formulas": SENTENCE_FORMULAS,
        "scramble_drills": SCRAMBLE_DRILLS,
        "scenarios": SURVIVAL_SCENARIOS,
    }

    curated_out = WORKSPACE_ROOT / "data" / "curated" / "boost"
    public_out = WORKSPACE_ROOT / "app" / "public" / "data"
    strokes_out = public_out / "strokes"
    strokes_out.mkdir(parents=True, exist_ok=True)

    files_to_write = [
        ("boost_manifest.json", manifest_payload),
        ("boost_vocab_chunk_01.json", chunk1_payload),
        ("boost_vocab_chunk_02.json", chunk2_payload),
        ("boost_vocab_chunk_03.json", chunk3_payload),
        ("sentence_builder.json", sentence_payload),
    ]

    for fname, payload in files_to_write:
        sz_curated = _write_json_nfc(curated_out / fname, payload)
        sz_public = _write_json_nfc(public_out / fname, payload)
        print(f"[BOOST] {fname}: {sz_public / 1024:.2f} KB (curated={sz_curated} B)")

    # Export local stroke JSONs for all 400 Boost chars + any extra chars appearing in formulas/drills/scenarios
    stroke_targets = set(seen_boost) | _collect_cjk_chars_from_formulas()
    exported_new = 0
    for ch in sorted(stroke_targets):
        src_stroke = STROKE_PKG_DIR / f"{ch}.json"
        if not src_stroke.exists():
            raise ValueError(f"Missing Make Me a Hanzi stroke JSON in hanzi-writer-data for {ch!r}")
        dest_stroke = strokes_out / f"{ch}.json"
        if not dest_stroke.exists():
            raw_bytes = _nfc(src_stroke.read_text(encoding="utf-8")).encode("utf-8")
            if len(raw_bytes) > MAX_PUBLIC_JSON_BYTES:
                raise ValueError(f"Stroke JSON for {ch!r} exceeds 400 KB")
            dest_stroke.write_bytes(raw_bytes)
            exported_new += 1

    print(
        f"[BOOST] Verified {len(seen_boost)} unique boost Hanzi (+ {len(core_chars)} core = "
        f"{len(core_chars) + len(seen_boost)} live Hanzi), {len(SENTENCE_FORMULAS)} formulas, "
        f"{len(SCRAMBLE_DRILLS)} drills, {len(SURVIVAL_SCENARIOS)} scenarios. "
        f"Exported {exported_new} new local stroke JSONs."
    )
    print("RESULT: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(build_and_export())
