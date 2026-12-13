#!/usr/bin/env python3
"""Curate real contextual Mandarin example sentences from Tatoeba (CC-BY 2.0 FR) for Wave 3-4.

Priority order for each of the 1,900 Wave 3-4 characters:
1. Direct cmn-vie human pair (4-18 CJK chars, prefers sentences containing char's compound).
2. Clean cmn-eng pair (4-16 CJK chars, prefers sentences containing char's compound),
   translated via batch endpoint with strict post-filtering against English leaks / weird artifacts.
3. Outputs data/curated/tatoeba_examples.json (UTF-8 NFC) consumed by build_expansion_waves.py.
"""

from __future__ import annotations

import bz2
import collections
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
from typing import Any, Dict, List, Set, Tuple

from pypinyin import Style, pinyin as pypinyin_fn

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "app" / "public" / "data"
TAT_DIR = ROOT / "data" / "raw" / "tatoeba"
UNIHAN_ZIP = ROOT / "data" / "raw" / "unihan" / "Unihan.zip"
OUT_PATH = ROOT / "data" / "curated" / "tatoeba_examples.json"
SENT_VI_CACHE = ROOT / "data" / "raw" / "tatoeba_vi_cache.json"

CJK_RE = re.compile(r"[\u4e00-\u9fff]")
LATIN_IN_ZH_RE = re.compile(r"[A-Za-zÀ-ỹ]")
BAD_ENG_RE = re.compile(r"\b(Tom|Mary|John|Boston|Sami|Layla|Dima)\b")

# Context-ambiguous trad chars we avoid blindly 1-to-1 substituting if avoidable
_AMBIGUOUS_TRAD = set("發乾後麵歷鐘松表裏雲採徵")


def _load_unambiguous_trad_to_simp() -> Dict[str, str]:
    mapping: Dict[str, str] = {}
    if not UNIHAN_ZIP.exists():
        return mapping
    with zipfile.ZipFile(UNIHAN_ZIP) as zf:
        if "Unihan_Variants.txt" not in zf.namelist():
            return mapping
        with zf.open("Unihan_Variants.txt") as fh:
            for raw_line in fh:
                line = raw_line.decode("utf-8", errors="ignore").strip()
                if not line or line.startswith("#"):
                    continue
                parts = line.split("\t")
                if len(parts) >= 3 and parts[1] == "kSimplifiedVariant":
                    src = chr(int(parts[0][2:], 16))
                    targets = [chr(int(t.split("<")[0][2:], 16)) for t in parts[2].split()]
                    if len(targets) == 1 and targets[0] != src and src not in _AMBIGUOUS_TRAD:
                        mapping[src] = targets[0]
    return mapping


def nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s)


def _cjk_len(s: str) -> int:
    return len(CJK_RE.findall(s))


def _is_clean_cmn(zh: str) -> bool:
    if not zh or LATIN_IN_ZH_RE.search(zh):
        return False
    # Reject brackets/weird editorial markers or dialogue quotes
    if any(bad in zh for bad in ("(", ")", "[", "]", "「", "」", "『", "』", "【", "】", "…", "—")):
        return False
    cnt = _cjk_len(zh)
    if cnt < 4 or cnt > 16:
        return False
    # Skip sentences dominated by traditional-only punctuation or rare characters
    return zh.endswith(("。", "！", "？", ".", "!", "?")) or cnt >= 5


def _zh_to_pinyin(zh: str) -> str:
    tokens = pypinyin_fn(zh, style=Style.TONE, heteronym=False, errors=lambda x: list(x))
    parts: List[str] = []
    punct_map = {"。": ".", "，": ",", "？": "?", "！": "!", "、": ",", "；": ";", "：": ":"}
    for tok in tokens:
        w = tok[0]
        if w in punct_map:
            if parts:
                parts[-1] = parts[-1] + punct_map[w]
            continue
        if w in ("“", "”", "\"", "'", " "):
            continue
        parts.append(w)
    res = " ".join(parts).strip()
    if res:
        res = res[0].upper() + res[1:]
    return nfc(res)


