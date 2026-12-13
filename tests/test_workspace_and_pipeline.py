"""Comprehensive test suite for workspace governance, IDS parser, academic rules, and CLI."""

from __future__ import annotations

import copy
import hashlib
import http.server
import json
import shutil
import subprocess
import sys
import tempfile
import threading
import unicodedata
import unittest
from pathlib import Path

WORKSPACE_ROOT = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = WORKSPACE_ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from hanzi_cli import _download_file, _safe_filename_from_url  # noqa: E402
from ids_parser import IDSParseError, describe_ids_layout_vi, extract_components, parse_ids  # noqa: E402
from workspace_validator import (  # noqa: E402
    EXPECTED_SOURCE_IDS,
    MAX_PUBLIC_JSON_BYTES,
    _globs_overlap,
    validate_component_entry,
    validate_hanzi_entry,
    validate_release_artifacts,
    validate_samples,
    validate_sources_registry,
    validate_workspace,
)


class TestIDSParser(unittest.TestCase):
    def test_single_character(self) -> None:
        node = parse_ids("日")
        self.assertFalse(node.is_operator)
        self.assertEqual(node.leaf_components(), ["日"])
        self.assertIn("Chữ đơn", node.layout_vi)

    def test_binary_and_nested_ids(self) -> None:
        node = parse_ids("⿰氵⿱龶月")
        self.assertTrue(node.is_operator)
        self.assertEqual(node.symbol, "⿰")
        self.assertEqual(node.leaf_components(), ["氵", "龶", "月"])
        self.assertEqual(describe_ids_layout_vi("⿰氵青"), "Trái – Phải (⿰)")

    def test_ternary_operator(self) -> None:
        node = parse_ids("⿲亻言亻")
        self.assertEqual(len(node.children), 3)
        self.assertEqual(node.leaf_components(), ["亻", "言", "亻"])
        self.assertIn("Trái – Giữa – Phải", node.layout_vi)

    def test_region_tag_and_entity_and_ext_b_char(self) -> None:
        # CJK Extension B character (U+201A2 𠆢) + region tag [G] + entity token
        leaves = extract_components("⿱𠆢&CDP-8BB0;[GT]")
        self.assertEqual(leaves, ["𠆢", "&CDP-8BB0;"])

    def test_unicode_15_1_unary_and_right_surround_operators(self) -> None:
        node = parse_ids("⿾人")
        self.assertEqual(node.leaf_components(), ["人"])
        self.assertIn("Lật gương", node.layout_vi)

        node2 = parse_ids("⿼口日")
        self.assertEqual(node2.leaf_components(), ["口", "日"])

    def test_malformed_ids_rejected(self) -> None:
        bad_inputs = [
            "",
            "   ",
            "⿰日",           # missing 2nd operand
            "⿲日月",         # ternary missing 3rd operand
            "⿰日月火",       # trailing garbage operand
            "⿰ 日 月",       # unexpected whitespace
            "⿰&日",          # unclosed entity marker
            "⿰[日",          # unclosed region bracket
            "⿰{日",          # unclosed numeric placeholder
            "&",              # standalone reserved syntax char
        ]
        for bad in bad_inputs:
            with self.subTest(bad=bad):
                with self.assertRaises(IDSParseError):
                    parse_ids(bad)


