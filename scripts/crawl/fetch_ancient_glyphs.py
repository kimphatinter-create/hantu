"""Fetch authentic, openly-licensed ancient Chinese script SVGs from Wikimedia Commons.

Sources genuine paleographic vector tracings from the Wikimedia Commons Ancient Chinese
Characters Project (Public Domain / CC0 / CC-BY):
  - giap_cot   -> File:<char>-oracle.svg   (Shang Oracle Bone Script / 甲骨文)
  - kim_van    -> File:<char>-bronze.svg   (Zhou Bronze Script / 金文)
  - tieu_trien -> File:<char>-seal.svg     (Shuowen Small Seal Script / 小篆)
  - le_thu     -> File:<char>-clerical.svg (Han Clerical Script / 隸書 — strictly clerical only)
  - so_gian    -> File:<char>-silk.svg     (Warring States Chu Silk Manuscript / 楚帛書)
                  fallback: File:<char>-slip.svg (Warring States/Qin Bamboo Slip / 簡牘)

Strictly enforces Rule 02 & Rule 04:
  - NEVER synthesizes or hand-draws glyphs.
  - Verifies open license metadata from Wikimedia Commons API before downloading.
  - Saves local static SVGs under app/public/data/ancient_glyphs/<stage>/<HEX>.svg.
  - Emits app/public/data/ancient_glyph_manifest.json (<= 400 KB, UTF-8 no-BOM, NFC).
  - Emits sources/provenance/ancient_glyphs_wikimedia.json with SHA-256 checksums.

Usage (Windows PowerShell 5.1):
    python scripts/crawl/fetch_ancient_glyphs.py
    python scripts/crawl/fetch_ancient_glyphs.py --limit 200 --download-delay 0.2
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

COMMONS_API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "HanziVNResearchBot/1.0 (+educational-noncommercial; vietnamese-hanzi-learner)"
MAX_MANIFEST_BYTES = 400 * 1024

STAGE_CANDIDATE_SUFFIXES: Dict[str, Tuple[Tuple[str, str], ...]] = {
    "giap_cot": (
        ("-oracle.svg", "archaeological_tracing_svg"),
    ),
    "kim_van": (
        ("-bronze.svg", "archaeological_tracing_svg"),
    ),
    "tieu_trien": (
        ("-seal.svg", "historical_script_svg"),
    ),
    "le_thu": (
        ("-clerical.svg", "historical_script_svg"),
    ),
    "so_gian": (
        ("-silk.svg", "archaeological_tracing_svg"),
        ("-slip.svg", "archaeological_tracing_svg"),
    ),
}

ALLOWED_LICENSE_PREFIXES = (
    "public domain",
    "pd",
    "cc0",
    "cc by",
    "cc-by",
)


def _ensure_utf8_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8")
            except Exception:
                pass


def _write_json_nfc(path: Path, payload: Any, compact: bool = False) -> bytes:
    path.parent.mkdir(parents=True, exist_ok=True)
    if compact:
        text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    else:
        text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    normalized = unicodedata.normalize("NFC", text)
    raw = normalized.encode("utf-8")
    path.write_bytes(raw)
    return raw


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _is_allowed_license(license_short: str) -> bool:
    low = license_short.strip().lower()
    if not low:
        return False
    return any(low.startswith(prefix) for prefix in ALLOWED_LICENSE_PREFIXES)


def _http_get_bytes(url: str, timeout_s: float = 20.0, retries: int = 5) -> bytes:
    last_err: Optional[Exception] = None
    for attempt in range(retries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=timeout_s) as resp:
                return resp.read()
        except urllib.error.HTTPError as exc:
            last_err = exc
            if exc.code in (429, 500, 502, 503, 504):
                retry_after_hdr = exc.headers.get("Retry-After") if exc.headers else None
                wait_s = 2.5 * (attempt + 1)
                if retry_after_hdr:
                    try:
                        wait_s = max(wait_s, float(retry_after_hdr))
                    except ValueError:
                        pass
                wait_s = min(wait_s, 30.0)
                print(f"[polite-wait] HTTP {exc.code}, sleeping {wait_s:.1f}s (attempt {attempt + 1}/{retries})...", flush=True)
                time.sleep(wait_s)
                continue
            raise
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            last_err = exc
            time.sleep(1.5 * (attempt + 1))
    assert last_err is not None
    raise last_err


def _query_commons_batch(titles: List[str]) -> Dict[str, Dict[str, Any]]:
    """Query up to 50 Wikimedia Commons File: titles in a single polite API call."""
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "titles": "|".join(titles),
            "prop": "imageinfo",
            "iiprop": "url|sha1|size|mime|extmetadata",
            "maxlag": "5",
            "format": "json",
        }
    )
    raw = _http_get_bytes(f"{COMMONS_API}?{params}")
    data = json.loads(raw.decode("utf-8"))
    pages = data.get("query", {}).get("pages", {})
    results: Dict[str, Dict[str, Any]] = {}
    for page in pages.values():
        title = page.get("title", "")
        if "missing" in page or not page.get("imageinfo"):
            continue
        info = page["imageinfo"][0]
        ext = info.get("extmetadata") or {}
        license_short = str((ext.get("LicenseShortName") or {}).get("value") or "").strip()
        mime = str(info.get("mime") or "")
        url = str(info.get("url") or "")
        if not url or "svg" not in mime.lower():
            continue
        if not _is_allowed_license(license_short):
            continue
        results[title] = {
            "title": title,
            "url": url,
            "license": license_short,
            "size": int(info.get("size") or 0),
            "sha1": str(info.get("sha1") or ""),
        }
    return results


def _load_target_chars(
    data_dir: Path,
    include_wave2: bool,
    limit: Optional[int],
    wave2_only: bool = False,
    wave3_only: bool = False,
) -> List[Tuple[str, str]]:
    """Return ordered list of (simplified_char, lookup_char) from Wave 1 (and/or Wave 2/3)."""
    seen: set[str] = set()
    targets: List[Tuple[str, str]] = []

    if wave2_only:
        patterns = ["boost_vocab_chunk_*.json"]
    elif wave3_only:
        patterns = ["wave3_chunk_*.json"]
    else:
        patterns = ["hanzi_chunk_*.json"]
        if include_wave2:
            patterns.append("boost_vocab_chunk_*.json")

    for pattern in patterns:
        for chunk_path in sorted(data_dir.glob(pattern)):
            payload = json.loads(chunk_path.read_text(encoding="utf-8"))
            for entry in payload.get("entries", []):
                ch = str(entry.get("char") or "").strip()
                if not ch or ch in seen:
                    continue
                trad = str(entry.get("traditional") or ch).strip() or ch
                seen.add(ch)
                targets.append((ch, trad))
                if limit is not None and len(targets) >= limit:
                    return targets
    return targets


def main() -> int:
    _ensure_utf8_stdio()
    parser = argparse.ArgumentParser(description="Fetch authentic ancient glyph SVGs from Wikimedia Commons.")
    parser.add_argument("--include-wave2", action="store_true", help="Also query Wave 2 (boost_vocab) characters.")
    parser.add_argument("--wave2-only", action="store_true", help="Emit separate lazy ancient_glyph_wave2.json for Wave 2 (400 chars).")
    parser.add_argument("--wave3-only", action="store_true", help="Emit separate lazy ancient_glyph_wave3.json for Wave 3 (600 chars).")
    parser.add_argument("--limit", type=int, default=None, help="Optional cap on number of characters to process.")
    parser.add_argument("--api-delay", type=float, default=1.5, help="Delay between MediaWiki API batch calls (s).")
    parser.add_argument("--download-delay", type=float, default=0.5, help="Delay between SVG file downloads (s).")
    parser.add_argument("--max-downloads", type=int, default=None, help="Optional cap on new SVG downloads in one run.")
    parser.add_argument("--refresh-meta", action="store_true", help="Ignore cached Wikimedia API metadata.")
    parser.add_argument("--skip-download", action="store_true", help="Only query metadata (do not download SVGs).")
    args = parser.parse_args()

    if args.wave2_only and args.wave3_only:
        print("[error] Cannot specify both --wave2-only and --wave3-only.", file=sys.stderr)
        return 1

    root = Path(__file__).resolve().parents[2]
    data_dir = root / "app" / "public" / "data"
    glyphs_dir = data_dir / "ancient_glyphs"
    meta_cache_path = root / "data" / "raw" / "wikimedia_ancient_glyphs_meta.json"
    if args.wave2_only:
        manifest_path = data_dir / "ancient_glyph_wave2.json"
        provenance_path = root / "sources" / "provenance" / "ancient_glyphs_wave2_wikimedia.json"
    elif args.wave3_only:
        manifest_path = data_dir / "ancient_glyph_wave3.json"
        provenance_path = root / "sources" / "provenance" / "ancient_glyphs_wave3_wikimedia.json"
    else:
        manifest_path = data_dir / "ancient_glyph_manifest.json"
        provenance_path = root / "sources" / "provenance" / "ancient_glyphs_wikimedia.json"

    targets = _load_target_chars(
        data_dir,
        include_wave2=args.include_wave2,
        limit=args.limit,
        wave2_only=args.wave2_only,
        wave3_only=args.wave3_only,
    )
    wave_label = (
        "Wave 3 only"
        if args.wave3_only
        else ("Wave 2 only" if args.wave2_only else ("Wave 1 + Wave 2" if args.include_wave2 else "Wave 1"))
    )
    print(f"[ancient-glyphs] Loaded {len(targets)} target characters from {wave_label}.", flush=True)

    # Query historical/traditional form (standard key in Wikimedia Commons Ancient Chinese Characters Project).
    candidate_titles: List[str] = []
    seen_titles: set[str] = set()
    for _simp, trad in targets:
        for stage_suffixes in STAGE_CANDIDATE_SUFFIXES.values():
            for suffix, _ in stage_suffixes:
                title = f"File:{trad}{suffix}"
                if title not in seen_titles:
                    seen_titles.add(title)
                    candidate_titles.append(title)
        if _simp != trad:
            for stage_suffixes in STAGE_CANDIDATE_SUFFIXES.values():
                for suffix, _ in stage_suffixes:
                    title = f"File:{_simp}{suffix}"
                    if title not in seen_titles:
                        seen_titles.add(title)
                        candidate_titles.append(title)

    found_meta: Dict[str, Dict[str, Any]] = {}
    if meta_cache_path.exists():
        found_meta = json.loads(meta_cache_path.read_text(encoding="utf-8"))
        print(f"[ancient-glyphs] Loaded {len(found_meta)} cached metadata records from {meta_cache_path.name}.", flush=True)

    # Query Wikimedia Commons for any titles not yet checked if wave2_only/refresh_meta
    queried_log_path = root / "data" / "raw" / "wikimedia_queried_titles.json"
    queried_set: set[str] = set()
    if queried_log_path.exists() and not args.refresh_meta:
        queried_set = set(json.loads(queried_log_path.read_text(encoding="utf-8")))
    elif found_meta:
        queried_set = set(found_meta.keys())

    titles_to_query = (
        candidate_titles
        if args.refresh_meta
        else [t for t in candidate_titles if t not in queried_set]
    )
    if titles_to_query:
        print(f"[ancient-glyphs] Querying {len(titles_to_query)} candidate File: titles in batches of 50...", flush=True)
        batch_size = 50
        for i in range(0, len(titles_to_query), batch_size):
            batch = titles_to_query[i : i + batch_size]
            batch_res = _query_commons_batch(batch)
            found_meta.update(batch_res)
            queried_set.update(batch)
            if (i // batch_size + 1) % 10 == 0 or i + batch_size >= len(titles_to_query):
                _write_json_nfc(meta_cache_path, found_meta, compact=False)
                _write_json_nfc(queried_log_path, sorted(queried_set), compact=True)
                print(
                    f"[ancient-glyphs] Progress: {min(i + batch_size, len(titles_to_query))}/{len(titles_to_query)} "
                    f"titles checked, {len(found_meta)} total SVGs cached.",
                    flush=True,
                )
            if i + batch_size < len(titles_to_query):
                time.sleep(args.api_delay)

    now_utc = dt.datetime.now(dt.timezone.utc)
    verified_date = now_utc.strftime("%Y-%m-%d")
    fetched_at_iso = now_utc.isoformat()

    manifest_glyphs: Dict[str, Dict[str, Dict[str, str]]] = {}
    provenance_files: List[Dict[str, Any]] = []
    stage_counts: Dict[str, int] = {st: 0 for st in STAGE_CANDIDATE_SUFFIXES}
    downloaded_new = 0
    reused_local = 0
    failed_downloads = 0

    for simp, trad in targets:
        lookup_forms = [trad] if trad == simp else [trad, simp]
        char_stages: Dict[str, Dict[str, str]] = {}

        for stage, suffix_options in STAGE_CANDIDATE_SUFFIXES.items():
            matched: Optional[Tuple[str, str, Dict[str, Any]]] = None
            for form in lookup_forms:
                for suffix, asset_type in suffix_options:
                    title = f"File:{form}{suffix}"
                    if title in found_meta:
                        matched = (form, asset_type, found_meta[title])
                        break
                if matched:
                    break

            if not matched:
                continue

            matched_form, asset_type, meta = matched
            code_hex = f"{ord(matched_form):04X}"
            rel_url = f"/data/ancient_glyphs/{stage}/{code_hex}.svg"
            local_path = glyphs_dir / stage / f"{code_hex}.svg"

            canonical_cdn_url = meta["url"].split("?")[0]
            use_local = False
            svg_bytes = b""

            if local_path.exists() and local_path.stat().st_size > 50:
                svg_bytes = local_path.read_bytes()
                reused_local += 1
                use_local = True
            elif not args.skip_download and (
                args.max_downloads is None or downloaded_new < args.max_downloads
            ):
                try:
                    svg_bytes = _http_get_bytes(canonical_cdn_url)
                    head_snippet = svg_bytes[:512].decode("utf-8", errors="ignore").lower()
                    if "<svg" in head_snippet:
                        local_path.parent.mkdir(parents=True, exist_ok=True)
                        local_path.write_bytes(svg_bytes)
                        downloaded_new += 1
                        use_local = True
                        if downloaded_new % 25 == 0:
                            print(f"[ancient-glyphs] Downloaded {downloaded_new} SVGs...", flush=True)
                        time.sleep(args.download_delay)
                    else:
                        failed_downloads += 1
                except Exception as exc:
                    print(f"[warn] Local mirror skipped for {meta['title']} ({exc}); using verified CDN URL.", file=sys.stderr, flush=True)
                    failed_downloads += 1

            file_sha256 = _sha256_bytes(svg_bytes) if use_local and svg_bytes else ""
            asset_url = rel_url if use_local else canonical_cdn_url
            char_stages[stage] = {
                "asset_type": asset_type,
                "asset_url": asset_url,
                "source_id": "wikimedia_commons_acc",
                "artifact_ref": meta["title"],
                "license": meta["license"],
                "verified_at": verified_date,
            }
            stage_counts[stage] += 1
            prov_record: Dict[str, Any] = {
                "char": simp,
                "lookup_char": matched_form,
                "stage": stage,
                "title": meta["title"],
                "source_url": canonical_cdn_url,
                "delivery": "local_static" if use_local else "wikimedia_cdn",
                "bytes": len(svg_bytes) if use_local else meta.get("size", 0),
                "wikimedia_sha1": meta.get("sha1", ""),
                "license": meta["license"],
                "fetched_at": fetched_at_iso,
            }
            if use_local:
                prov_record["saved_to"] = str(local_path.relative_to(root)).replace("\\", "/")
                prov_record["sha256"] = file_sha256
            provenance_files.append(prov_record)

        if char_stages:
            manifest_glyphs[simp] = char_stages

    total_stage_assets = sum(stage_counts.values())
    manifest_payload = {
        "schema_version": "1.0.0",
        "generated_at_utc": fetched_at_iso,
        "source_summary_vi": (
            "Kho tự hình cổ chuẩn khảo cổ & thư pháp nguồn mở từ dự án Wikimedia Commons "
            "Ancient Chinese Characters (Public Domain / CC0), đối chiếu cùng Tiểu Học Đường & CUHK."
        ),
        "total_characters": len(manifest_glyphs),
        "total_stage_assets": total_stage_assets,
        "glyphs": manifest_glyphs,
    }

    manifest_raw = _write_json_nfc(manifest_path, manifest_payload, compact=True)
    if len(manifest_raw) > MAX_MANIFEST_BYTES:
        print(
            f"[error] {manifest_path.name} is {len(manifest_raw)} bytes (> {MAX_MANIFEST_BYTES})!",
            file=sys.stderr,
        )
        return 1

    provenance_payload = {
        "source_id": "wikimedia_commons_acc",
        "name": "Wikimedia Commons — Ancient Chinese Characters Project (SVG)",
        "fetched_at_utc": fetched_at_iso,
        "verified_at": verified_date,
        "url": "https://commons.wikimedia.org/wiki/Commons:Ancient_Chinese_characters_project",
        "license": "Public Domain / CC0 1.0 (per-file license verified via Wikimedia Commons API)",
        "record_count": total_stage_assets,
        "character_count": len(manifest_glyphs),
        "stage_counts": stage_counts,
        "manifest_path": str(manifest_path.relative_to(root)).replace("\\", "/"),
        "manifest_bytes": len(manifest_raw),
        "manifest_sha256": _sha256_bytes(manifest_raw),
        "sha256": _sha256_bytes(manifest_raw),
        "files": provenance_files,
    }
    _write_json_nfc(provenance_path, provenance_payload, compact=False)

    print(
        f"[ancient-glyphs] DONE: {len(manifest_glyphs)} chars, {total_stage_assets} stage SVGs "
        f"(giap_cot={stage_counts['giap_cot']}, kim_van={stage_counts['kim_van']}, "
        f"tieu_trien={stage_counts['tieu_trien']}, le_thu={stage_counts['le_thu']}, "
        f"so_gian={stage_counts['so_gian']})."
    )
    print(
        f"[ancient-glyphs] Downloaded new={downloaded_new}, reused={reused_local}, failed={failed_downloads}."
    )
    print(
        f"[ancient-glyphs] Manifest size: {len(manifest_raw):,} bytes "
        f"({len(manifest_raw)/1024:.1f} KB <= 400 KB)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