def _translate_batch(texts: List[str]) -> List[str]:
    if not texts:
        return []
    joined = "\n".join(texts)
    url = "https://translate.googleapis.com/translate_a/single?" + urllib.parse.urlencode({
        "client": "gtx",
        "sl": "en",
        "tl": "vi",
        "dt": "t",
        "q": joined,
    })
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"},
            )
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            translated = "".join(seg[0] for seg in data[0] if seg and seg[0])
            lines = translated.split("\n")
            if len(lines) == len(texts):
                return [nfc(x.strip()) for x in lines]
            break
        except Exception:
            time.sleep(0.5 * (attempt + 1))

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
            req = urllib.request.Request(url1, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            out.append(nfc("".join(seg[0] for seg in data[0] if seg and seg[0]).strip()))
            time.sleep(0.03)
        except Exception:
            out.append("")
    return out


def _ensure_sent_vi(eng_list: List[str]) -> Dict[str, str]:
    cache: Dict[str, str] = {}
    if SENT_VI_CACHE.exists():
        try:
            cache = json.loads(SENT_VI_CACHE.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    missing = sorted({s for s in eng_list if s and s not in cache})
    if missing:
        print(f"[TATOEBA] Translating {len(missing)} natural Tatoeba English sentences -> Vietnamese...", flush=True)
        batches: List[List[str]] = []
        cur: List[str] = []
        cur_len = 0
        for s in missing:
            clean_s = s.replace("\n", " ").strip()
            if cur and (len(cur) >= 30 or cur_len + len(clean_s) > 1500):
                batches.append(cur)
                cur = []
                cur_len = 0
            cur.append(clean_s)
            cur_len += len(clean_s) + 1
        if cur:
            batches.append(cur)

        done = 0
        with ThreadPoolExecutor(max_workers=4) as ex:
            fut_map = {ex.submit(_translate_batch, b): b for b in batches}
            for fut in as_completed(fut_map):
                src_b = fut_map[fut]
                res_b = fut.result()
                for src, vi in zip(src_b, res_b):
                    if vi:
                        cache[src] = vi
                done += len(src_b)
                if done % 300 < 35 or done == len(missing):
                    print(f"  Translated {done}/{len(missing)} sentences...", flush=True)

        SENT_VI_CACHE.write_text(
            nfc(json.dumps(cache, ensure_ascii=False, indent=2) + "\n"),
            encoding="utf-8",
        )
    return cache


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")

    # 1. Load Wave 3-4 target chars and their main compounds
    targets: List[Tuple[str, List[str]]] = []
    for pat in ("wave3_chunk_*.json", "wave4_chunk_*.json"):
        for p in sorted(DATA_DIR.glob(pat)):
            for e in json.loads(p.read_text(encoding="utf-8")).get("entries", []):
                cws = [c["word"] for c in e.get("compounds", []) if c.get("word")]
                targets.append((e["char"], cws))

    # 2. Load Tatoeba cmn, vie, eng
    cmn: Dict[str, str] = {}
    with bz2.open(TAT_DIR / "cmn_sentences.tsv.bz2", "rt", encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) >= 3 and _is_clean_cmn(p[2].strip()):
                cmn[p[0]] = nfc(p[2].strip())

    vie: Dict[str, str] = {}
    with bz2.open(TAT_DIR / "vie_sentences.tsv.bz2", "rt", encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) >= 3:
                vie[p[0]] = nfc(p[2].strip())

    eng: Dict[str, str] = {}
    with bz2.open(TAT_DIR / "eng_sentences.tsv.bz2", "rt", encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) >= 3:
                txt = p[2].strip()
                if 6 <= len(txt) <= 120 and not BAD_ENG_RE.search(txt):
                    eng[p[0]] = nfc(txt)

    # Inverted index: char -> candidate sentence IDs
    vie_pairs: List[Tuple[str, str, str]] = []  # (zh, vie, cid)
    with bz2.open(TAT_DIR / "cmn-vie_links.tsv.bz2", "rt", encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) >= 2 and p[0] in cmn and p[1] in vie:
                vie_pairs.append((cmn[p[0]], vie[p[1]], p[0]))

    eng_pairs: List[Tuple[str, str, str]] = []  # (zh, eng, cid)
    seen_cmn_eng: Set[str] = set()
    with bz2.open(TAT_DIR / "cmn-eng_links.tsv.bz2", "rt", encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) >= 2 and p[0] not in seen_cmn_eng and p[0] in cmn and p[1] in eng:
                seen_cmn_eng.add(p[0])
                eng_pairs.append((cmn[p[0]], eng[p[1]], p[0]))

    trad_to_simp = _load_unambiguous_trad_to_simp()
    trad_only_set = set(trad_to_simp.keys()) | _AMBIGUOUS_TRAD

    def _to_simp(zh: str) -> str:
        return "".join(trad_to_simp.get(c, c) for c in zh)

    # Index by character for fast lookup (using simplified normalized text where safe)
    vie_by_char: Dict[str, List[Tuple[str, str, int]]] = collections.defaultdict(list)
    for zh, vi, _ in vie_pairs:
        has_trad = 1 if any(c in trad_only_set for c in zh) else 0
        if has_trad and any(c in _AMBIGUOUS_TRAD for c in zh):
            continue
        zh_norm = _to_simp(zh) if has_trad else zh
        for ch in set(CJK_RE.findall(zh_norm)):
            vie_by_char[ch].append((zh_norm, vi, has_trad))

    eng_by_char: Dict[str, List[Tuple[str, str, int]]] = collections.defaultdict(list)
    for zh, en, _ in eng_pairs:
        has_trad = 1 if any(c in trad_only_set for c in zh) else 0
        if has_trad and any(c in _AMBIGUOUS_TRAD for c in zh):
            continue
        zh_norm = _to_simp(zh) if has_trad else zh
        for ch in set(CJK_RE.findall(zh_norm)):
            eng_by_char[ch].append((zh_norm, en, has_trad))

    # Pick best candidate for each char (strongly preferring native Simplified sentences!)
    chosen_vie: Dict[str, Tuple[str, str]] = {}
    chosen_eng: Dict[str, Tuple[str, str]] = {}
    used_sentences: Dict[str, int] = collections.Counter()

    def _pick_best(cands: List[Tuple[str, str, int]], cws: List[str]) -> Tuple[str, str] | None:
        if not cands:
            return None
        def score(item: Tuple[str, str, int]) -> Tuple[int, int, int, int, int]:
            zh, trans, has_trad = item
            has_cw = 0 if any(cw in zh for cw in cws) else 1
            reuse = used_sentences[zh]
            cjk_n = _cjk_len(zh)
            len_pen = abs(cjk_n - 9)
            return (has_trad, has_cw, reuse, len_pen, len(trans))
        best = min(cands, key=score)
        used_sentences[best[0]] += 1
        return (best[0], best[1])

    for ch, cws in targets:
        best_v = _pick_best(vie_by_char.get(ch, []), cws)
        if best_v:
            chosen_vie[ch] = best_v
            continue
        best_e = _pick_best(eng_by_char.get(ch, []), cws)
        if best_e:
            chosen_eng[ch] = best_e

    vi_map = _ensure_sent_vi([en for _, en in chosen_eng.values()])

    out: Dict[str, Dict[str, str]] = {}
    native_vie_cnt = 0
    trans_eng_cnt = 0
    for ch, _ in targets:
        if ch in chosen_vie:
            zh, vi = chosen_vie[ch]
            py = _zh_to_pinyin(zh)
            out[ch] = {"zh": zh, "pinyin": py, "meaning_vi": vi, "source": "tatoeba_cmn_vie"}
            native_vie_cnt += 1
        elif ch in chosen_eng:
            zh, en = chosen_eng[ch]
            vi = vi_map.get(en, "").strip()
            if vi and not re.search(r"\b(the|this|that|is|are|was|were|have|has)\b", vi.lower()):
                py = _zh_to_pinyin(zh)
                out[ch] = {"zh": zh, "pinyin": py, "meaning_vi": vi, "source": "tatoeba_cmn_eng"}
                trans_eng_cnt += 1

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(
        nfc(json.dumps({
            "schema_version": "1.0.0",
            "license": "CC-BY 2.0 FR (Tatoeba)",
            "total": len(out),
            "native_cmn_vie": native_vie_cnt,
            "translated_cmn_eng": trans_eng_cnt,
            "examples": out,
        }, ensure_ascii=False, indent=2) + "\n"),
        encoding="utf-8",
    )
    print(f"[TATOEBA] Saved {len(out)}/1900 real examples (native cmn-vie={native_vie_cnt}, cmn-eng={trans_eng_cnt}) -> {OUT_PATH.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