class TestWorkspaceGovernance(unittest.TestCase):
    def test_real_workspace_passes(self) -> None:
        report = validate_workspace(WORKSPACE_ROOT)
        self.assertTrue(report.ok, f"Workspace validation failed: {report.errors}")
        self.assertGreaterEqual(report.checked_items, 30)

    def test_real_samples_pass(self) -> None:
        report = validate_samples(WORKSPACE_ROOT)
        self.assertTrue(report.ok, f"Sample validation failed: {report.errors}")
        self.assertGreaterEqual(report.checked_items, 13)

    def test_gold_samples_conform_to_json_schema_draft_2020_12(self) -> None:
        try:
            from jsonschema import Draft202012Validator
        except ImportError:
            self.skipTest("jsonschema not installed")

        hanzi_schema = json.loads((WORKSPACE_ROOT / "schemas/hanzi_entry.schema.json").read_text(encoding="utf-8"))
        comp_schema = json.loads((WORKSPACE_ROOT / "schemas/component_entry.schema.json").read_text(encoding="utf-8"))
        Draft202012Validator.check_schema(hanzi_schema)
        Draft202012Validator.check_schema(comp_schema)

        hv = Draft202012Validator(hanzi_schema)
        cv = Draft202012Validator(comp_schema)

        hanzi_entries = json.loads(
            (WORKSPACE_ROOT / "data/samples/gold_hanzi_samples.json").read_text(encoding="utf-8")
        )["entries"]
        for entry in hanzi_entries:
            errors = [e.message for e in hv.iter_errors(entry)]
            self.assertEqual(errors, [], f"Schema errors for {entry.get('char')}: {errors}")

        comp_entries = json.loads(
            (WORKSPACE_ROOT / "data/samples/gold_components_samples.json").read_text(encoding="utf-8")
        )["components"]
        for comp in comp_entries:
            errors = [e.message for e in cv.iter_errors(comp)]
            self.assertEqual(errors, [], f"Schema errors for {comp.get('symbol')}: {errors}")

    def test_registry_enforces_hanziyuan_cross_verify(self) -> None:
        reg_path = WORKSPACE_ROOT / "sources" / "sources_registry.json"
        data = json.loads(reg_path.read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as tmp:
            bad_reg = copy.deepcopy(data)
            for src in bad_reg["sources"]:
                if src["id"] == "hanziyuan":
                    src["requires_cross_verification"] = False
            bad_path = Path(tmp) / "sources_registry.json"
            bad_path.write_text(json.dumps(bad_reg, ensure_ascii=False), encoding="utf-8")
            report = validate_sources_registry(bad_path)
            self.assertFalse(report.ok)
            self.assertTrue(any("hanziyuan" in err for err in report.errors))

    def test_registry_rejects_bool_rate_limit(self) -> None:
        reg_path = WORKSPACE_ROOT / "sources" / "sources_registry.json"
        data = json.loads(reg_path.read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as tmp:
            bad_reg = copy.deepcopy(data)
            bad_reg["sources"][0]["rate_limit_s"] = True
            bad_path = Path(tmp) / "sources_registry.json"
            bad_path.write_text(json.dumps(bad_reg, ensure_ascii=False), encoding="utf-8")
            report = validate_sources_registry(bad_path)
            self.assertFalse(report.ok)
            self.assertTrue(any("rate_limit_s" in err for err in report.errors))

    def test_glob_overlap_detection(self) -> None:
        self.assertTrue(_globs_overlap("scripts/**", "scripts/hanzi_cli.py"))
        self.assertTrue(_globs_overlap("data/curated/**", "data/curated/etymology/**"))
        self.assertTrue(_globs_overlap("scripts/foo.py", "scripts/*.py"))
        self.assertFalse(_globs_overlap("scripts/crawl/**", "scripts/etl/**"))
        self.assertFalse(_globs_overlap("data/curated/etymology/**", "data/curated/components/**"))

    def test_workspace_rejects_glob_containment_overlap_and_nfd_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            for rel in ("AGENTS.md", ".agents", "docs", "schemas", "sources"):
                src = WORKSPACE_ROOT / rel
                dst = ws / rel
                if src.is_dir():
                    shutil.copytree(src, dst)
                else:
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dst)

            # Inject glob-containment overlap: hanzi-lead claims scripts/** while others own scripts/*.py
            lead_path = ws / ".agents/agents/hanzi-lead.md"
            lead_text = lead_path.read_text(encoding="utf-8")
            lead_path.write_text(
                lead_text.replace("`docs/DATA_PIPELINE_AND_PEDAGOGY.md`", "`docs/DATA_PIPELINE_AND_PEDAGOGY.md`, `scripts/**`"),
                encoding="utf-8",
            )
            # Also inject NFD-decomposed Vietnamese text into a rule file
            rule_path = ws / ".agents/rules/01-simplicity-vietnamese-ux.md"
            rule_path.write_text(unicodedata.normalize("NFD", rule_path.read_text(encoding="utf-8")), encoding="utf-8")

            report = validate_workspace(ws)
            self.assertFalse(report.ok)
            self.assertTrue(any("overlap" in e for e in report.errors), report.errors)
            self.assertTrue(any("NFC" in e for e in report.errors), report.errors)


class TestAcademicAndPedagogyRules(unittest.TestCase):
    def setUp(self) -> None:
        samples_path = WORKSPACE_ROOT / "data" / "samples" / "gold_hanzi_samples.json"
        self.samples = json.loads(samples_path.read_text(encoding="utf-8"))["entries"]
        self.qing_entry = next(e for e in self.samples if e["char"] == "清")
        comp_path = WORKSPACE_ROOT / "data" / "samples" / "gold_components_samples.json"
        self.components = json.loads(comp_path.read_text(encoding="utf-8"))["components"]

    def test_reject_unverified_hanziyuan_only_claim(self) -> None:
        for status in ("verified", "cross_checked"):
            with self.subTest(status=status):
                bad = copy.deepcopy(self.qing_entry)
                bad["etymology"]["sources"] = ["hanziyuan"]
                bad["etymology"]["verification_status"] = status
                report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
                self.assertFalse(report.ok)
                self.assertTrue(any("Rule 02" in err for err in report.errors))

    def test_reject_empty_pinyin_even_with_neutral_tone_5(self) -> None:
        bad = copy.deepcopy(self.qing_entry)
        bad["pronunciation"]["pinyin"] = ""
        bad["pronunciation"]["pinyin_numbered"] = "qing5"
        bad["pronunciation"]["tone"] = 5
        report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        self.assertTrue(any("pronunciation.pinyin" in err for err in report.errors))

    def test_reject_non_pinyin_chars_and_syllable_mismatch(self) -> None:
        bad_char = copy.deepcopy(self.qing_entry)
        bad_char["pronunciation"]["pinyin"] = "清"
        bad_char["pronunciation"]["pinyin_numbered"] = "qing5"
        bad_char["pronunciation"]["tone"] = 5
        rep1 = validate_hanzi_entry(bad_char, EXPECTED_SOURCE_IDS)
        self.assertFalse(rep1.ok)
        self.assertTrue(any("non-Pinyin" in e for e in rep1.errors), rep1.errors)

        bad_syllable = copy.deepcopy(self.qing_entry)
        bad_syllable["pronunciation"]["pinyin"] = "bā"
        bad_syllable["pronunciation"]["pinyin_numbered"] = "qing1"
        bad_syllable["pronunciation"]["tone"] = 1
        rep2 = validate_hanzi_entry(bad_syllable, EXPECTED_SOURCE_IDS)
        self.assertFalse(rep2.ok)
        self.assertTrue(any("syllable disagrees" in e for e in rep2.errors), rep2.errors)

    def test_support_rare_valid_pinyin_nasals_and_umlaut_and_ecirc(self) -> None:
        cases = [
            ("ńg", "ng2", 2),
            ("ḿ", "m2", 2),
            ("ế", "ê2", 2),
            ("lǜ", "lv4", 4),
            ("lǜ", "lü4", 4),
        ]
        for py, py_num, tone in cases:
            with self.subTest(py=py, py_num=py_num):
                good = copy.deepcopy(self.qing_entry)
                good["pronunciation"]["pinyin"] = py
                good["pronunciation"]["pinyin_numbered"] = py_num
                good["pronunciation"]["tone"] = tone
                report = validate_hanzi_entry(good, EXPECTED_SOURCE_IDS)
                self.assertTrue(report.ok, f"Expected {py}/{py_num} to pass, got: {report.errors}")

    def test_reject_bool_passed_as_integer_fields(self) -> None:
        bad = copy.deepcopy(self.qing_entry)
        bad["hsk_level"] = True
        bad["pronunciation"]["tone"] = True
        bad["structure"]["radical_kangxi"]["index"] = True
        bad["writing"]["stroke_count"] = True
        report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        self.assertGreaterEqual(len(report.errors), 4, report.errors)

    def test_reject_missing_schema_required_fields_and_layout_mismatch(self) -> None:
        bad = copy.deepcopy(self.qing_entry)
        del bad["meaning_vi_short"]
        del bad["pronunciation"]["initial"]
        del bad["pronunciation"]["final"]
        bad["structure"]["layout_vi"] = "Trên – Dưới (⿱)"  # disagrees with ⿰氵青
        del bad["structure"]["radical_kangxi"]["symbol"]
        del bad["structure"]["components"][0]["symbol"]
        del bad["writing"]["hanzi_writer_compatible"]
        bad["etymology"]["evolution_stages"][0]["glyph_ref"] = "should_be_null_when_unavailable"

        report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        joined = "\n".join(report.errors)
        for needle in (
            "meaning_vi_short",
            "pronunciation.initial",
            "pronunciation.final",
            "disagrees with IDS layout",
            "radical_kangxi.symbol",
            "components[0] missing symbol",
            "hanzi_writer_compatible",
            "glyph_ref must be null",
        ):
            self.assertIn(needle, joined)

    def test_malformed_types_report_errors_without_crashing(self) -> None:
        self.assertFalse(validate_hanzi_entry("not_a_dict", EXPECTED_SOURCE_IDS).ok)  # type: ignore[arg-type]

        bad = copy.deepcopy(self.qing_entry)
        bad["pronunciation"] = ["bad"]
        bad["etymology"]["sources"] = [{"unhashable": 1}]
        bad["structure"]["components"] = ["not_a_dict"]
        bad["writing"] = "bad"
        report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        self.assertGreaterEqual(len(report.errors), 4)

    def test_reject_incomplete_compound_word(self) -> None:
        bad = copy.deepcopy(self.qing_entry)
        bad["structure"]["compound_words"] = [
            {
                "word": "清",  # too short (< 2 chars)
                "pinyin": "qīng",
                "han_viet": "",
                "meaning_vi": "trong",
                "breakdown_vi": "清",
            }
        ]
        report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        self.assertTrue(any("compound_words[0]" in err for err in report.errors))

    def test_allow_hanziyuan_when_cross_verified_with_sinica_or_cuhk(self) -> None:
        good = copy.deepcopy(self.qing_entry)
        good["etymology"]["sources"] = ["hanziyuan", "xiaoxue_sinica"]
        good["etymology"]["verification_status"] = "verified"
        report = validate_hanzi_entry(good, EXPECTED_SOURCE_IDS)
        self.assertTrue(report.ok, f"Unexpected errors: {report.errors}")

    def test_reject_hinh_thanh_missing_phonetic_component(self) -> None:
        bad = copy.deepcopy(self.qing_entry)
        bad["structure"]["components"] = [
            {
                "symbol": "氵",
                "role": "semantic",
                "role_label_vi": "Mảnh gợi nghĩa",
                "meaning_or_sound_vi": "Nước",
            }
        ]
        report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        self.assertTrue(any("Rule 03" in err for err in report.errors))

    def test_reject_mismatched_pinyin_tone_and_number(self) -> None:
        bad = copy.deepcopy(self.qing_entry)
        bad["pronunciation"]["pinyin"] = "qíng"  # tone 2 mark
        bad["pronunciation"]["pinyin_numbered"] = "qing1"
        bad["pronunciation"]["tone"] = 1
        report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        self.assertTrue(any("diacritic" in err for err in report.errors))

    def test_neutral_tone_5_supported(self) -> None:
        neutral = copy.deepcopy(self.qing_entry)
        neutral["pronunciation"]["pinyin"] = "qing"
        neutral["pronunciation"]["pinyin_numbered"] = "qing5"
        neutral["pronunciation"]["tone"] = 5
        report = validate_hanzi_entry(neutral, EXPECTED_SOURCE_IDS)
        self.assertTrue(report.ok, f"Unexpected errors for neutral tone: {report.errors}")

    def test_reject_missing_evolution_stage(self) -> None:
        bad = copy.deepcopy(self.qing_entry)
        bad["etymology"]["evolution_stages"].pop()
        report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        self.assertTrue(any("5 stages" in err for err in report.errors))

    def test_reject_unknown_component_source(self) -> None:
        comp = copy.deepcopy(self.components[0])
        comp["sources"] = ["totally_fake_source"]
        report = validate_component_entry(comp, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)

    def test_component_validation_enforces_radical_index_and_required_lists(self) -> None:
        bad = copy.deepcopy(self.components[0])
        del bad["variants"]
        del bad["example_chars"]
        bad["is_kangxi_radical"] = True
        bad["kangxi_radical_index"] = None
        report = validate_component_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        self.assertGreaterEqual(len(report.errors), 3, report.errors)

        bad_non_rad = copy.deepcopy(self.components[-1])
        bad_non_rad["is_kangxi_radical"] = False
        bad_non_rad["kangxi_radical_index"] = 20
        report2 = validate_component_entry(bad_non_rad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report2.ok)
        self.assertTrue(any("kangxi_radical_index=null" in e for e in report2.errors), report2.errors)

        bad_cat = copy.deepcopy(self.components[0])
        bad_cat["category"] = "invalid_group"
        report3 = validate_component_entry(bad_cat, EXPECTED_SOURCE_IDS)
        self.assertFalse(report3.ok)
        self.assertTrue(any("Invalid category" in e for e in report3.errors), report3.errors)

        bad_self_and_dup = copy.deepcopy(self.components[0])
        bad_self_and_dup["variants"] = [bad_self_and_dup["symbol"], "x", "x"]
        bad_self_and_dup["example_chars"] = ["日", "日"]
        report4 = validate_component_entry(bad_self_and_dup, EXPECTED_SOURCE_IDS)
        self.assertFalse(report4.ok)
        joined4 = "\n".join(report4.errors)
        self.assertIn("must not contain its own symbol", joined4)
        self.assertIn("variants' contains duplicate", joined4)
        self.assertIn("example_chars' contains duplicate", joined4)

    def test_enriched_core_components_library_integrity(self) -> None:
        self.assertGreaterEqual(len(self.components), 100)
        kangxi_rads = {i + 1: unicodedata.normalize("NFKC", chr(0x2F00 + i)) for i in range(214)}
        rad_to_idx = {v: k for k, v in kangxi_rads.items()}
        special_kangxi = {"青": 174, "西": 146, "采": 165}  # Kangxi #174 靑, #146 襾/西, #165 釆/采

        symbols = [c["symbol"] for c in self.components]
        self.assertEqual(len(symbols), len(set(symbols)), "Duplicate component symbols found")
        sym_set = set(symbols)

        seen_variants: set[str] = set()
        non_kangxi_count = 0
        phonetic_count = 0
        categories: set[str] = set()

        for comp in self.components:
            sym = comp["symbol"]
            for var in comp["variants"]:
                self.assertNotIn(var, sym_set, f"Variant {var!r} of {sym!r} collides with symbol")
                self.assertNotIn(var, seen_variants, f"Duplicate variant {var!r}")
                seen_variants.add(var)

            if comp.get("category"):
                categories.add(comp["category"])
            if "phonetic" in comp["primary_roles"]:
                phonetic_count += 1

            candidates = [sym, *comp["variants"]]
            matched_idx = None
            for cand in candidates:
                if cand in rad_to_idx:
                    matched_idx = rad_to_idx[cand]
                    break
                if cand in special_kangxi:
                    matched_idx = special_kangxi[cand]
                    break

            if comp["is_kangxi_radical"]:
                self.assertEqual(
                    comp["kangxi_radical_index"],
                    matched_idx,
                    f"Kangxi index mismatch for {sym!r}",
                )
            else:
                non_kangxi_count += 1
                self.assertIsNone(comp["kangxi_radical_index"])
                self.assertIsNone(matched_idx, f"{sym!r} marked non-Kangxi but matches #{matched_idx}")

        self.assertGreaterEqual(non_kangxi_count, 30)
        self.assertGreaterEqual(phonetic_count, 40)
        self.assertEqual(
            categories,
            {"nature", "human_body", "life_tools", "animals", "structure", "phonetic_series"},
        )

        exported_path = WORKSPACE_ROOT / "app" / "public" / "data" / "components_core.json"
        self.assertTrue(exported_path.exists())
        self.assertLessEqual(exported_path.stat().st_size, MAX_PUBLIC_JSON_BYTES)
        exported_comps = json.loads(exported_path.read_text(encoding="utf-8"))["components"]
        self.assertEqual(len(exported_comps), len(self.components))

        # Regression guard: ensure structurally mismatched / simplified-dropped examples stay fixed
        by_sym = {c["symbol"]: set(c["example_chars"]) for c in self.components}
        forbidden_examples = {
            "雨": {"云"},
            "风": {"刮", "凤"},
            "身": {"矮"},
            "门": {"关"},
            "贝": {"买", "卖"},
            "隹": {"进"},
            "卩": {"卫"},
            "音": {"响"},
            "同": {"痛"},
            "寺": {"时"},
            "肖": {"笑"},
            "及": {"急"},
            "生": {"产"},
            "主": {"往"},
            "巴": {"肥"},
        }
        for sym, bad_chars in forbidden_examples.items():
            overlap = by_sym.get(sym, set()) & bad_chars
            self.assertEqual(overlap, set(), f"Component {sym!r} contains bogus examples: {overlap}")

    def test_all_gold_entries_have_complete_dag_prerequisites_usage_and_composition_method(self) -> None:
        char_set = {e["char"] for e in self.samples}
        # All 8 Stage 1 root characters required by Stage 2 (明, 林, 休, 好, 青) must exist
        for root_ch in ("日", "月", "木", "水", "人", "女", "子", "生"):
            self.assertIn(root_ch, char_set)

        for entry in self.samples:
            ch = entry["char"]
            self.assertIn("usage", entry, f"{ch} missing usage guide")
            self.assertTrue(entry["usage"]["example_sentences"], f"{ch} missing example_sentences")
            self.assertTrue(entry["structure"].get("formula_short_vi"), f"{ch} missing formula_short_vi")
            self.assertTrue(entry["structure"].get("composition_method_vi"), f"{ch} missing composition_method_vi")
            prereqs = entry.get("learning_stage", {}).get("prerequisites", [])
            for p in prereqs:
                self.assertIn(p, char_set, f"{ch} prerequisite {p!r} missing from gold_hanzi_samples")
                self.assertNotEqual(p, ch, f"{ch} self-referencing prerequisite")

    def test_reject_invalid_usage_and_orphan_prerequisite(self) -> None:
        bad = copy.deepcopy(self.qing_entry)
        bad["usage"] = {
            "part_of_speech_vi": "",
            "usage_notes_vi": "ok",
            "example_sentences": [{"zh": "x", "pinyin": "", "meaning_vi": "a", "grammar_note_vi": "b"}],
        }
        report = validate_hanzi_entry(bad, EXPECTED_SOURCE_IDS)
        self.assertFalse(report.ok)
        joined = "\n".join(report.errors)
        self.assertIn("usage.part_of_speech_vi", joined)
        self.assertIn("example_sentences[0].zh", joined)
        self.assertIn("missing pinyin", joined)

        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            shutil.copytree(WORKSPACE_ROOT / "sources", ws / "sources")
            shutil.copytree(WORKSPACE_ROOT / "data/samples", ws / "data/samples")
            hp = ws / "data/samples/gold_hanzi_samples.json"
            payload = json.loads(hp.read_text(encoding="utf-8"))
            payload["entries"][0]["learning_stage"]["prerequisites"] = ["龍"]
            hp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            rep = validate_samples(ws)
            self.assertFalse(rep.ok)
            self.assertTrue(any("missing character: '龍'" in e for e in rep.errors), rep.errors)

    def test_reject_cyclic_and_backward_dag_and_bad_stroke_indices(self) -> None:
        # 1. Invalid stroke_indices (out-of-range + missing coverage)
        bad_strokes = copy.deepcopy(self.qing_entry)
        bad_strokes["structure"]["components"][0]["stroke_indices"] = [0, 1, 99]
        rep_strokes = validate_hanzi_entry(bad_strokes, EXPECTED_SOURCE_IDS)
        self.assertFalse(rep_strokes.ok)
        self.assertTrue(any("out-of-range index 99" in e for e in rep_strokes.errors), rep_strokes.errors)

        # 2. Cyclic DAG & backward stage reference (stage_1 depending on stage_2)
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            shutil.copytree(WORKSPACE_ROOT / "sources", ws / "sources")
            shutil.copytree(WORKSPACE_ROOT / "data/samples", ws / "data/samples")
            hp = ws / "data/samples/gold_hanzi_samples.json"
            payload = json.loads(hp.read_text(encoding="utf-8"))
            by_char = {e["char"]: e for e in payload["entries"]}
            # Create cycle: 日 (stage_1) -> 明 (stage_2) -> 日 (stage_1)
            by_char["日"]["learning_stage"]["prerequisites"] = ["明"]
            hp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            rep_dag = validate_samples(ws)
            self.assertFalse(rep_dag.ok)
            joined = "\n".join(rep_dag.errors)
            self.assertIn("later-stage character '明'", joined)
            self.assertIn("Cyclic DAG prerequisite detected", joined)


class _MockFixtureHandler(http.server.BaseHTTPRequestHandler):
    payload_bytes = "# header comment\nU+65E5\t日\t日\nU+660E\t明\t⿰日月\n".encode("utf-8")

    def do_GET(self) -> None:  # noqa: N802
        if self.path.startswith("/ids.txt"):
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(self.payload_bytes)))
            self.end_headers()
            self.wfile.write(self.payload_bytes)
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        return


