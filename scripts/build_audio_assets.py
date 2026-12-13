#!/usr/bin/env python3
"""Pre-generate lightweight Mandarin (zh-CN) MP3 pronunciation clips +
`app/public/data/audio_manifest.json` for Hán Tự Gốc.

Vietnamese descriptions are intentionally text-only (no heavy Vietnamese MP3 audio)
to keep the web bundle ultra-fast and lightweight on Vercel.
"""

from __future__ import annotations

import argparse
import asyncio
from concurrent.futures import ThreadPoolExecutor, as_completed
import hashlib
import json
import re
import shutil
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Dict, List, Tuple

try:
    import edge_tts
except ImportError:  # pragma: no cover
    edge_tts = None  # type: ignore[assignment]

ZH_VOICE = "google-tts-zh-CN"
EDGE_ZH_FALLBACK = "zh-CN-XiaoxiaoNeural"
MAX_MANIFEST_BYTES = 400 * 1024
GOOGLE_TTS_ENDPOINT = "https://translate.google.com/translate_tts"


def load_all_hanzi_entries(root: Path) -> List[dict]:
    data_dir = root / "app" / "public" / "data"
    chunks = sorted(data_dir.glob("hanzi_chunk_*.json"))
    entries: List[dict] = []
    for chunk in chunks:
        entries.extend(json.loads(chunk.read_text(encoding="utf-8")).get("entries", []))
    if not entries:
        gold = root / "data" / "samples" / "gold_hanzi_samples.json"
        if gold.exists():
            entries.extend(json.loads(gold.read_text(encoding="utf-8")).get("entries", []))
    return entries


def load_all_boost_entries(root: Path) -> List[dict]:
    data_dir = root / "app" / "public" / "data"
    chunks = sorted(data_dir.glob("boost_vocab_chunk_*.json"))
    entries: List[dict] = []
    for chunk in chunks:
        entries.extend(json.loads(chunk.read_text(encoding="utf-8")).get("entries", []))
    return entries


def load_all_expansion_entries(root: Path) -> List[dict]:
    data_dir = root / "app" / "public" / "data"
    entries: List[dict] = []
    for pat in ("wave3_chunk_*.json", "wave4_chunk_*.json"):
        for chunk in sorted(data_dir.glob(pat)):
            entries.extend(json.loads(chunk.read_text(encoding="utf-8")).get("entries", []))
    return entries


def load_sentence_builder(root: Path) -> dict | None:
    sb_path = root / "app" / "public" / "data" / "sentence_builder.json"
    if not sb_path.exists():
        return None
    return json.loads(sb_path.read_text(encoding="utf-8"))


def load_expansion_practice(root: Path) -> dict | None:
    ep_path = root / "app" / "public" / "data" / "expansion_practice.json"
    if not ep_path.exists():
        return None
    return json.loads(ep_path.read_text(encoding="utf-8"))


def load_short_reading_sentences(root: Path) -> List[str]:
    """Extract all Mandarin sentences from SHORT_READING_PASSAGES in BoostSentenceLabView.tsx."""
    tsx_path = root / "app" / "src" / "components" / "BoostSentenceLabView.tsx"
    if not tsx_path.exists():
        return []
    text = tsx_path.read_text(encoding="utf-8")
    m = re.search(
        r"const\s+SHORT_READING_PASSAGES\b[^=]*=\s*\[(?P<body>.*?)\n\];",
        text,
        flags=re.DOTALL,
    )
    if not m:
        return []
    sentences: List[str] = []
    for match in re.finditer(r"zh:\s*['\"]([^'\"]+)['\"]", m.group("body")):
        val = unicodedata.normalize("NFC", match.group(1).strip())
        if val and val not in sentences:
            sentences.append(val)
    return sentences


