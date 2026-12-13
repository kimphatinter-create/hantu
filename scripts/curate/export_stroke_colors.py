#!/usr/bin/env python3
"""Export compact stroke_colors.json overlay (<= 400 KB) from app/public/data/strokes/*.json.

Allows Vercel remote builds to omit 2,560 redundant stroke JSONs from upload while
re-attaching semanticStrokes/phoneticStrokes/semanticPart/phoneticPart during `vite build`.
"""

from __future__ import annotations

import json
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "app" / "public" / "data"
STROKES_DIR = DATA_DIR / "strokes"


def nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text)


def main() -> None:
    entries: dict[str, dict[str, Any]] = {}
    for p in sorted(STROKES_DIR.glob("*.json")):
        char = nfc(p.stem)
        data = json.loads(p.read_text(encoding="utf-8"))
        sem = data.get("semanticStrokes")
        phon = data.get("phoneticStrokes")
        sp = data.get("semanticPart")
        pp = data.get("phoneticPart")
        if not any([sem, phon, sp, pp]):
            continue
        rec: dict[str, Any] = {}
        if sem:
            rec["s"] = sem
        if phon:
            rec["p"] = phon
        if sp:
            rec["sp"] = nfc(str(sp))
        if pp:
            rec["pp"] = nfc(str(pp))
        entries[char] = rec

    payload = {
        "schema_version": "1.0.0",
        "total_chars": len(entries),
        "entries": entries,
    }
    out_path = DATA_DIR / "stroke_colors.json"
    out_path.write_text(
        nfc(json.dumps(payload, ensure_ascii=False, separators=(",", ":"))),
        encoding="utf-8",
    )
    kb = out_path.stat().st_size / 1024.0
    print(f"Generated stroke_colors.json: {kb:.2f} KB (entries={len(entries)})")
    if kb > 400.0:
        raise SystemExit(f"ERROR: stroke_colors.json exceeds 400 KB ({kb:.2f} KB)")


if __name__ == "__main__":
    main()