class TestCLIEndpoints(unittest.TestCase):
    def _run_cli(self, *cli_args: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, str(SCRIPTS_DIR / "hanzi_cli.py"), *cli_args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=False,
        )

    def test_cli_validate_workspace_and_samples(self) -> None:
        res_ws = self._run_cli("validate-workspace")
        self.assertEqual(res_ws.returncode, 0, res_ws.stdout + res_ws.stderr)
        self.assertIn("RESULT: PASS", res_ws.stdout)

        res_sm = self._run_cli("validate-samples")
        self.assertEqual(res_sm.returncode, 0, res_sm.stdout + res_sm.stderr)
        self.assertIn("RESULT: PASS", res_sm.stdout)

    def test_cli_list_sources_and_dry_run_crawl(self) -> None:
        res_list = self._run_cli("list-sources", "--json")
        self.assertEqual(res_list.returncode, 0, res_list.stderr)
        sources = json.loads(res_list.stdout)
        self.assertEqual(len(sources), 13)
        self.assertIn("tatoeba", {s["id"] for s in sources})

        res_dry = self._run_cli("crawl", "all", "--dry-run")
        self.assertEqual(res_dry.returncode, 0, res_dry.stderr)
        plan = json.loads(res_dry.stdout)
        self.assertTrue(plan["dry_run"])
        self.assertEqual(plan["count"], 13)

    def test_cli_parse_ids_valid_and_invalid(self) -> None:
        res_ok = self._run_cli("parse-ids", "⿰氵青")
        self.assertEqual(res_ok.returncode, 0, res_ok.stderr)
        parsed = json.loads(res_ok.stdout)
        self.assertEqual(parsed["leaf_components"], ["氵", "青"])

        res_err = self._run_cli("parse-ids", "⿰氵")
        self.assertEqual(res_err.returncode, 2)

        res_unknown_src = self._run_cli("crawl", "nonexistent_source", "--dry-run")
        self.assertEqual(res_unknown_src.returncode, 2)

    def test_safe_filename_and_scheme_guard(self) -> None:
        self.assertEqual(
            _safe_filename_from_url("https://example.com/path/ids.txt?token=abc#top", "fallback.dat"),
            "ids.txt",
        )
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                _download_file("file:///etc/passwd", Path(tmp) / "x.txt", "TestBot/1.0", 5)

    def test_crawl_real_http_download_provenance_and_404_handling(self) -> None:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _MockFixtureHandler)
        port = server.server_address[1]
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with tempfile.TemporaryDirectory() as tmp:
                tmp_root = Path(tmp)
                (tmp_root / "sources").mkdir(parents=True)
                mock_registry = {
                    "schema_version": "1.0.0",
                    "polite_defaults": {"user_agent": "TestBot/1.0", "timeout_s": 5},
                    "sources": [
                        {
                            "id": "mock_ok",
                            "category": "github_dataset",
                            "tier": "tier_1_open_dataset",
                            "url": f"http://127.0.0.1:{port}/",
                            "crawl_method": "github_raw",
                            "raw_endpoints": [f"http://127.0.0.1:{port}/ids.txt?v=1"],
                            "license": "MIT",
                            "rate_limit_s": 0.1,
                        },
                        {
                            "id": "mock_404",
                            "category": "github_dataset",
                            "tier": "tier_1_open_dataset",
                            "url": f"http://127.0.0.1:{port}/",
                            "crawl_method": "github_raw",
                            "raw_endpoints": [f"http://127.0.0.1:{port}/missing.txt"],
                            "license": "MIT",
                            "rate_limit_s": 0.1,
                        },
                    ],
                }
                (tmp_root / "sources/sources_registry.json").write_text(
                    json.dumps(mock_registry), encoding="utf-8"
                )

                out_dir = tmp_root / "out"
                prov_dir = tmp_root / "prov"
                res_ok = self._run_cli(
                    "--root", str(tmp_root),
                    "crawl", "mock_ok",
                    "--out-dir", str(out_dir),
                    "--provenance-dir", str(prov_dir),
                )
                self.assertEqual(res_ok.returncode, 0, res_ok.stdout + res_ok.stderr)

                saved = out_dir / "mock_ok" / "ids.txt"
                self.assertTrue(saved.exists())
                self.assertEqual(saved.read_bytes(), _MockFixtureHandler.payload_bytes)

                prov = json.loads((prov_dir / "mock_ok.json").read_text(encoding="utf-8"))
                self.assertEqual(prov["source_id"], "mock_ok")
                self.assertEqual(prov["record_count"], 2)  # excludes # header comment
                self.assertEqual(
                    prov["files"][0]["sha256"],
                    hashlib.sha256(_MockFixtureHandler.payload_bytes).hexdigest(),
                )
                # Ensure no leftover .tmp files
                self.assertFalse(list((out_dir / "mock_ok").glob("*.tmp")))

                # HTTP 404 returns non-zero cleanly and leaves no output file
                res_404 = self._run_cli(
                    "--root", str(tmp_root),
                    "crawl", "mock_404",
                    "--out-dir", str(out_dir),
                    "--provenance-dir", str(prov_dir),
                )
                self.assertEqual(res_404.returncode, 1)
                self.assertFalse((out_dir / "mock_404" / "missing.txt").exists())
        finally:
            server.shutdown()
            server.server_close()

    def test_cli_validate_release_passes(self) -> None:
        res_rel = self._run_cli("validate-release")
        self.assertEqual(res_rel.returncode, 0, res_rel.stdout + res_rel.stderr)
        self.assertIn("RESULT: PASS", res_rel.stdout)


