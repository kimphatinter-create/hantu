"""Unified CLI for the Vietnamese Chinese-Learning Workspace.

Commands:
  validate-workspace            Verify agents, skills, rules, workflows, schemas, and registry
  validate-samples              Validate gold Hanzi and component sample datasets
  validate-release              Validate Stitch design artifacts, Vercel config, and app/public/data bundle
  export-app-data               Export validated JSON chunks (<= 400 KB) & local Make Me a Hanzi stroke JSONs
  list-sources                  List registered open-data and etymology sources
  parse-ids <ids_string>        Parse a CJKVI-IDS sequence into a Vietnamese layout & tree
  crawl <source_id|all>         Plan (--dry-run) or download raw GitHub open datasets with SHA-256 provenance
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Dict, List

SCRIPT_DIR = Path(__file__).resolve().parent
WORKSPACE_ROOT = SCRIPT_DIR.parent

if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from ids_parser import IDSParseError, parse_ids  # noqa: E402
from workspace_validator import (  # noqa: E402
    MAX_PUBLIC_JSON_BYTES,
    validate_release_artifacts,
    validate_samples,
    validate_workspace,
)

_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]")


def _ensure_utf8_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8")
            except Exception:
                pass


def _load_registry(root: Path) -> Dict[str, Any]:
    reg_path = root / "sources" / "sources_registry.json"
    return json.loads(reg_path.read_text(encoding="utf-8"))


def cmd_validate_workspace(args: argparse.Namespace) -> int:
    root = Path(args.root).resolve()
    report = validate_workspace(root)
    print(f"Workspace validation checked {report.checked_items} items at {root}")
    for warn in report.warnings:
        print(f"  [WARN] {warn}")
    for err in report.errors:
        print(f"  [ERROR] {err}")
    if report.ok:
        print("RESULT: PASS")
        return 0
    print(f"RESULT: FAIL ({len(report.errors)} errors)")
    return 1


def cmd_validate_samples(args: argparse.Namespace) -> int:
    root = Path(args.root).resolve()
    report = validate_samples(root)
    print(f"Sample dataset validation checked {report.checked_items} items.")
    for warn in report.warnings:
        print(f"  [WARN] {warn}")
    for err in report.errors:
        print(f"  [ERROR] {err}")
    if report.ok:
        print("RESULT: PASS")
        return 0
    print(f"RESULT: FAIL ({len(report.errors)} errors)")
    return 1


def cmd_validate_release(args: argparse.Namespace) -> int:
    root = Path(args.root).resolve()
    report = validate_release_artifacts(root)
    print(f"Release & Stitch/Vercel validation checked {report.checked_items} items at {root}")
    for warn in report.warnings:
        print(f"  [WARN] {warn}")
    for err in report.errors:
        print(f"  [ERROR] {err}")
    if report.ok:
        print("RESULT: PASS")
        return 0
    print(f"RESULT: FAIL ({len(report.errors)} errors)")
    return 1


def cmd_export_app_data(args: argparse.Namespace) -> int:
    """Package validated Hanzi/components/sources + local Make Me a Hanzi stroke JSONs into app/public/data/."""
    import unicodedata

    root = Path(args.root).resolve()
    sample_report = validate_samples(root)
    if not sample_report.ok:
        for err in sample_report.errors:
            print(f"  [ERROR] {err}", file=sys.stderr)
        print("Cannot export app data: sample validation failed.", file=sys.stderr)
        return 1

    out_dir = root / "app" / "public" / "data"
    strokes_out = out_dir / "strokes"
    strokes_out.mkdir(parents=True, exist_ok=True)

    curated_dir = root / "data" / "curated" / "characters"
    curated_chunks = sorted(curated_dir.glob("hanzi_chunk_*.json")) if curated_dir.exists() else []
    curated_manifest = curated_dir / "hanzi_manifest.json"

    hanzi_src = root / "data" / "samples" / "gold_hanzi_samples.json"
    comp_src = root / "data" / "samples" / "gold_components_samples.json"
    reg_src = root / "sources" / "sources_registry.json"

    comp_payload = json.loads(comp_src.read_text(encoding="utf-8"))
    reg_payload = json.loads(reg_src.read_text(encoding="utf-8"))

    attribution_payload = {
        "schema_version": reg_payload.get("schema_version", "1.0.0"),
        "description": reg_payload.get("description", ""),
        "sources": [
            {
                "id": s["id"],
                "name": s["name"],
                "category": s["category"],
                "tier": s["tier"],
                "url": s["url"],
                "license": s["license"],
                "requires_cross_verification": bool(s.get("requires_cross_verification")),
                "cross_verify_with": s.get("cross_verify_with", []),
                "coverage": s.get("coverage", ""),
                "pillars": s.get("pillars", []),
                "vietnamese_use_case": s.get("vietnamese_use_case", ""),
            }
            for s in reg_payload.get("sources", [])
        ],
    }

    outputs: List[tuple[Path, Any]] = []
    all_exported_entries: List[Dict[str, Any]] = []
    exported_chunk_names = set()

    if curated_chunks and curated_manifest.exists():
        for chunk_path in curated_chunks:
            payload = json.loads(chunk_path.read_text(encoding="utf-8"))
            all_exported_entries.extend(payload.get("entries", []))
            outputs.append((out_dir / chunk_path.name, payload))
            exported_chunk_names.add(chunk_path.name)
        manifest_payload = json.loads(curated_manifest.read_text(encoding="utf-8"))
        outputs.append((out_dir / "hanzi_manifest.json", manifest_payload))
    else:
        hanzi_payload = json.loads(hanzi_src.read_text(encoding="utf-8"))
        all_exported_entries.extend(hanzi_payload.get("entries", []))
        outputs.append((out_dir / "hanzi_chunk_01.json", hanzi_payload))
        exported_chunk_names.add("hanzi_chunk_01.json")

    outputs.extend([
        (out_dir / "components_core.json", comp_payload),
        (out_dir / "sources_attribution.json", attribution_payload),
    ])

    boost_dir = root / "data" / "curated" / "boost"
    boost_stroke_chars: List[str] = []
    if boost_dir.exists():
        for boost_file in sorted(boost_dir.glob("*.json")):
            b_payload = json.loads(boost_file.read_text(encoding="utf-8"))
            outputs.append((out_dir / boost_file.name, b_payload))
            if boost_file.name.startswith("boost_vocab_chunk_"):
                for b_entry in b_payload.get("entries", []):
                    ch_val = b_entry.get("char")
                    if isinstance(ch_val, str) and len(ch_val) == 1:
                        boost_stroke_chars.append(ch_val)
            elif boost_file.name == "sentence_builder.json":
                for formula in b_payload.get("formulas", []):
                    for slot in formula.get("slots", []):
                        for opt in slot.get("options", []):
                            for ch_val in opt.get("zh", ""):
                                if "\u4e00" <= ch_val <= "\u9fff":
                                    boost_stroke_chars.append(ch_val)
                for drill in b_payload.get("scramble_drills", []):
                    for ch_val in drill.get("target_zh", ""):
                        if "\u4e00" <= ch_val <= "\u9fff":
                            boost_stroke_chars.append(ch_val)
                for sc in b_payload.get("scenarios", []):
                    for ph in sc.get("phrases", []):
                        for ch_val in ph.get("zh", ""):
                            if "\u4e00" <= ch_val <= "\u9fff":
                                boost_stroke_chars.append(ch_val)

    for dest, payload in outputs:
        serialized = unicodedata.normalize("NFC", json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
        raw_bytes = serialized.encode("utf-8")
        if len(raw_bytes) > MAX_PUBLIC_JSON_BYTES:
            print(f"[ERROR] Output {dest} exceeds 400 KB ({len(raw_bytes)} bytes).", file=sys.stderr)
            return 1
        dest.write_bytes(raw_bytes)
        print(f"[EXPORT] {dest.relative_to(root)} ({len(raw_bytes)} bytes)")

    for existing_chunk in out_dir.glob("hanzi_chunk_*.json"):
        if existing_chunk.name not in exported_chunk_names:
            existing_chunk.unlink()
            print(f"[CLEAN] Removed stale hanzi chunk: {existing_chunk.relative_to(root)}")

    stroke_pkg_dir = root / "app" / "node_modules" / "hanzi-writer-data"
    exported_stroke_files = set()
    stroke_chars_to_export: List[str] = []
    seen_stroke_chars = set()
    for entry in all_exported_entries:
        for key in ("char", "traditional"):
            ch_val = entry.get(key)
            if isinstance(ch_val, str) and len(ch_val) == 1 and ch_val not in seen_stroke_chars:
                if key == "char" or (stroke_pkg_dir / f"{ch_val}.json").exists():
                    seen_stroke_chars.add(ch_val)
                    stroke_chars_to_export.append(ch_val)

    for ch_val in boost_stroke_chars:
        if ch_val not in seen_stroke_chars and (stroke_pkg_dir / f"{ch_val}.json").exists():
            seen_stroke_chars.add(ch_val)
            stroke_chars_to_export.append(ch_val)

    for ch in stroke_chars_to_export:
        src_stroke = stroke_pkg_dir / f"{ch}.json"
        if not src_stroke.exists():
            print(f"[ERROR] Missing stroke JSON in hanzi-writer-data for '{ch}': {src_stroke}", file=sys.stderr)
            return 1
        stroke_text = unicodedata.normalize("NFC", src_stroke.read_text(encoding="utf-8"))
        stroke_bytes = stroke_text.encode("utf-8")
        if len(stroke_bytes) > MAX_PUBLIC_JSON_BYTES:
            print(f"[ERROR] Stroke JSON for '{ch}' exceeds 400 KB.", file=sys.stderr)
            return 1
        dest_stroke = strokes_out / f"{ch}.json"
        dest_stroke.write_bytes(stroke_bytes)
        exported_stroke_files.add(dest_stroke.name)
        print(f"[EXPORT] {dest_stroke.relative_to(root)} ({len(stroke_bytes)} bytes)")

    for existing_stroke in strokes_out.glob("*.json"):
        if existing_stroke.name not in exported_stroke_files:
            existing_stroke.unlink()
            print(f"[CLEAN] Removed stale stroke JSON: {existing_stroke.relative_to(root)}")

    print("RESULT: PASS")
    return 0


def cmd_list_sources(args: argparse.Namespace) -> int:
    root = Path(args.root).resolve()
    registry = _load_registry(root)
    sources: List[Dict[str, Any]] = registry["sources"]

    if args.category:
        sources = [s for s in sources if s.get("category") == args.category]
    if args.tier:
        sources = [s for s in sources if s.get("tier") == args.tier]

    if args.json:
        print(json.dumps(sources, ensure_ascii=False, indent=2))
        return 0

    print(f"Registered sources ({len(sources)}):")
    for src in sources:
        xverify = " [CROSS-VERIFY REQUIRED]" if src.get("requires_cross_verification") else ""
        print(
            f"  - {src['id']:<24} | {src['category']:<18} | {src['tier']:<28} | "
            f"rate>={src['rate_limit_s']}s{xverify}"
        )
        print(f"    URL: {src['url']}")
    return 0


def cmd_parse_ids(args: argparse.Namespace) -> int:
    try:
        node = parse_ids(args.ids_string)
    except IDSParseError as exc:
        print(f"IDS PARSE ERROR: {exc}", file=sys.stderr)
        return 2

    payload = {
        "input": args.ids_string,
        "layout_vi": node.layout_vi,
        "leaf_components": node.leaf_components(),
        "tree": node.to_dict(),
    }
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


def _safe_filename_from_url(url: str, fallback: str) -> str:
    parsed = urllib.parse.urlparse(url)
    candidate = Path(urllib.parse.unquote(parsed.path)).name
    if not candidate or candidate in {".", ".."}:
        return fallback
    sanitized = _SAFE_FILENAME_RE.sub("_", candidate).strip(".")
    return sanitized or fallback


def _estimate_record_count(data: bytes, filename: str) -> int | None:
    suffix = Path(filename).suffix.lower()
    if suffix == ".zip":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                return len(zf.namelist())
        except zipfile.BadZipFile:
            return None
    if suffix == ".json":
        try:
            parsed = json.loads(data.decode("utf-8"))
            if isinstance(parsed, list):
                return len(parsed)
            if isinstance(parsed, dict):
                return len(parsed)
        except Exception:
            return None
    if suffix in {".txt", ".tsv", ".csv", ".jsonl", ".ndjson"}:
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            return None
        return sum(1 for line in text.splitlines() if line.strip() and not line.lstrip().startswith("#"))
    return None


def _download_file(url: str, dest: Path, user_agent: str, timeout_s: int) -> Dict[str, Any]:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError(f"Unsupported or invalid URL scheme (only http/https allowed): {url!r}")

    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": user_agent})
    if parsed.hostname in {"127.0.0.1", "localhost", "::1"}:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(req, timeout=timeout_s) as resp:
            data = resp.read()
    else:
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            data = resp.read()

    tmp_path = dest.with_name(f".{dest.name}.tmp")
    try:
        tmp_path.write_bytes(data)
        os.replace(tmp_path, dest)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise

    digest = hashlib.sha256(data).hexdigest()
    record_count = _estimate_record_count(data, dest.name)
    return {
        "url": url,
        "saved_to": str(dest),
        "bytes": len(data),
        "sha256": digest,
        "record_count": record_count,
    }


def cmd_crawl(args: argparse.Namespace) -> int:
    root = Path(args.root).resolve()
    registry = _load_registry(root)
    defaults = registry.get("polite_defaults", {})
    user_agent = defaults.get("user_agent", "HanziVNResearchBot/1.0")
    timeout_s = int(defaults.get("timeout_s", 20))

    sources: List[Dict[str, Any]] = registry["sources"]
    if args.category:
        sources = [s for s in sources if s.get("category") == args.category]
    if args.target != "all":
        sources = [s for s in sources if s.get("id") == args.target]
        if not sources:
            print(f"ERROR: Unknown source id '{args.target}'.", file=sys.stderr)
            return 2

    plan = []
    for src in sources:
        method = src.get("crawl_method")
        endpoints = src.get("raw_endpoints") or []
        action = "download_raw" if method == "github_raw" else "manual_or_targeted_script"
        plan.append(
            {
                "id": src["id"],
                "crawl_method": method,
                "action": action,
                "rate_limit_s": src["rate_limit_s"],
                "requires_cross_verification": bool(src.get("requires_cross_verification")),
                "endpoints": endpoints,
            }
        )

    if args.dry_run:
        print(json.dumps({"dry_run": True, "count": len(plan), "plan": plan}, ensure_ascii=False, indent=2))
        return 0

    out_root = Path(args.out_dir).resolve() if args.out_dir else (root / "data" / "raw")
    prov_root = (
        Path(args.provenance_dir).resolve()
        if args.provenance_dir
        else (root / "sources" / "provenance")
    )
    prov_root.mkdir(parents=True, exist_ok=True)

    for src in sources:
        sid = src["id"]
        method = src.get("crawl_method")
        if method != "github_raw":
            print(
                f"[SKIP-SAFE] '{sid}' uses method '{method}'. "
                "Per Rule 04, do not bulk-scrape full web sites; use targeted character lookup or git clone/npm."
            )
            continue

        downloaded = []
        for idx, url in enumerate(src.get("raw_endpoints") or []):
            if idx > 0:
                time.sleep(float(src.get("rate_limit_s", 0.5)))
            filename = _safe_filename_from_url(url, fallback=f"{sid}_{idx}.dat")
            dest = out_root / sid / filename
            print(f"[FETCH] {sid} <- {url}")
            try:
                info = _download_file(url, dest, user_agent=user_agent, timeout_s=timeout_s)
            except (urllib.error.URLError, OSError, ValueError) as exc:
                print(f"[ERROR] Failed to fetch {url}: {exc}", file=sys.stderr)
                return 1
            downloaded.append(info)

        counts = [item["record_count"] for item in downloaded if isinstance(item.get("record_count"), int)]
        total_records = sum(counts) if counts else None
        provenance = {
            "source_id": sid,
            "fetched_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
            "url": src.get("url"),
            "license": src.get("license"),
            "record_count": total_records,
            "files": downloaded,
        }
        prov_file = prov_root / f"{sid}.json"
        prov_file.write_text(json.dumps(provenance, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"[PROVENANCE] Saved {prov_file}")

    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="hanzi_cli",
        description="CLI quan tri workspace & pipeline hoc tieng Trung cho nguoi Viet.",
    )
    parser.add_argument(
        "--root",
        default=str(WORKSPACE_ROOT),
        help="Workspace root directory (default: detected automatically).",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_ws = sub.add_parser("validate-workspace", help="Validate agents, skills, rules, workflows, registry.")
    p_ws.set_defaults(func=cmd_validate_workspace)

    p_samples = sub.add_parser("validate-samples", help="Validate gold Hanzi & component sample datasets.")
    p_samples.set_defaults(func=cmd_validate_samples)

    p_release = sub.add_parser(
        "validate-release",
        help="Validate Stitch design artifacts, Vercel config, and app/public/data bundle.",
    )
    p_release.set_defaults(func=cmd_validate_release)

    p_export = sub.add_parser(
        "export-app-data",
        help="Export validated Hanzi, components, attributions, and local stroke JSONs to app/public/data/.",
    )
    p_export.set_defaults(func=cmd_export_app_data)

    p_list = sub.add_parser("list-sources", help="List open data & etymology sources.")
    p_list.add_argument("--category", choices=["github_dataset", "etymology_web", "component_pedagogy"])
    p_list.add_argument("--tier")
    p_list.add_argument("--json", action="store_true")
    p_list.set_defaults(func=cmd_list_sources)

    p_ids = sub.add_parser("parse-ids", help="Parse a CJKVI-IDS sequence.")
    p_ids.add_argument("ids_string", help="IDS expression (e.g. '⿰氵青').")
    p_ids.set_defaults(func=cmd_parse_ids)

    p_crawl = sub.add_parser("crawl", help="Dry-run or download open raw datasets with provenance.")
    p_crawl.add_argument("target", help="Source id (e.g. makemeahanzi) or 'all'.")
    p_crawl.add_argument("--category", choices=["github_dataset", "etymology_web", "component_pedagogy"])
    p_crawl.add_argument("--dry-run", action="store_true")
    p_crawl.add_argument("--out-dir")
    p_crawl.add_argument("--provenance-dir", help="Override directory for SHA-256 provenance JSON outputs.")
    p_crawl.set_defaults(func=cmd_crawl)

    return parser


def main(argv: List[str] | None = None) -> int:
    _ensure_utf8_stdio()
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())