def collect_zh_texts(
    hanzi_entries: List[dict],
    phonetics_curriculum: dict,
    manifest_data: dict | None,
    include_sentences: bool = True,
    boost_entries: List[dict] | None = None,
    sentence_builder: dict | None = None,
    expansion_practice: dict | None = None,
    short_reading_sentences: List[str] | None = None,
) -> List[str]:
    seen = set()
    ordered: List[str] = []

    def add(txt: str | None) -> None:
        if not txt:
            return
        t = unicodedata.normalize("NFC", txt.strip())
        if t and t not in seen:
            seen.add(t)
            ordered.append(t)

    def add_cjk_chars(txt: str | None) -> None:
        if not txt:
            return
        for ch in unicodedata.normalize("NFC", txt):
            if "\u4e00" <= ch <= "\u9fff":
                add(ch)

    for entry in hanzi_entries:
        add(entry["char"])
        for cw in entry.get("structure", {}).get("compound_words", []):
            add(cw.get("word"))
        if include_sentences:
            for ex in entry.get("usage", {}).get("example_sentences", []):
                add(ex.get("zh"))

    if manifest_data:
        for day in manifest_data.get("days", []):
            for dlg in day.get("dialogues", []):
                add(dlg.get("zh"))

    for tp in phonetics_curriculum.get("tone_pairs", []):
        add(tp.get("word"))
    for sr in phonetics_curriculum.get("sandhi_rules", []):
        for ex in sr.get("examples", []):
            add(ex.get("word"))
    for grp in phonetics_curriculum.get("initials_groups", []):
        for item in grp.get("items", []):
            add(item.get("sample_char"))
    for grp in phonetics_curriculum.get("finals_groups", []):
        for item in grp.get("items", []):
            add(item.get("sample_char"))
    for ex in phonetics_curriculum.get("sight_to_sound", {}).get("non_phonetic_guide", {}).get("examples", []):
        add(ex.get("char"))
    for q in phonetics_curriculum.get("sight_to_sound", {}).get("guess_quiz", []):
        add(q.get("char"))

    # /boost +400 everyday vocabulary characters and example sentences
    if boost_entries:
        for entry in boost_entries:
            add(entry.get("char"))
            if include_sentences:
                ex = entry.get("example")
                if isinstance(ex, dict):
                    add(ex.get("zh"))

    # /boost sentence builder (Wave 1-2) + expansion practice (Wave 3-4): formulas, slot options, scramble drills, scenarios, and clickable CJK chars
    for practice_bundle in (sentence_builder, expansion_practice):
        if not practice_bundle:
            continue
        for formula in practice_bundle.get("formulas", []):
            slots = formula.get("slots", []) if isinstance(formula, dict) else []
            default_parts: List[str] = []
            for slot in slots:
                opts = slot.get("options", []) if isinstance(slot, dict) else []
                if opts and isinstance(opts[0], dict) and opts[0].get("zh"):
                    default_parts.append(str(opts[0]["zh"]))
                for opt in opts:
                    if isinstance(opt, dict):
                        opt_zh = opt.get("zh")
                        add(opt_zh)
                        add_cjk_chars(opt_zh)
            if include_sentences and default_parts:
                add("".join(default_parts))
            if include_sentences and isinstance(formula, dict):
                tx = formula.get("transform_examples")
                if isinstance(tx, dict):
                    for key in ("affirmative_zh", "negative_zh", "question_zh"):
                        val = tx.get(key)
                        if isinstance(val, str) and val.strip():
                            for seg in val.split(" / "):
                                add(seg)
                                add_cjk_chars(seg)
                ct = formula.get("compare_table")
                if isinstance(ct, list):
                    for row in ct:
                        if isinstance(row, dict) and isinstance(row.get("example_zh"), str):
                            for seg in row["example_zh"].split(" / "):
                                add(seg)
                                add_cjk_chars(seg)

        for drill in practice_bundle.get("scramble_drills", []):
            if isinstance(drill, dict):
                target_zh = drill.get("target_zh")
                if include_sentences:
                    add(target_zh)
                add_cjk_chars(target_zh)

        for scenario in practice_bundle.get("scenarios", []):
            phrases = scenario.get("phrases", []) if isinstance(scenario, dict) else []
            for ph in phrases:
                if isinstance(ph, dict):
                    ph_zh = ph.get("zh")
                    if include_sentences:
                        add(ph_zh)
                    add_cjk_chars(ph_zh)

    # Short Reading Passages (BoostSentenceLabView.tsx) — 11 graded Mandarin sentences
    if short_reading_sentences:
        for sent in short_reading_sentences:
            if include_sentences:
                add(sent)
            add_cjk_chars(sent)

    return ordered