class TestStitchAndVercelReleaseGovernance(unittest.TestCase):
    def test_real_release_artifacts_pass(self) -> None:
        report = validate_release_artifacts(WORKSPACE_ROOT)
        self.assertTrue(report.ok, f"Release artifact validation failed: {report.errors}")
        self.assertGreaterEqual(report.checked_items, 15)

    def test_reject_invalid_vercel_config_oversized_json_and_raw_leak(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            for rel in ("DESIGN.md", "SITE.md", "docs/UX_PEDAGOGY.md", "design", "vercel.json", "sources"):
                src = WORKSPACE_ROOT / rel
                dst = ws / rel
                if src.is_dir():
                    shutil.copytree(src, dst)
                else:
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dst)
            (ws / "app" / "public" / "data" / "strokes").mkdir(parents=True, exist_ok=True)
            (ws / "app").mkdir(parents=True, exist_ok=True)
            shutil.copy2(WORKSPACE_ROOT / "app" / "package.json", ws / "app" / "package.json")
            for f in (WORKSPACE_ROOT / "app" / "public" / "data").glob("*.json"):
                shutil.copy2(f, ws / "app" / "public" / "data" / f.name)

            # 1. Inject invalid rootDirectory in vercel.json
            vc = json.loads((ws / "vercel.json").read_text(encoding="utf-8"))
            vc["rootDirectory"] = "app"
            (ws / "vercel.json").write_text(json.dumps(vc), encoding="utf-8")

            # 2. Inject oversized >400 KB public JSON
            oversized = {"blob": "x" * (MAX_PUBLIC_JSON_BYTES + 1024)}
            (ws / "app" / "public" / "data" / "too_big.json").write_text(
                json.dumps(oversized), encoding="utf-8"
            )

            # 3. Inject raw crawl directory leak under app/public/data/raw
            (ws / "app" / "public" / "data" / "raw").mkdir(parents=True, exist_ok=True)

            # 4. Intentionally omit stroke files -> missing stroke JSONs must also fail
            report = validate_release_artifacts(ws)
            self.assertFalse(report.ok)
            joined = "\n".join(report.errors)
            self.assertIn("rootDirectory", joined)
            self.assertIn("exceeds 400 KB", joined)
            self.assertIn("raw crawl directory leaked", joined)
            self.assertIn("Missing local Hanzi Writer stroke JSON", joined)

    def test_reject_missing_vercel_security_headers_stroke_mismatch_and_incomplete_attribution(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            for rel in ("DESIGN.md", "SITE.md", "docs/UX_PEDAGOGY.md", "design", "vercel.json", "sources"):
                src = WORKSPACE_ROOT / rel
                dst = ws / rel
                if src.is_dir():
                    shutil.copytree(src, dst)
                else:
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dst)
            shutil.copytree(WORKSPACE_ROOT / "app" / "public", ws / "app" / "public")
            (ws / "app").mkdir(parents=True, exist_ok=True)
            shutil.copy2(WORKSPACE_ROOT / "app" / "package.json", ws / "app" / "package.json")

            # 1. Strip security headers & SPA rewrite from vercel.json
            vc = json.loads((ws / "vercel.json").read_text(encoding="utf-8"))
            vc["rewrites"] = [{"source": "/old", "destination": "/other.html"}]
            vc["headers"] = [{"source": "/(.*)", "headers": [{"key": "X-Custom", "value": "1"}]}]
            (ws / "vercel.json").write_text(json.dumps(vc), encoding="utf-8")

            # 2. Break stroke count in 日.json (declares 4, provide 1)
            stroke_path = ws / "app" / "public" / "data" / "strokes" / "日.json"
            stroke_path.write_text(json.dumps({"strokes": ["M0 0"], "medians": [[[0, 0]]]}), encoding="utf-8")

            # 3. Drop sources from sources_attribution.json
            attr_path = ws / "app" / "public" / "data" / "sources_attribution.json"
            attr_path.write_text(json.dumps({"sources": [{"id": "makemeahanzi"}]}), encoding="utf-8")

            # 4. Leak normalized directory under app/public/normalized
            (ws / "app" / "public" / "normalized").mkdir(parents=True, exist_ok=True)

            # 5. Inject duplicate symbol & variant collision in app/public/data/components_core.json
            comp_path = ws / "app" / "public" / "data" / "components_core.json"
            comp_payload = json.loads(comp_path.read_text(encoding="utf-8"))
            dup_entry = copy.deepcopy(comp_payload["components"][0])
            comp_payload["components"].append(dup_entry)
            comp_payload["components"][1]["variants"] = ["日"]  # collides with symbol 日
            comp_path.write_text(json.dumps(comp_payload, ensure_ascii=False), encoding="utf-8")

            report = validate_release_artifacts(ws)
            self.assertFalse(report.ok)
            joined = "\n".join(report.errors)
            self.assertIn("SPA fallback destination '/index.html'", joined)
            self.assertIn("missing required security header 'x-content-type-options'", joined)
            self.assertIn("missing Cache-Control header rule for '/data/'", joined)
            self.assertIn("Stroke count mismatch for '日'", joined)
            self.assertIn("missing required source attributions", joined)
            self.assertIn("normalized data directory leaked", joined)
            self.assertIn("Duplicate component in app/public/data/components_core.json", joined)
            self.assertIn("Component variant collision in app/public/data/components_core.json", joined)

    def test_reject_empty_stitch_asset_and_verify_export_app_data_cleanup(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            for rel in ("DESIGN.md", "SITE.md", "docs/UX_PEDAGOGY.md", "design", "vercel.json", "sources", "data/samples"):
                src = WORKSPACE_ROOT / rel
                dst = ws / rel
                if src.is_dir():
                    shutil.copytree(src, dst)
                else:
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dst)
            (ws / "app").mkdir(parents=True, exist_ok=True)
            shutil.copy2(WORKSPACE_ROOT / "app" / "package.json", ws / "app" / "package.json")

            # Seed mock hanzi-writer-data for the 6 gold characters + a stale stroke file
            stroke_src_dir = ws / "app" / "node_modules" / "hanzi-writer-data"
            stroke_src_dir.mkdir(parents=True, exist_ok=True)
            for stroke_file in (WORKSPACE_ROOT / "app" / "public" / "data" / "strokes").glob("*.json"):
                shutil.copy2(stroke_file, stroke_src_dir / stroke_file.name)

            stale_stroke = ws / "app" / "public" / "data" / "strokes" / "STALE.json"
            stale_stroke.parent.mkdir(parents=True, exist_ok=True)
            stale_stroke.write_text('{"strokes":[],"medians":[]}', encoding="utf-8")

            res_export = subprocess.run(
                [sys.executable, str(SCRIPTS_DIR / "hanzi_cli.py"), "--root", str(ws), "export-app-data"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                check=False,
            )
            self.assertEqual(res_export.returncode, 0, res_export.stdout + res_export.stderr)
            self.assertIn("RESULT: PASS", res_export.stdout)
            self.assertFalse(stale_stroke.exists(), "export-app-data should clean stale stroke JSONs")
            self.assertTrue((ws / "app" / "public" / "data" / "strokes" / "清.json").exists())

            # Truncate one Stitch PNG to 0 bytes -> validate_release_artifacts must fail
            (ws / "design" / "stitch" / "home-mobile.png").write_bytes(b"")
            report = validate_release_artifacts(ws)
            self.assertFalse(report.ok)
            self.assertIn("is empty (0 bytes)", "\n".join(report.errors))

    def test_30day_200char_curriculum_release_and_text_only_vi_audio(self) -> None:
        data_dir = WORKSPACE_ROOT / "app" / "public" / "data"
        manifest_path = data_dir / "hanzi_manifest.json"
        self.assertTrue(manifest_path.exists(), "hanzi_manifest.json must exist in app/public/data/")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

        self.assertEqual(manifest["total_characters"], 200)
        self.assertEqual(manifest["total_days"], 30)
        self.assertEqual([d["day"] for d in manifest["days"]], list(range(1, 31)))
        self.assertEqual(len(manifest["weeks"]), 4)
        self.assertGreaterEqual(len(manifest["chunks"]), 8)

        # Every chunk exists, is <= 400 KB, and collectively holds 200 unique chars matching manifest
        all_chars: list[str] = []
        for chunk_file in manifest["chunks"]:
            raw_name = chunk_file["file"] if isinstance(chunk_file, dict) else chunk_file
            chunk_name = Path(raw_name).name
            chunk_path = data_dir / chunk_name
            self.assertTrue(chunk_path.exists(), f"Missing chunk {chunk_name}")
            self.assertLessEqual(
                chunk_path.stat().st_size,
                MAX_PUBLIC_JSON_BYTES,
                f"Chunk {chunk_name} exceeds 400 KB",
            )
            chunk_data = json.loads(chunk_path.read_text(encoding="utf-8"))
            all_chars.extend(e["char"] for e in chunk_data["entries"])

        self.assertEqual(len(all_chars), 200)
        self.assertEqual(len(set(all_chars)), 200)

        # Heavy Vietnamese descriptive audio directory must be absent and manifest.vi must be empty
        self.assertFalse(
            (WORKSPACE_ROOT / "app" / "public" / "audio" / "vi").exists(),
            "Heavy app/public/audio/vi/ directory must be removed (text-only Vietnamese descriptions)",
        )
        audio_manifest = json.loads((data_dir / "audio_manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(audio_manifest.get("vi"), {})
        self.assertGreaterEqual(len(audio_manifest.get("zh", {})), 1000)

        # Every character must have complete non-empty stroke_indices and example sentence Mandarin audio
        zh_audio = audio_manifest["zh"]
        entries_by_char: dict[str, dict] = {}
        for chunk_file in manifest["chunks"]:
            chunk_name = Path(chunk_file["file"] if isinstance(chunk_file, dict) else chunk_file).name
            for entry in json.loads((data_dir / chunk_name).read_text(encoding="utf-8"))["entries"]:
                entries_by_char[entry["char"]] = entry
                n_strokes = entry["writing"]["stroke_count"]
                comps = entry["structure"]["components"]
                covered: list[int] = []
                for comp in comps:
                    si = comp.get("stroke_indices")
                    self.assertTrue(isinstance(si, list) and len(si) > 0, f"Missing stroke_indices on {entry['char']}")
                    covered.extend(si)
                self.assertEqual(sorted(covered), list(range(n_strokes)), f"Incomplete stroke coverage on {entry['char']}")
                for ex in entry.get("usage", {}).get("example_sentences", []):
                    self.assertIn(ex["zh"], zh_audio, f"Missing Mandarin audio for example sentence: {ex['zh']}")

        # Academic anachronism regression checks: post-Han vernacular/Tang characters must not claim Han le_thu
        for post_han_char in ("茶", "你", "哪", "怎", "么", "妈", "吗", "爸", "吧", "做", "帮"):
            stages = {s["stage"]: s for s in entries_by_char[post_han_char]["etymology"]["evolution_stages"]}
            self.assertFalse(
                stages["le_thu"]["available"],
                f"Post-Han character {post_han_char} must not claim Han le_thu availability",
            )
        self.assertIn("旳", entries_by_char["的"]["etymology"]["original_meaning_vi"])
        self.assertNotIn("昫", entries_by_char["的"]["etymology"]["original_meaning_vi"])

    def test_boost_400char_expansion_and_sentence_builder_integrity(self) -> None:
        data_dir = WORKSPACE_ROOT / "app" / "public" / "data"
        boost_manifest_path = data_dir / "boost_manifest.json"
        sentence_path = data_dir / "sentence_builder.json"
        self.assertTrue(boost_manifest_path.exists(), "Missing boost_manifest.json")
        self.assertTrue(sentence_path.exists(), "Missing sentence_builder.json")

        for p in (
            boost_manifest_path,
            data_dir / "boost_vocab_chunk_01.json",
            data_dir / "boost_vocab_chunk_02.json",
            data_dir / "boost_vocab_chunk_03.json",
            sentence_path,
        ):
            raw = p.read_bytes()
            self.assertFalse(raw.startswith(b"\xef\xbb\xbf"), f"BOM forbidden in {p.name}")
            self.assertLessEqual(len(raw), MAX_PUBLIC_JSON_BYTES, f"{p.name} exceeds 400 KB")
            txt = raw.decode("utf-8")
            self.assertEqual(txt, unicodedata.normalize("NFC", txt), f"{p.name} not NFC")

        core_manifest = json.loads((data_dir / "hanzi_manifest.json").read_text(encoding="utf-8"))
        core_chars = {ch for d in core_manifest["days"] for ch in d["chars"]}

        bm = json.loads(boost_manifest_path.read_text(encoding="utf-8"))
        self.assertEqual(bm["core_characters"], 200)
        self.assertEqual(bm["boost_characters"], 400)
        self.assertEqual(bm["combined_live_characters"], 600)
        self.assertEqual(len(bm["topics"]), 10)

        boost_chars: list[str] = []
        for chunk_url in bm["vocab_chunks"]:
            cpath = data_dir / Path(chunk_url).name
            entries = json.loads(cpath.read_text(encoding="utf-8"))["entries"]
            for e in entries:
                ch = e["char"]
                boost_chars.append(ch)
                self.assertNotIn(ch, core_chars, f"Boost char {ch} duplicates core 200")
                self.assertIn(ch, e["example"]["zh"], f"Boost example missing target char {ch}")
                for cw in e["compounds"]:
                    self.assertIn(ch, cw["word"], f"Boost compound {cw['word']} missing target char {ch}")
                self.assertNotIn("部 ", e["tip_vi"], f"Typo '部 ' in tip_vi for {ch}")
                stroke_file = data_dir / "strokes" / f"{ch}.json"
                self.assertTrue(stroke_file.exists(), f"Missing local stroke JSON for boost char {ch}")
                sdata = json.loads(stroke_file.read_text(encoding="utf-8"))
                self.assertEqual(len(sdata["strokes"]), e["stroke_count"], f"Stroke count mismatch for {ch}")

        self.assertEqual(len(boost_chars), 400)
        self.assertEqual(len(set(boost_chars)), 400)

        sb = json.loads(sentence_path.read_text(encoding="utf-8"))
        self.assertEqual(len(sb["formulas"]), 12)
        self.assertEqual(len(sb["scramble_drills"]), 22)
        self.assertEqual(len(sb["scenarios"]), 10)
        self.assertEqual(len(sb["roadmap"]["stages"]), 4)
        self.assertEqual(sb["roadmap"]["stages"][-1]["cumulative_chars"], 2500)

        banned_slop_tokens = ("(MỚI", "(Nâng cấp", "Khung Vàng", "Siêu Tự Nhiên", "Keo Dán", "Chốt ý khéo léo")
        for f in sb["formulas"]:
            self.assertTrue(f.get("when_to_use_vi"), f"{f['id']} missing when_to_use_vi")
            self.assertTrue(f.get("guide_steps_vi"), f"{f['id']} missing guide_steps_vi")
            self.assertTrue(f.get("compare_table"), f"{f['id']} missing compare_table")
            self.assertTrue(f.get("transform_examples"), f"{f['id']} missing transform_examples")
            for tok in banned_slop_tokens:
                self.assertNotIn(tok, f["title_vi"], f"Slop token {tok!r} in {f['id']}")
                self.assertNotIn(tok, f["badge_vi"], f"Slop token {tok!r} in {f['id']}")

        # Combinatorial sanity guards on Sentence Formulas
        by_fid = {f["id"]: f for f in sb["formulas"]}
        f2_verbs = [o["zh"] for o in by_fid["formula_bu_vs_mei"]["slots"][-1]["options"]]
        self.assertNotIn("听懂", f2_verbs, "不听懂 is ungrammatical Mandarin and must not be generated")
        f5_default = "".join(s["options"][0]["zh"] for s in by_fid["formula_order_request"]["slots"])
        self.assertEqual(f5_default, "你好，请给我一碗牛肉面，不要辣。")

        for drill in sb["scramble_drills"]:
            self.assertEqual("".join(drill["tokens"]), drill["target_zh"])
            self.assertEqual(sorted(drill["tokens"]), sorted(drill["shuffled"]))
            self.assertNotEqual(drill["tokens"], drill["shuffled"])

    def test_boost_mandarin_audio_manifest_coverage(self) -> None:
        data_dir = WORKSPACE_ROOT / "app" / "public" / "data"
        audio_dir = WORKSPACE_ROOT / "app" / "public" / "audio" / "zh"
        audio_manifest_path = data_dir / "audio_manifest.json"
        raw = audio_manifest_path.read_bytes()
        self.assertFalse(raw.startswith(b"\xef\xbb\xbf"), "audio_manifest.json must not have BOM")
        self.assertLessEqual(len(raw), MAX_PUBLIC_JSON_BYTES, "audio_manifest.json exceeds 400 KB")
        txt = raw.decode("utf-8")
        self.assertEqual(txt, unicodedata.normalize("NFC", txt), "audio_manifest.json must be NFC")

        am = json.loads(txt)
        self.assertEqual(am.get("vi"), {}, "Vietnamese audio manifest must stay empty (0 clips)")
        self.assertFalse(
            (WORKSPACE_ROOT / "app" / "public" / "audio" / "vi").exists(),
            "app/public/audio/vi/ must not exist",
        )
        zh_map = am.get("zh", {})

        required_texts: set[str] = set()
        for chunk_path in sorted(data_dir.glob("boost_vocab_chunk_*.json")):
            for entry in json.loads(chunk_path.read_text(encoding="utf-8"))["entries"]:
                required_texts.add(unicodedata.normalize("NFC", entry["char"].strip()))
                required_texts.add(unicodedata.normalize("NFC", entry["example"]["zh"].strip()))

        sb = json.loads((data_dir / "sentence_builder.json").read_text(encoding="utf-8"))
        for formula in sb["formulas"]:
            default_parts: list[str] = []
            for slot in formula["slots"]:
                opts = slot["options"]
                default_parts.append(opts[0]["zh"])
                for opt in opts:
                    required_texts.add(unicodedata.normalize("NFC", opt["zh"].strip()))
                    for ch in opt["zh"]:
                        if "\u4e00" <= ch <= "\u9fff":
                            required_texts.add(ch)
            required_texts.add(unicodedata.normalize("NFC", "".join(default_parts).strip()))

        for drill in sb["scramble_drills"]:
            required_texts.add(unicodedata.normalize("NFC", drill["target_zh"].strip()))
            for ch in drill["target_zh"]:
                if "\u4e00" <= ch <= "\u9fff":
                    required_texts.add(ch)

        for sc in sb["scenarios"]:
            for ph in sc["phrases"]:
                required_texts.add(unicodedata.normalize("NFC", ph["zh"].strip()))
                for ch in ph["zh"]:
                    if "\u4e00" <= ch <= "\u9fff":
                        required_texts.add(ch)

        missing_keys = [t for t in sorted(required_texts) if t not in zh_map]
        self.assertEqual(missing_keys, [], f"Missing Boost keys in audio_manifest.json: {missing_keys[:10]}")

        missing_files: list[str] = []
        for t in required_texts:
            url = zh_map[t]
            mp3_path = audio_dir / Path(url).name
            if not mp3_path.exists() or mp3_path.stat().st_size <= 512:
                missing_files.append(f"{t} -> {url}")
        self.assertEqual(missing_files, [], f"Missing or tiny Boost MP3 files: {missing_files[:10]}")

    def test_validate_release_rejects_broken_boost_dataset(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            for rel in ("DESIGN.md", "SITE.md", "docs/UX_PEDAGOGY.md", "design", "vercel.json", "sources"):
                src = WORKSPACE_ROOT / rel
                dst = ws / rel
                if src.is_dir():
                    shutil.copytree(src, dst)
                else:
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dst)
            shutil.copytree(WORKSPACE_ROOT / "app" / "public" / "data", ws / "app" / "public" / "data")
            (ws / "app").mkdir(parents=True, exist_ok=True)
            shutil.copy2(WORKSPACE_ROOT / "app" / "package.json", ws / "app" / "package.json")

            pub_data = ws / "app" / "public" / "data"
            strokes_dir = pub_data / "strokes"
            # Remove one sentence_builder stroke JSON to test missing-stroke detection
            (strokes_dir / "逛.json").unlink(missing_ok=True)

            boost_manifest = {
                "schema_version": "1.0.0",
                "core_characters": 200,
                "boost_characters": 99,  # intentional count mismatch
                "combined_live_characters": 299,
                "vocab_chunks": ["/data/boost_vocab_chunk_01.json"],
                "sentence_builder_data": "/data/sentence_builder.json",
                "topics": [
                    {"id": "t1", "order": 1, "char_count": 1, "chars": ["馆"]},
                ],
            }
            boost_chunk = {
                "schema_version": "1.0.0",
                "chunk_index": 1,
                "entries": [
                    {
                        "char": "馆",
                        "traditional": "館",
                        "stroke_count": 99,  # intentional stroke mismatch
                        "compounds": [{"word": "米饭", "pinyin": "mǐfàn", "meaning_vi": "Cơm"}],  # missing 馆
                        "example": {"zh": "我吃饭。", "pinyin": "Wǒ chīfàn.", "meaning_vi": "Tôi ăn cơm."},  # missing 馆
                    },
                    {
                        "char": "清",  # intentional duplicate of core curriculum char
                        "traditional": "清",
                        "stroke_count": 11,
                        "compounds": [{"word": "清水", "pinyin": "qīngshuǐ", "meaning_vi": "Nước trong"}],
                        "example": {"zh": "清水。", "pinyin": "Qīngshuǐ.", "meaning_vi": "Nước trong."},
                    },
                ],
            }
            sentence_builder = {
                "schema_version": "1.0.0",
                "formulas": [
                    {
                        "id": "f1",
                        "slots": [{"id": "s1", "options": [{"zh": "逛"}]}],  # missing stroke file for 逛
                    }
                ],
                "scramble_drills": [
                    {
                        "id": "d_bad",
                        "target_zh": "我吃",
                        "tokens": ["我", "吃"],
                        "shuffled": ["我", "吃"],  # identical to answer
                    }
                ],
                "scenarios": [],
            }
            (pub_data / "boost_manifest.json").write_text(json.dumps(boost_manifest, ensure_ascii=False), encoding="utf-8")
            (pub_data / "boost_vocab_chunk_01.json").write_text(json.dumps(boost_chunk, ensure_ascii=False), encoding="utf-8")
            (pub_data / "sentence_builder.json").write_text(json.dumps(sentence_builder, ensure_ascii=False), encoding="utf-8")

            report = validate_release_artifacts(ws)
            self.assertFalse(report.ok)
            joined = "\n".join(report.errors)
            self.assertIn("duplicates core curriculum character", joined)
            self.assertIn("Boost stroke count mismatch", joined)
            self.assertIn("must contain '馆'", joined)
            self.assertIn("example.zh must contain '馆'", joined)
            self.assertIn("shuffled tokens equal answer", joined)
            self.assertIn("Missing local stroke JSON for sentence_builder CJK char '逛'", joined)

    def test_validate_release_rejects_broken_audio_and_build_audio_returns_nonzero_on_failure(self) -> None:
        from unittest import mock
        import build_audio_assets

        # 1. validate_release_artifacts catches audio/vi leak, non-empty vi map, missing MP3, and missing Boost audio key
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            for rel in ("DESIGN.md", "SITE.md", "docs/UX_PEDAGOGY.md", "design", "vercel.json", "sources"):
                src = WORKSPACE_ROOT / rel
                dst = ws / rel
                if src.is_dir():
                    shutil.copytree(src, dst)
                else:
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dst)
            shutil.copytree(WORKSPACE_ROOT / "app" / "public" / "data", ws / "app" / "public" / "data")
            (ws / "app" / "public" / "audio" / "zh").mkdir(parents=True, exist_ok=True)
            (ws / "app" / "public" / "audio" / "vi").mkdir(parents=True, exist_ok=True)
            (ws / "app").mkdir(parents=True, exist_ok=True)
            shutil.copy2(WORKSPACE_ROOT / "app" / "package.json", ws / "app" / "package.json")

            am_path = ws / "app" / "public" / "data" / "audio_manifest.json"
            am = json.loads(am_path.read_text(encoding="utf-8"))
            am["vi"] = {"Xin chào": "/audio/vi/fake.mp3"}
            am["zh"].pop("折", None)
            am_path.write_text(json.dumps(am, ensure_ascii=False), encoding="utf-8")

            report = validate_release_artifacts(ws)
            self.assertFalse(report.ok)
            joined = "\n".join(report.errors)
            self.assertIn("app/public/audio/vi/ must not exist", joined)
            self.assertIn("'vi' map must stay empty", joined)
            self.assertIn("references missing or invalid MP3 files", joined)
            self.assertIn("missing Boost Mandarin audio keys", joined)

        # 2. build_audio_assets.run_build returns exit code 1 when synthesis fails
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            pub_data = ws / "app" / "public" / "data"
            pub_data.mkdir(parents=True, exist_ok=True)
            (pub_data / "hanzi_chunk_01.json").write_text(
                json.dumps({"entries": [{"char": "日", "structure": {"compound_words": []}, "usage": {"example_sentences": []}}]}, ensure_ascii=False),
                encoding="utf-8",
            )
            (pub_data / "phonetics_curriculum.json").write_text(json.dumps({}), encoding="utf-8")
            with mock.patch.object(build_audio_assets, "synthesize_one", return_value=("zh_deadbeef00.mp3", False, "simulated failure")):
                exit_code = build_audio_assets.run_build(ws, force=False, include_sentences=True, offline_manifest_only=False)
            self.assertEqual(exit_code, 1)

    def test_wave3_and_wave4_2500char_full_roadmap_integrity(self) -> None:
        data_dir = WORKSPACE_ROOT / "app" / "public" / "data"
        em_path = data_dir / "expansion_manifest.json"
        ep_path = data_dir / "expansion_practice.json"
        sb_path = data_dir / "sentence_builder.json"
        self.assertTrue(em_path.exists(), "Missing expansion_manifest.json")
        self.assertTrue(ep_path.exists(), "Missing expansion_practice.json")

        # All 4 roadmap stages in sentence_builder.json must now be live
        sb = json.loads(sb_path.read_text(encoding="utf-8"))
        self.assertEqual(len(sb["roadmap"]["stages"]), 4)
        for st in sb["roadmap"]["stages"]:
            self.assertEqual(st["status"], "live", f"Stage {st['id']} must be live")

        em = json.loads(em_path.read_text(encoding="utf-8"))
        self.assertEqual(em["core_characters"], 200)
        self.assertEqual(em["wave2_characters"], 400)
        self.assertEqual(em["wave3_characters"], 600)
        self.assertEqual(em["wave4_characters"], 1300)
        self.assertEqual(em["total_roadmap_characters"], 2500)
        self.assertEqual(len(em["waves"]), 2)

        core_chars = {
            ch
            for d in json.loads((data_dir / "hanzi_manifest.json").read_text(encoding="utf-8"))["days"]
            for ch in d["chars"]
        }
        boost_chars = {
            ch
            for t in json.loads((data_dir / "boost_manifest.json").read_text(encoding="utf-8"))["topics"]
            for ch in t["chars"]
        }
        wave12 = core_chars | boost_chars

        seen_exp: set[str] = set()
        for w in em["waves"]:
            w_chars: list[str] = []
            for chunk_url in w["chunks"]:
                cpath = data_dir / Path(chunk_url).name
                self.assertTrue(cpath.exists(), f"Missing {cpath.name}")
                raw = cpath.read_bytes()
                self.assertFalse(raw.startswith(b"\xef\xbb\xbf"), f"BOM in {cpath.name}")
                self.assertLessEqual(len(raw), MAX_PUBLIC_JSON_BYTES, f"{cpath.name} > 400 KB")
                txt = raw.decode("utf-8")
                self.assertEqual(txt, unicodedata.normalize("NFC", txt), f"{cpath.name} not NFC")
                for e in json.loads(txt)["entries"]:
                    ch = e["char"]
                    w_chars.append(ch)
                    self.assertNotIn(ch, wave12, f"Expansion char {ch} duplicates Wave 1/2")
                    self.assertNotIn(ch, seen_exp, f"Duplicate expansion char {ch}")
                    seen_exp.add(ch)
                    self.assertTrue(e["han_viet"].strip() and "[" not in e["han_viet"], f"Bad han_viet for {ch}")
                    self.assertTrue(e["meaning_vi"].strip(), f"Empty meaning_vi for {ch}")
                    self.assertNotRegex(
                        e["meaning_vi"],
                        r"(?i)(?:biến thể của|biến thể cũ của|\bpr\.|\[[^\]]+\]|máy phân loại|bộ phân loại)",
                        f"Uncleaned dictionary/MT artifact in meaning_vi for {ch}: {e['meaning_vi']!r}",
                    )
                    for cw in e.get("compounds", []):
                        self.assertNotRegex(
                            cw["meaning_vi"],
                            r"(?i)(?:biến thể của|biến thể cũ của|\bpr\.|\[[^\]]+\]|máy phân loại|bộ phân loại)",
                            f"Uncleaned artifact in compound {cw['word']} ({ch}): {cw['meaning_vi']!r}",
                        )
                    self.assertFalse(e["pinyin"][0].isupper(), f"Uppercase surname pinyin for {ch}: {e['pinyin']}")
                    stroke_file = data_dir / "strokes" / f"{ch}.json"
                    self.assertTrue(stroke_file.exists(), f"Missing local stroke JSON for {ch}")
                    sdata = json.loads(stroke_file.read_text(encoding="utf-8"))
                    self.assertEqual(len(sdata["strokes"]), e["stroke_count"], f"Stroke mismatch for {ch}")
            self.assertEqual(len(w_chars), w["char_count"])

        self.assertEqual(len(seen_exp), 1900)
        self.assertEqual(len(wave12 | seen_exp), 2500)

        ep = json.loads(ep_path.read_text(encoding="utf-8"))
        self.assertEqual(len(ep["formulas"]), 4)
        self.assertEqual(len(ep["scramble_drills"]), 8)
        self.assertEqual(len(ep["scenarios"]), 6)
        banned_slop_tokens = ("(MỚI", "(Nâng cấp", "Khung Vàng", "Siêu Tự Nhiên", "Keo Dán", "Chốt ý khéo léo")
        for f in ep["formulas"]:
            self.assertTrue(f.get("when_to_use_vi"), f"{f['id']} missing when_to_use_vi")
            self.assertTrue(f.get("guide_steps_vi"), f"{f['id']} missing guide_steps_vi")
            self.assertTrue(f.get("compare_table"), f"{f['id']} missing compare_table")
            self.assertTrue(f.get("transform_examples"), f"{f['id']} missing transform_examples")
            for tok in banned_slop_tokens:
                self.assertNotIn(tok, f["title_vi"], f"Slop token {tok!r} in {f['id']}")
                self.assertNotIn(tok, f["badge_vi"], f"Slop token {tok!r} in {f['id']}")
        for drill in ep["scramble_drills"]:
            self.assertEqual("".join(drill["tokens"]), drill["target_zh"])
            self.assertEqual(sorted(drill["tokens"]), sorted(drill["shuffled"]))
            self.assertNotEqual(drill["tokens"], drill["shuffled"])

        # Verify expansion_practice.json Mandarin audio coverage in audio_manifest.json
        am = json.loads((data_dir / "audio_manifest.json").read_text(encoding="utf-8"))
        zh_audio = am["zh"]
        for formula in ep["formulas"]:
            def_zh = "".join(sl["options"][0]["zh"] for sl in formula["slots"])
            self.assertIn(def_zh, zh_audio, f"Missing MP3 for expansion formula default {def_zh!r}")
        for drill in ep["scramble_drills"]:
            self.assertIn(drill["target_zh"], zh_audio, f"Missing MP3 for expansion drill {drill['target_zh']!r}")
        for sc in ep["scenarios"]:
            for ph in sc["phrases"]:
                self.assertIn(ph["zh"], zh_audio, f"Missing MP3 for expansion scenario {ph['zh']!r}")

        # Verify validator actively rejects uncleaned dictionary/MT artifacts in Wave 3/4 chunks
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "ws"
            for rel in ("DESIGN.md", "SITE.md", "docs/UX_PEDAGOGY.md", "design", "vercel.json", "sources"):
                src = WORKSPACE_ROOT / rel
                dst = ws / rel
                if src.is_dir():
                    shutil.copytree(src, dst)
                else:
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(src, dst)
            shutil.copytree(WORKSPACE_ROOT / "app" / "public" / "data", ws / "app" / "public" / "data")
            (ws / "app").mkdir(parents=True, exist_ok=True)
            shutil.copy2(WORKSPACE_ROOT / "app" / "package.json", ws / "app" / "package.json")
            # Remove audio_manifest so we isolate expansion artifact rejection cleanly
            (ws / "app" / "public" / "data" / "audio_manifest.json").unlink(missing_ok=True)

            w3_path = ws / "app" / "public" / "data" / "wave3_chunk_01.json"
            w3_payload = json.loads(w3_path.read_text(encoding="utf-8"))
            w3_payload["entries"][0]["meaning_vi"] = "Biến thể của 法"
            w3_path.write_text(json.dumps(w3_payload, ensure_ascii=False), encoding="utf-8")

            bad_report = validate_release_artifacts(ws)
            self.assertFalse(bad_report.ok)
            self.assertIn("uncleaned dictionary/MT artifact", "\n".join(bad_report.errors))


class TestFactVerifierAgent(unittest.TestCase):
    def test_fact_verifier_live_workspace_passes_strict_gate(self) -> None:
        verify_dir = SCRIPTS_DIR / "verify"
        if str(verify_dir) not in sys.path:
            sys.path.insert(0, str(verify_dir))
        from run_fact_verification import run_verification  # noqa: E402

        report = run_verification(WORKSPACE_ROOT)
        self.assertEqual(report.metrics["total_characters"], 2500)
        finding_ids = {f.id for f in report.findings}
        for cleared_id in (
            "ANCIENT_GLYPH_SIMULATED",
            "UI_HARDCODED_VERIFIED_BADGE",
            "UNVERIFIED_VERIFIED_CLAIM",
            "MACHINE_TRANSLATION_DEFECTS",
            "POLYPHONES_MISSING_READINGS",
            "SRS_LIMITED_TO_CORE_200",
            "LOW_COMPONENT_COUNT",
            "MISSING_ETYMOLOGY_WAVES_2_4",
            "INCOMPLETE_COMPONENT_DECOMPOSITION",
            "MISSING_EXAMPLE_SENTENCES",
        ):
            self.assertNotIn(cleared_id, finding_ids, f"Previously fixed finding regressed: {cleared_id}")

        self.assertEqual(report.summary["severity_counts"]["CRITICAL"], 0)
        self.assertTrue(report.summary["strict_gate_pass"])
        self.assertTrue((WORKSPACE_ROOT / "docs" / "BOOST_REMEDIATION_PLAN.md").exists())
        self.assertTrue((WORKSPACE_ROOT / "reports" / "audit" / "latest_verification_report.json").exists())

        # Verify CLI --strict exits with code 0 once all CRITICAL findings are resolved
        res_strict = subprocess.run(
            [sys.executable, str(verify_dir / "run_fact_verification.py"), "--strict"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=False,
        )
        self.assertEqual(res_strict.returncode, 0, res_strict.stdout + res_strict.stderr)
        self.assertIn("CRITICAL=0", res_strict.stdout)

    def test_fact_verifier_passes_strict_gate_on_clean_verified_fixture(self) -> None:
        verify_dir = SCRIPTS_DIR / "verify"
        if str(verify_dir) not in sys.path:
            sys.path.insert(0, str(verify_dir))
        from run_fact_verification import run_verification  # noqa: E402

        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "clean_ws"
            data_dir = ws / "app" / "public" / "data"
            strokes_dir = data_dir / "strokes"
            src_comp = ws / "app" / "src" / "components"
            prov_dir = ws / "sources" / "provenance"
            for d in (strokes_dir, src_comp, prov_dir):
                d.mkdir(parents=True, exist_ok=True)

            # Authentic ancient glyph manifest + clean components (no simulated SVG / no hardcoded badge)
            (data_dir / "ancient_glyph_manifest.json").write_text(
                json.dumps({"schema_version": "1.0.0", "glyphs": {"得": {"tieu_trien": {"source_id": "xiaoxue_sinica"}}}}),
                encoding="utf-8",
            )
            (src_comp / "HistoricalGlyphSvg.tsx").write_text(
                "export function HistoricalGlyphSvg() { return <img alt='authentic' />; }\n",
                encoding="utf-8",
            )
            (src_comp / "EtymologyTimeline.tsx").write_text(
                "export function EtymologyTimeline({ status }: { status: string }) { return <span>{status}</span>; }\n",
                encoding="utf-8",
            )
            (prov_dir / "xiaoxue_sinica.json").write_text(
                json.dumps(
                    {
                        "source_id": "xiaoxue_sinica",
                        "files": [{"path": "sinica_01.json", "sha256": "a" * 64, "fetched_at": "2026-12-09T00:00:00Z"}],
                    }
                ),
                encoding="utf-8",
            )
            (data_dir / "phonetic_series_network.json").write_text(
                json.dumps({"schema_version": "1.0.0", "series": [{"series_id": "series_ai", "stem": "㝵", "members": ["得"]}]}),
                encoding="utf-8",
            )
            (data_dir / "components_core.json").write_text(
                json.dumps({"components": [{"symbol": f"c{i}"} for i in range(250)]}),
                encoding="utf-8",
            )
            (data_dir / "audio_manifest.json").write_text(
                json.dumps({"zh": {"得": "/audio/zh/de.mp3"}}),
                encoding="utf-8",
            )
            (strokes_dir / "得.json").write_text(
                json.dumps({"strokes": ["M0 0"], "medians": [[[0, 0]]]}),
                encoding="utf-8",
            )
            (data_dir / "hanzi_chunk_01.json").write_text(
                json.dumps(
                    {
                        "entries": [
                            {
                                "char": "得",
                                "hsk_level": 1,
                                "meaning_vi_short": "Được; trợ từ bổ ngữ; phải",
                                "pronunciation": {
                                    "pinyin": "dé",
                                    "readings": [
                                        {"pinyin": "dé", "meaning_vi": "được"},
                                        {"pinyin": "de", "meaning_vi": "trợ từ bổ ngữ"},
                                        {"pinyin": "děi", "meaning_vi": "phải"},
                                    ],
                                },
                                "etymology": {
                                    "verification_status": "verified",
                                    "evolution_stages": [
                                        {"stage": "giap_cot", "available": True, "glyph_ref": "xiaoxue_sinica:giap_cot:得"}
                                    ],
                                },
                                "structure": {"ids": "⿰彳㝵", "phonetic_series_id": "series_ai"},
                                "usage": {"example_sentences": [{"zh": "跑得很快。"}]},
                            }
                        ]
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )

            report = run_verification(ws)
            self.assertTrue(
                report.summary["strict_gate_pass"],
                f"Expected clean fixture to pass strict gate, got findings: {[f.id for f in report.findings]}",
            )
            self.assertEqual(report.summary["severity_counts"]["CRITICAL"], 0)

    def test_fact_verifier_blocks_bypasses_and_malformed_inputs(self) -> None:
        verify_dir = SCRIPTS_DIR / "verify"
        if str(verify_dir) not in sys.path:
            sys.path.insert(0, str(verify_dir))
        from run_fact_verification import run_verification  # noqa: E402

        # 1. Empty directory must fail strict gate with EMPTY_CORPUS
        with tempfile.TemporaryDirectory() as tmp:
            r_empty = run_verification(Path(tmp))
            self.assertFalse(r_empty.summary["strict_gate_pass"])
            self.assertIn("EMPTY_CORPUS", {f.id for f in r_empty.findings})

        # 2. Malformed JSON must emit MALFORMED_JSON_FILE without crashing
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp)
            dd = ws / "app" / "public" / "data"
            dd.mkdir(parents=True)
            (dd / "hanzi_chunk_01.json").write_text("{bad json", encoding="utf-8")
            r_bad = run_verification(ws)
            self.assertFalse(r_bad.summary["strict_gate_pass"])
            self.assertIn("MALFORMED_JSON_FILE", {f.id for f in r_bad.findings})

        # 3. Empty provenance + empty ancient manifest + Wave 2 verified + different-syllable polyphone contradiction
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp)
            dd = ws / "app" / "public" / "data"
            sc = ws / "app" / "src" / "components"
            pv = ws / "sources" / "provenance"
            for d in (dd / "strokes", sc, pv):
                d.mkdir(parents=True, exist_ok=True)
            (pv / "xiaoxue_sinica.json").write_text("{}", encoding="utf-8")
            (dd / "ancient_glyph_manifest.json").write_text("{}", encoding="utf-8")
            (sc / "HistoricalGlyphSvg.tsx").write_text(
                "export function HistoricalGlyphSvg({char}:{char:string}){return <svg><text className='font-serif'>{char}</text></svg>}\n",
                encoding="utf-8",
            )
            (dd / "strokes" / "行.json").write_text("{}", encoding="utf-8")
            (dd / "boost_vocab_chunk_01.json").write_text(
                json.dumps(
                    {
                        "entries": [
                            {
                                "char": "行",
                                "pinyin": "xíng",
                                "compounds": [{"word": "行业", "pinyin": "hángyè"}],
                                "etymology": {
                                    "verification_status": "verified",
                                    "evolution_stages": [{"stage": "giap_cot", "available": True, "glyph_ref": None}],
                                },
                            }
                        ]
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
            r_bypass = run_verification(ws)
            ids = {f.id for f in r_bypass.findings}
            self.assertFalse(r_bypass.summary["strict_gate_pass"])
            self.assertIn("ANCIENT_GLYPH_SIMULATED", ids)
            self.assertIn("UNVERIFIED_VERIFIED_CLAIM", ids)
            self.assertIn("POLYPHONES_MISSING_READINGS", ids)
            self.assertGreaterEqual(
                r_bypass.metrics["translation_and_polyphones"]["compound_pinyin_contradictions"],
                1,
            )


if __name__ == "__main__":
    unittest.main()