def split_text_for_tts(text: str, max_len: int = 180) -> List[str]:
    cleaned = re.sub(r"\s+", " ", text).strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_len:
        return [cleaned]
    return [cleaned[i : i + max_len] for i in range(0, len(cleaned), max_len)]


def fetch_google_tts_mp3(text: str, lang: str, timeout: float = 12.0) -> bytes:
    parts = split_text_for_tts(text, max_len=180)
    if not parts:
        raise ValueError("Empty text for Google TTS")

    audio_chunks: List[bytes] = []
    for idx, part in enumerate(parts):
        if idx > 0:
            time.sleep(0.05)
        params = urllib.parse.urlencode({
            "ie": "UTF-8",
            "client": "tw-ob",
            "tl": lang,
            "q": part,
        })
        url = f"{GOOGLE_TTS_ENDPOINT}?{params}"
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                "Referer": "https://translate.google.com/",
            },
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status = getattr(resp, "status", 200)
            if status != 200:
                raise RuntimeError(f"HTTP {status} from Google TTS")
            data = resp.read()
        if len(data) < 256:
            raise ValueError(f"Empty audio chunk ({len(data)} B) for: {part[:30]}")
        audio_chunks.append(data)
    return b"".join(audio_chunks)


async def _edge_tts_fallback(text: str, edge_voice: str) -> bytes:
    if edge_tts is None:
        raise RuntimeError("edge_tts not installed")
    comm = edge_tts.Communicate(text, edge_voice)
    chunks: List[bytes] = []
    async for part in comm.stream():
        if part["type"] == "audio":
            chunks.append(part["data"])
    data = b"".join(chunks)
    if len(data) < 256:
        raise ValueError(f"Empty Edge TTS fallback payload ({len(data)} B)")
    return data


def synthesize_one(
    text: str,
    dest: Path,
    force: bool,
) -> Tuple[str, bool, str]:
    if not force and dest.exists() and dest.stat().st_size > 512:
        return (dest.name, True, "cached")

    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".mp3.tmp")
    last_err = ""
    for attempt in range(3):
        try:
            time.sleep(0.05)
            data = fetch_google_tts_mp3(text, "zh-CN", timeout=12.0)
            tmp.write_bytes(data)
            tmp.replace(dest)
            return (dest.name, True, f"ok ({len(data)} B)")
        except Exception as exc:
            last_err = str(exc)
            if tmp.exists():
                tmp.unlink(missing_ok=True)
            time.sleep(0.4 * (attempt + 1))

    try:
        data = asyncio.run(asyncio.wait_for(_edge_tts_fallback(text, EDGE_ZH_FALLBACK), timeout=12.0))
        tmp.write_bytes(data)
        tmp.replace(dest)
        return (dest.name, True, f"ok-edge-fallback ({len(data)} B)")
    except Exception as exc:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        return (dest.name, False, f"{last_err}; edge fallback: {exc}")


def synthesize_syllable_mp3(
    sample_char: str,
    py_num: str,
    dest: Path,
    force: bool,
) -> Tuple[str, bool, str]:
    if not force and dest.exists() and dest.stat().st_size > 256:
        return (py_num, True, "cached")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".mp3.tmp")
    last_err = ""
    for attempt in range(3):
        try:
            data = asyncio.run(asyncio.wait_for(_edge_tts_fallback(sample_char, EDGE_ZH_FALLBACK), timeout=15.0))
            tmp.write_bytes(data)
            tmp.replace(dest)
            return (py_num, True, f"ok ({len(data)} B)")
        except Exception as exc:
            last_err = str(exc)
            if tmp.exists():
                tmp.unlink(missing_ok=True)
            time.sleep(0.3 * (attempt + 1))
    # Fallback to Google TTS single-char
    try:
        data = fetch_google_tts_mp3(sample_char, "zh-CN", timeout=12.0)
        tmp.write_bytes(data)
        tmp.replace(dest)
        return (py_num, True, f"ok-gtts ({len(data)} B)")
    except Exception as exc:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        return (py_num, False, f"edge={last_err}; gtts={exc}")


def run_build(root: Path, force: bool, include_sentences: bool, offline_manifest_only: bool) -> int:
    # Ensure heavy Vietnamese audio directory is removed (text-only Vietnamese descriptions)
    vi_dir = root / "app" / "public" / "audio" / "vi"
    if vi_dir.exists():
        shutil.rmtree(vi_dir)
        print("[CLEAN] Removed heavy Vietnamese audio directory: app/public/audio/vi/")

    hanzi_entries = load_all_hanzi_entries(root)
    boost_entries = load_all_boost_entries(root)
    expansion_entries = load_all_expansion_entries(root)
    sentence_builder = load_sentence_builder(root)
    expansion_practice = load_expansion_practice(root)
    short_reading_sentences = load_short_reading_sentences(root)
    phon_path = root / "app" / "public" / "data" / "phonetics_curriculum.json"
    phon_curr = json.loads(phon_path.read_text(encoding="utf-8"))
    manifest_file = root / "app" / "public" / "data" / "hanzi_manifest.json"
    curriculum_manifest = (
        json.loads(manifest_file.read_text(encoding="utf-8"))
        if manifest_file.exists()
        else None
    )

    zh_texts = collect_zh_texts(
        hanzi_entries,
        phon_curr,
        curriculum_manifest,
        include_sentences=include_sentences,
        boost_entries=boost_entries,
        sentence_builder=sentence_builder,
        expansion_practice=expansion_practice,
        short_reading_sentences=short_reading_sentences,
    )
    zh_dir = root / "app" / "public" / "audio" / "zh"

    zh_map: Dict[str, str] = {}
    seen_fnames: Dict[str, str] = {}
    failures: List[Tuple[str, str]] = []
    if offline_manifest_only:
        for txt in zh_texts:
            digest = hashlib.sha1(txt.encode("utf-8")).hexdigest()[:10]
            fname = f"zh_{digest}.mp3"
            if fname in seen_fnames and seen_fnames[fname] != txt:
                raise RuntimeError(
                    f"SHA-1 prefix collision for {fname}: {seen_fnames[fname]!r} vs {txt!r}"
                )
            seen_fnames[fname] = txt
            if (zh_dir / fname).exists():
                zh_map[txt] = f"/audio/zh/{fname}"
    else:
        jobs: List[Tuple[str, Path]] = []
        for txt in zh_texts:
            digest = hashlib.sha1(txt.encode("utf-8")).hexdigest()[:10]
            fname = f"zh_{digest}.mp3"
            if fname in seen_fnames and seen_fnames[fname] != txt:
                raise RuntimeError(
                    f"SHA-1 prefix collision for {fname}: {seen_fnames[fname]!r} vs {txt!r}"
                )
            seen_fnames[fname] = txt
            zh_map[txt] = f"/audio/zh/{fname}"
            jobs.append((txt, zh_dir / fname))

        print(f"Synthesizing {len(jobs)} lightweight Mandarin ({ZH_VOICE}) clips...", flush=True)
        results: List[Tuple[str, bool, str]] = []
        total = len(jobs)
        with ThreadPoolExecutor(max_workers=4) as executor:
            future_map = {
                executor.submit(synthesize_one, txt, dest, force): dest.name
                for txt, dest in jobs
            }
            for idx, fut in enumerate(as_completed(future_map), start=1):
                res = fut.result()
                results.append(res)
                if idx % 50 == 0 or idx == total or not res[1]:
                    print(f"  Progress: {idx}/{total} ({res[0]}: {res[2]})", flush=True)

        failures = [(name, msg) for name, ok, msg in results if not ok]
        cached_count = sum(1 for _, ok, msg in results if ok and msg == "cached")
        new_count = sum(1 for _, ok, msg in results if ok and msg.startswith("ok"))
        print(f"Mandarin audio finished: {new_count} newly generated, {cached_count} cached, {len(failures)} failed.")
        if failures:
            for name, msg in failures[:10]:
                print(f"  [FAIL] {name}: {msg}", file=sys.stderr)
            # Keep only existing MP3s in manifest instead of broken URLs
            zh_map = {
                txt: url
                for txt, url in zh_map.items()
                if (zh_dir / Path(url).name).exists()
            }

    # 2. Syllable-based MP3 synthesis for 100% 2,500-char coverage + all 43 polyphone readings
    syllable_map: Dict[str, str] = {}
    syllable_sample_char: Dict[str, Tuple[int, str]] = {}

    def _safe_py_key(py_num: str) -> str:
        return (
            py_num.strip()
            .lower()
            .replace("ü", "v")
            .replace("ê", "e")
        )

    # First reuse already-covered primary readings from Wave 1-2
    for e in hanzi_entries:
        ch = str(e.get("char") or "")
        py_num = str((e.get("pronunciation") or {}).get("pinyin_numbered") or "")
        rds = (e.get("pronunciation") or {}).get("readings") or e.get("readings") or []
        if ch and py_num and ch in zh_map and py_num not in syllable_map:
            # Prefer unambiguous monophone chars for syllable sample accuracy
            if len(rds) <= 1:
                syllable_map[py_num] = zh_map[ch]
        for rd in rds:
            r_py = str(rd.get("pinyin_numbered") or "")
            if r_py and r_py not in syllable_sample_char:
                syllable_sample_char[r_py] = (1, ch)

    for grp in (boost_entries, expansion_entries):
        for e in grp:
            ch = str(e.get("char") or "")
            py_num = str(e.get("pinyin_numbered") or "")
            rds = e.get("readings") or []
            if ch and py_num and ch in zh_map and py_num not in syllable_map and len(rds) <= 1:
                syllable_map[py_num] = zh_map[ch]
            if ch and py_num:
                # Prefer primary monophone char as TTS exemplar
                prio = 0 if len(rds) <= 1 else 2
                if py_num not in syllable_sample_char or prio < syllable_sample_char[py_num][0]:
                    syllable_sample_char[py_num] = (prio, ch)
            for rd in rds:
                r_py = str(rd.get("pinyin_numbered") or "")
                if r_py and r_py not in syllable_sample_char:
                    syllable_sample_char[r_py] = (3, ch)

    # Fallback exemplar pass for any covered char whose primary reading had polyphones
    for e in hanzi_entries:
        ch = str(e.get("char") or "")
        py_num = str((e.get("pronunciation") or {}).get("pinyin_numbered") or "")
        if ch and py_num and ch in zh_map and py_num not in syllable_map:
            syllable_map[py_num] = zh_map[ch]

    # Collect all Wave 3-4 chars and secondary reading syllables needing MP3s
    missing_syls: Dict[str, str] = {}
    for e in (*hanzi_entries, *boost_entries, *expansion_entries):
        py_num = str(
            (e.get("pronunciation") or {}).get("pinyin_numbered")
            or e.get("pinyin_numbered")
            or ""
        )
        rds = (e.get("pronunciation") or {}).get("readings") or e.get("readings") or []
        for py in [py_num, *[str(r.get("pinyin_numbered") or "") for r in rds]]:
            if py and py not in syllable_map and py not in missing_syls:
                exemplar = syllable_sample_char.get(py, (9, e.get("char", "")))[1]
                if exemplar:
                    missing_syls[py] = exemplar

    if not offline_manifest_only and missing_syls and expansion_entries:
        syl_jobs = [
            (exemplar, py_num, zh_dir / f"syl_{_safe_py_key(py_num)}.mp3")
            for py_num, exemplar in sorted(missing_syls.items())
        ]
        print(f"[SYLLABLES] Synthesizing {len(syl_jobs)} missing Mandarin syllable MP3s (edge-tts {EDGE_ZH_FALLBACK})...", flush=True)
        syl_fail = 0
        with ThreadPoolExecutor(max_workers=6) as executor:
            fmap = {
                executor.submit(synthesize_syllable_mp3, ex_ch, py_num, dest, force): (py_num, dest)
                for ex_ch, py_num, dest in syl_jobs
            }
            for idx, fut in enumerate(as_completed(fmap), start=1):
                py_num, dest = fmap[fut]
                _, ok, msg = fut.result()
                if ok and dest.exists():
                    syllable_map[py_num] = f"/audio/zh/{dest.name}"
                else:
                    syl_fail += 1
                    print(f"  [SYL FAIL] {py_num}: {msg}", file=sys.stderr)
                if idx % 100 == 0 or idx == len(syl_jobs):
                    print(f"  Syllables progress: {idx}/{len(syl_jobs)} (failures={syl_fail})", flush=True)
    else:
        for py_num in missing_syls:
            cand = zh_dir / f"syl_{_safe_py_key(py_num)}.mp3"
            if cand.exists():
                syllable_map[py_num] = f"/audio/zh/{cand.name}"

    # Map all remaining uncovered chars (Wave 3-4) into zh_map via syllable_map
    for e in expansion_entries:
        ch = str(e.get("char") or "")
        py_num = str(e.get("pinyin_numbered") or "")
        if ch and ch not in zh_map and py_num in syllable_map:
            zh_map[ch] = syllable_map[py_num]

    # Prune stale unreferenced Mandarin MP3s to keep deployment lean
    referenced_names = {Path(url).name for url in zh_map.values()} | {
        Path(url).name for url in syllable_map.values()
    }
    if zh_dir.exists():
        pruned = 0
        for stale in zh_dir.glob("*.mp3"):
            if stale.name not in referenced_names:
                stale.unlink(missing_ok=True)
                pruned += 1
        if pruned:
            print(f"[CLEAN] Pruned {pruned} unreferenced Mandarin MP3 files from app/public/audio/zh/")

    manifest = {
        "schema_version": "2.1.0",
        "voices": {
            "vi": "",
            "zh": ZH_VOICE,
        },
        "vi": {},
        "zh": zh_map,
        "syllables": syllable_map,
    }
    manifest_path = root / "app" / "public" / "data" / "audio_manifest.json"
    serialized = unicodedata.normalize("NFC", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    raw_bytes = serialized.encode("utf-8")
    if len(raw_bytes) > MAX_MANIFEST_BYTES:
        serialized = unicodedata.normalize("NFC", json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + "\n")
        raw_bytes = serialized.encode("utf-8")
    if len(raw_bytes) > MAX_MANIFEST_BYTES:
        print(f"[ERROR] audio_manifest.json exceeds 400 KB ({len(raw_bytes)} B)", file=sys.stderr)
        return 1
    manifest_path.write_bytes(raw_bytes)
    print(f"[EXPORT] app/public/data/audio_manifest.json ({len(raw_bytes)} bytes, {len(zh_map)} zh clips, {len(syllable_map)} syllables, 0 vi clips)")
    if failures:
        return 1
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Build lightweight Mandarin zh-CN MP3 pronunciation clips.")
    parser.add_argument("--root", default=".", help="Workspace root directory")
    parser.add_argument("--force", action="store_true", help="Re-generate existing MP3 files")
    parser.add_argument("--skip-sentences", action="store_true", help="Skip generating MP3s for character example sentences")
    parser.add_argument("--offline-manifest-only", action="store_true", help="Only rebuild manifest from cached MP3s")
    args = parser.parse_args()
    return run_build(Path(args.root).resolve(), args.force, not args.skip_sentences, args.offline_manifest_only)


if __name__ == "__main__":
    raise SystemExit(main())
