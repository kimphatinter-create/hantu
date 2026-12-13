"""Automated workspace, registry, and academic-pedagogy validation engine.

Enforces the 5 workspace rules defined in .agents/rules/:
1. Simplicity & Vietnamese pedagogy
2. Etymology academic integrity (5 stages + mandatory cross-verification of hanziyuan.net)
3. Component vs radical separation & Hinh thanh semantic+phonetic tagging
4. Open-source registry completeness & JSON chunk size <= 400 KB
5. UTF-8 NFC & structural parity across agents, skills, rules, and workflows
"""

from __future__ import annotations

import json
import posixpath
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

from ids_parser import IDSParseError, parse_ids

MAX_PUBLIC_JSON_BYTES = 400 * 1024  # 400 KB hard limit

EXPECTED_AGENTS: Tuple[str, ...] = (
    "hanzi-lead",
    "hanzi-data-harvester",
    "hanzi-etymology-curator",
    "hanzi-component-architect",
    "hanzi-phonetics-coach",
    "hanzi-ux-pedagogy-designer",
    "hanzi-app-qa-builder",
    "hanzi-fact-verifier",
)

EXPECTED_RULES: Tuple[str, ...] = (
    "01-simplicity-vietnamese-ux.md",
    "02-etymology-academic-integrity.md",
    "03-component-composition-pedagogy.md",
    "04-crawling-licensing-provenance.md",
    "05-engineering-windows-qa.md",
)

EXPECTED_WORKFLOWS: Tuple[str, ...] = (
    "01-crawl-open-datasets.md",
    "02-harvest-etymology-components.md",
    "03-curate-etymology-and-composition.md",
    "04-build-phonetics-hanviet-bridge.md",
    "05-design-simple-learning-ux.md",
    "06-build-app-and-writing-lab.md",
    "07-qa-academic-and-release.md",
)

EXPECTED_SOURCE_IDS: Set[str] = {
    "makemeahanzi",
    "cjkvi_ids",
    "hanzi_etymology_dict",
    "hanzi_writer",
    "unihan",
    "ytenx",
    "xiaoxue_sinica",
    "cuhk_multi_function",
    "zi_tools",
    "zdic",
    "hanziyuan",
    "dong_chinese_components",
}

ACADEMIC_VERIFIERS: Set[str] = {"xiaoxue_sinica", "cuhk_multi_function"}

STAGE_ORDER: Tuple[str, ...] = (
    "giap_cot",
    "kim_van",
    "tieu_trien",
    "le_thu",
    "khai_thu",
)

VALID_LUC_THU: Set[str] = {
    "tuong_hinh",
    "chi_su",
    "hoi_y",
    "hinh_thanh",
    "chuyen_chu",
    "gia_ta",
}

VALID_COMPONENT_ROLES: Set[str] = {
    "semantic",
    "phonetic",
    "iconic",
    "distinguishing",
    "corrupted",
}

VALID_COMPONENT_CATEGORIES: Set[str] = {
    "nature",
    "human_body",
    "life_tools",
    "animals",
    "structure",
    "phonetic_series",
}

# Unicode combining diacritics for Mandarin tones 1..4 (in NFD decomposition)
_COMBINING_TONE_MARKS: Dict[str, int] = {
    "\u0304": 1,  # COMBINING MACRON (ā, ē, ī, ō, ū, ǖ, ê̄)
    "\u0301": 2,  # COMBINING ACUTE ACCENT (á, é, í, ó, ú, ǘ, ế, ń, ḿ)
    "\u030c": 3,  # COMBINING CARON (ǎ, ě, ǐ, ǒ, ǔ, ǚ, ê̌, ň)
    "\u0300": 4,  # COMBINING GRAVE ACCENT (à, è, ì, ò, ù, ǜ, ề, ǹ, m̀)
}

_PINYIN_BASE_RE = re.compile(r"^[a-züê]+$")
_PINYIN_NUM_RE = re.compile(r"^[a-züê]+[1-5]$")
_FRONTMATTER_RE = re.compile(r"^---\s*\n(.*?)\n---\s*\n", re.DOTALL)


@dataclass
class ValidationReport:
    ok: bool = True
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    checked_items: int = 0

    def add_error(self, message: str) -> None:
        self.ok = False
        self.errors.append(message)

    def add_warning(self, message: str) -> None:
        self.warnings.append(message)

    def merge(self, other: "ValidationReport") -> None:
        if not other.ok:
            self.ok = False
        self.errors.extend(other.errors)
        self.warnings.extend(other.warnings)
        self.checked_items += other.checked_items


def _is_strict_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_strict_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _read_utf8_text(path: Path) -> str:
    raw = path.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        raise ValueError(f"File contains UTF-8 BOM (forbidden by Rule 05): {path}")
    text = raw.decode("utf-8")
    if text != unicodedata.normalize("NFC", text):
        raise ValueError(f"File is not Unicode NFC normalized (Rule 05): {path}")
    return text


def _parse_pinyin_tone_and_base(pinyin: str) -> Tuple[int, str]:
    """Return (tone 1..5 or -1 if invalid/multiple marks, lowercase toneless NFC base).

    Supports standard vowels (a/e/i/o/u/ü), ê (ê̄/ế/ê̌/ề), and syllabic nasals (ń/ň/ǹ/ḿ/m̀).
    """
    nfd = unicodedata.normalize("NFD", pinyin.strip().lower())
    tones_found: List[int] = []
    base_chars: List[str] = []
    for ch in nfd:
        if ch in _COMBINING_TONE_MARKS:
            tones_found.append(_COMBINING_TONE_MARKS[ch])
        else:
            base_chars.append(ch)
    base = unicodedata.normalize("NFC", "".join(base_chars))
    if not _PINYIN_BASE_RE.match(base):
        return -2, base
    if len(tones_found) > 1:
        return -1, base
    tone = tones_found[0] if tones_found else 5
    return tone, base


def _detect_pinyin_tone_mark(pinyin: str) -> int:
    """Return tone 1..4 detected from diacritic marks, 5 if unmarked, or <0 if invalid."""
    tone, _ = _parse_pinyin_tone_and_base(pinyin)
    return tone


def _normalize_glob(pattern: str) -> str:
    cleaned = pattern.strip().replace("\\", "/")
    while cleaned.startswith("./"):
        cleaned = cleaned[2:]
    return cleaned.rstrip("/")


def _glob_to_regex(pattern: str) -> re.Pattern[str]:
    norm = _normalize_glob(pattern)
    parts: List[str] = []
    i = 0
    while i < len(norm):
        if norm[i : i + 3] == "**/":
            parts.append("(?:.*/)?")
            i += 3
        elif norm[i : i + 2] == "**":
            parts.append(".*")
            i += 2
        elif norm[i] == "*":
            parts.append("[^/]*")
            i += 1
        elif norm[i] == "?":
            parts.append("[^/]")
            i += 1
        else:
            parts.append(re.escape(norm[i]))
            i += 1
    return re.compile("^" + "".join(parts) + "$")


def _sample_paths_for_glob(pattern: str) -> List[str]:
    """Generate representative concrete paths matching a workspace ownership glob."""
    norm = _normalize_glob(pattern)
    samples = [norm]
    if "**" in norm:
        samples.append(norm.replace("**", "x"))
        samples.append(norm.replace("**", "a/b"))
    if "*" in norm and "**" not in norm:
        samples.append(norm.replace("*", "x"))
    return [posixpath.normpath(s) for s in samples]


def _globs_overlap(glob_a: str, glob_b: str) -> bool:
    """Detect exact duplicates and directory/wildcard containment overlaps between two globs."""
    a = _normalize_glob(glob_a)
    b = _normalize_glob(glob_b)
    if a == b:
        return True
    re_a = _glob_to_regex(a)
    re_b = _glob_to_regex(b)
    for sample in _sample_paths_for_glob(a):
        if re_b.match(sample):
            return True
    for sample in _sample_paths_for_glob(b):
        if re_a.match(sample):
            return True
    return False


def validate_sources_registry(registry_path: Path) -> ValidationReport:
    report = ValidationReport()
    if not registry_path.exists():
        report.add_error(f"Missing sources registry: {registry_path}")
        return report

    try:
        data = json.loads(_read_utf8_text(registry_path))
    except Exception as exc:
        report.add_error(f"Failed to parse {registry_path}: {exc}")
        return report

    if not isinstance(data, dict):
        report.add_error("sources_registry.json root must be a JSON object.")
        return report

    sources = data.get("sources")
    if not isinstance(sources, list):
        report.add_error("sources_registry.json: 'sources' must be a list.")
        return report

    seen_ids: Set[str] = set()
    for idx, src in enumerate(sources):
        report.checked_items += 1
        if not isinstance(src, dict):
            report.add_error(f"sources_registry.json: sources[{idx}] must be an object.")
            continue
        sid = src.get("id")
        if not isinstance(sid, str) or not sid:
            report.add_error("Source entry missing valid 'id'.")
            continue
        if sid in seen_ids:
            report.add_error(f"Duplicate source id in registry: {sid}")
        seen_ids.add(sid)

        url = src.get("url", "")
        if not isinstance(url, str) or not url.startswith("https://"):
            report.add_error(f"Source '{sid}' must use an HTTPS url, got {url!r}.")

        rate_limit = src.get("rate_limit_s")
        if not _is_strict_number(rate_limit) or rate_limit <= 0:
            report.add_error(f"Source '{sid}' must define positive numeric 'rate_limit_s'.")
        elif src.get("category") in {"etymology_web", "component_pedagogy"} and rate_limit < 1.5:
            report.add_error(
                f"Web source '{sid}' violates polite rate_limit_s >= 1.5s (got {rate_limit})."
            )

        if sid == "hanziyuan":
            if src.get("requires_cross_verification") is not True:
                report.add_error(
                    "Source 'hanziyuan' MUST set requires_cross_verification=true (Rule 02)."
                )
            raw_verifiers = src.get("cross_verify_with")
            verifiers = {v for v in raw_verifiers if isinstance(v, str)} if isinstance(raw_verifiers, list) else set()
            if not (verifiers & ACADEMIC_VERIFIERS):
                report.add_error(
                    "Source 'hanziyuan' MUST list xiaoxue_sinica or cuhk_multi_function in cross_verify_with."
                )

    missing_sources = sorted(EXPECTED_SOURCE_IDS - seen_ids)
    if missing_sources:
        report.add_error(f"Registry missing required sources: {', '.join(missing_sources)}")

    return report


def validate_workspace(root: Path) -> ValidationReport:
    report = ValidationReport()

    # 1. Core markdown files
    for rel in ("AGENTS.md", ".agents/AGENTS.md", ".agents/team_memory.md", "docs/ROADMAP.md"):
        target = root / rel
        report.checked_items += 1
        if not target.exists():
            report.add_error(f"Missing core file: {rel}")
        else:
            try:
                _read_utf8_text(target)
            except Exception as exc:
                report.add_error(str(exc))

    # 2. Rules
    rules_dir = root / ".agents" / "rules"
    for rule_name in EXPECTED_RULES:
        rule_path = rules_dir / rule_name
        report.checked_items += 1
        if not rule_path.exists():
            report.add_error(f"Missing rule file: .agents/rules/{rule_name}")
        else:
            try:
                text = _read_utf8_text(rule_path)
                if len(text.strip()) < 100:
                    report.add_error(f"Rule file too short/empty: {rule_name}")
            except Exception as exc:
                report.add_error(str(exc))

    # 3. Agents & Skills parity + non-overlapping file ownership check (exact + glob containment)
    agents_dir = root / ".agents" / "agents"
    skills_dir = root / ".agents" / "skills"
    ownership_claims: List[Tuple[str, str]] = []  # (glob_pattern, agent_id)
    for agent_id in EXPECTED_AGENTS:
        agent_path = agents_dir / f"{agent_id}.md"
        skill_path = skills_dir / agent_id / "SKILL.md"
        report.checked_items += 2

        if not agent_path.exists():
            report.add_error(f"Missing agent file: .agents/agents/{agent_id}.md")
        else:
            try:
                agent_text = _read_utf8_text(agent_path)
                own_match = re.search(r"Phạm vi sở hữu:\*\*\s*(.+)", agent_text)
                if not own_match:
                    report.add_error(f"Agent '{agent_id}' missing 'Phạm vi sở hữu:' declaration.")
                else:
                    owned_paths = re.findall(r"`([^`]+)`", own_match.group(1))
                    if not owned_paths:
                        report.add_error(f"Agent '{agent_id}' declares no backticked owned paths.")
                    for p_glob in owned_paths:
                        for prev_glob, prev_agent in ownership_claims:
                            if prev_agent != agent_id and _globs_overlap(prev_glob, p_glob):
                                report.add_error(
                                    f"File ownership overlap: {p_glob!r} (agent '{agent_id}') "
                                    f"overlaps with {prev_glob!r} (agent '{prev_agent}')."
                                )
                        ownership_claims.append((p_glob, agent_id))
            except Exception as exc:
                report.add_error(str(exc))

        if not skill_path.exists():
            report.add_error(f"Missing skill file: .agents/skills/{agent_id}/SKILL.md")
        else:
            try:
                skill_text = _read_utf8_text(skill_path)
                fm_match = _FRONTMATTER_RE.match(skill_text)
                if not fm_match:
                    report.add_error(f"Skill '{agent_id}' missing YAML frontmatter.")
                else:
                    fm = fm_match.group(1)
                    if f"name: {agent_id}" not in fm:
                        report.add_error(
                            f"Skill '{agent_id}' frontmatter 'name:' does not match folder id."
                        )
                    if "description:" not in fm:
                        report.add_error(f"Skill '{agent_id}' frontmatter missing 'description:'.")
            except Exception as exc:
                report.add_error(str(exc))

    # 4. Workflows
    workflows_dir = root / ".agents" / "workflows"
    for wf_name in EXPECTED_WORKFLOWS:
        wf_path = workflows_dir / wf_name
        report.checked_items += 1
        if not wf_path.exists():
            report.add_error(f"Missing workflow file: .agents/workflows/{wf_name}")
            continue
        try:
            wf_text = _read_utf8_text(wf_path)
            if not _FRONTMATTER_RE.match(wf_text):
                report.add_error(f"Workflow '{wf_name}' missing YAML frontmatter with description.")
            if "## QA Gate" not in wf_text:
                report.add_error(f"Workflow '{wf_name}' missing '## QA Gate' section.")
            if not any(agent_id in wf_text for agent_id in EXPECTED_AGENTS):
                report.add_error(f"Workflow '{wf_name}' does not reference any valid workspace agent.")
        except Exception as exc:
            report.add_error(str(exc))

    # 5. Schemas
    for schema_rel in ("schemas/hanzi_entry.schema.json", "schemas/component_entry.schema.json"):
        schema_path = root / schema_rel
        report.checked_items += 1
        if not schema_path.exists():
            report.add_error(f"Missing schema file: {schema_rel}")
        else:
            try:
                json.loads(_read_utf8_text(schema_path))
            except Exception as exc:
                report.add_error(f"Invalid JSON in {schema_rel}: {exc}")

    # 6. Sources registry
    report.merge(validate_sources_registry(root / "sources" / "sources_registry.json"))
    return report


def validate_hanzi_entry(
    entry: Dict[str, Any], valid_source_ids: Set[str] | None = None
) -> ValidationReport:
    report = ValidationReport(checked_items=1)
    if not isinstance(entry, dict):
        report.add_error(f"Hanzi entry must be an object, got {type(entry).__name__}.")
        return report

    char = entry.get("char")
    if not isinstance(char, str) or len(char) != 1:
        report.add_error(f"Entry 'char' must be a single Unicode codepoint, got {char!r}.")
        char_label = repr(char)
    else:
        char_label = char
        if char != unicodedata.normalize("NFC", char):
            report.add_error(f"[{char_label}] 'char' is not UTF-8 NFC normalized.")

    traditional = entry.get("traditional")
    if not isinstance(traditional, str) or len(traditional) != 1:
        report.add_error(f"[{char_label}] 'traditional' must be a single Unicode codepoint.")
    elif traditional != unicodedata.normalize("NFC", traditional):
        report.add_error(f"[{char_label}] 'traditional' is not UTF-8 NFC normalized.")

    hsk = entry.get("hsk_level")
    if not _is_strict_int(hsk) or not (1 <= hsk <= 9):
        report.add_error(f"[{char_label}] 'hsk_level' must be integer 1..9.")

    meaning_short = entry.get("meaning_vi_short")
    if not isinstance(meaning_short, str) or not meaning_short.strip():
        report.add_error(f"[{char_label}] Missing meaning_vi_short.")
    elif len(meaning_short) > 120:
        report.add_error(
            f"[{char_label}] meaning_vi_short exceeds 120 characters ({len(meaning_short)})."
        )

    # Pronunciation checks
    raw_pron = entry.get("pronunciation")
    if not isinstance(raw_pron, dict):
        report.add_error(f"[{char_label}] 'pronunciation' must be an object.")
        pron: Dict[str, Any] = {}
    else:
        pron = raw_pron

    pinyin = pron.get("pinyin", "")
    pinyin_num = pron.get("pinyin_numbered", "")
    tone = pron.get("tone")
    if not isinstance(pinyin, str) or not pinyin.strip():
        report.add_error(f"[{char_label}] Missing pronunciation.pinyin.")
    if not _is_strict_int(tone) or not (1 <= tone <= 5):
        report.add_error(f"[{char_label}] pronunciation.tone must be integer 1..5.")
    else:
        valid_num = isinstance(pinyin_num, str) and bool(_PINYIN_NUM_RE.match(pinyin_num))
        if not valid_num:
            report.add_error(
                f"[{char_label}] pronunciation.pinyin_numbered invalid: {pinyin_num!r}."
            )
        elif int(pinyin_num[-1]) != tone:
            report.add_error(
                f"[{char_label}] pronunciation.tone ({tone}) disagrees with pinyin_numbered ({pinyin_num})."
            )
        if isinstance(pinyin, str) and pinyin.strip():
            detected, pinyin_base = _parse_pinyin_tone_and_base(pinyin)
            if detected == -2:
                report.add_error(
                    f"[{char_label}] pronunciation.pinyin contains invalid non-Pinyin characters: {pinyin!r}."
                )
            elif detected != tone:
                report.add_error(
                    f"[{char_label}] pronunciation.pinyin diacritic ({pinyin!r} -> tone {detected}) disagrees with tone {tone}."
                )
            elif valid_num:
                expected_base = pinyin_num[:-1].replace("v", "ü")
                if pinyin_base.replace("v", "ü") != expected_base:
                    report.add_error(
                        f"[{char_label}] pronunciation.pinyin ({pinyin!r}) syllable disagrees with "
                        f"pinyin_numbered ({pinyin_num!r})."
                    )

    if not isinstance(pron.get("initial"), str):
        report.add_error(f"[{char_label}] Missing or non-string pronunciation.initial.")
    if not isinstance(pron.get("final"), str) or not pron["final"].strip():
        report.add_error(f"[{char_label}] Missing pronunciation.final.")

    for req_field in ("han_viet", "han_viet_example_vi", "vietnamese_pronunciation_tip", "ytenx_sound_bridge"):
        val = pron.get(req_field)
        if not isinstance(val, str) or not val.strip():
            report.add_error(f"[{char_label}] Missing pronunciation.{req_field}.")

    # Etymology checks
    raw_etym = entry.get("etymology")
    if not isinstance(raw_etym, dict):
        report.add_error(f"[{char_label}] 'etymology' must be an object.")
        etym: Dict[str, Any] = {}
    else:
        etym = raw_etym

    luc_thu = etym.get("luc_thu")
    if luc_thu not in VALID_LUC_THU:
        report.add_error(f"[{char_label}] Invalid etymology.luc_thu: {luc_thu!r}.")

    for req_field in ("luc_thu_label_vi", "original_meaning_vi", "meaning_evolution_vi", "story_vi"):
        val = etym.get(req_field)
        if not isinstance(val, str) or not val.strip():
            report.add_error(f"[{char_label}] Missing etymology.{req_field}.")

    mnemonic = etym.get("mnemonic_vi")
    if mnemonic is not None and not isinstance(mnemonic, str):
        report.add_error(f"[{char_label}] etymology.mnemonic_vi must be string or null.")

    stages = etym.get("evolution_stages")
    if not isinstance(stages, list) or len(stages) != 5:
        report.add_error(f"[{char_label}] etymology.evolution_stages must contain exactly 5 stages.")
    else:
        actual_order = tuple(s.get("stage") for s in stages if isinstance(s, dict))
        if actual_order != STAGE_ORDER:
            report.add_error(
                f"[{char_label}] evolution_stages must follow {STAGE_ORDER}, got {actual_order}."
            )
        for st_idx, st in enumerate(stages):
            if not isinstance(st, dict):
                report.add_error(f"[{char_label}] evolution_stages[{st_idx}] must be an object.")
                continue
            available = st.get("available")
            if not isinstance(available, bool):
                report.add_error(f"[{char_label}] stage {st.get('stage')!r} 'available' must be boolean.")
            else:
                glyph_ref = st.get("glyph_ref")
                if available and (not isinstance(glyph_ref, str) or not glyph_ref.strip()):
                    report.add_error(
                        f"[{char_label}] stage {st.get('stage')!r} has available=true but missing glyph_ref."
                    )
                if not available and glyph_ref is not None:
                    report.add_error(
                        f"[{char_label}] stage {st.get('stage')!r} has available=false so glyph_ref must be null."
                    )
            for st_field in ("label_vi", "dynasty_vi", "note_vi"):
                if not isinstance(st.get(st_field), str) or not st[st_field].strip():
                    report.add_error(f"[{char_label}] stage {st.get('stage')!r} missing {st_field}.")

    sources = etym.get("sources")
    ver_status = etym.get("verification_status")
    if not isinstance(sources, list) or not sources:
        report.add_error(f"[{char_label}] etymology.sources must be a non-empty list.")
    elif not all(isinstance(s, str) and s.strip() for s in sources):
        report.add_error(f"[{char_label}] etymology.sources must contain only non-empty strings.")
    else:
        src_set = set(sources)
        if valid_source_ids is not None:
            unknown = sorted(src_set - valid_source_ids)
            if unknown:
                report.add_error(f"[{char_label}] Unknown etymology source ids: {', '.join(unknown)}.")
        # Rule 02: hanziyuan.net cross-verification invariant
        if "hanziyuan" in src_set and ver_status in {"verified", "cross_checked"}:
            if not (src_set & ACADEMIC_VERIFIERS):
                report.add_error(
                    f"[{char_label}] Rule 02 violation: 'hanziyuan' cannot have verification_status={ver_status!r} "
                    "without cross-verification from 'xiaoxue_sinica' or 'cuhk_multi_function'."
                )

    if ver_status not in {"verified", "cross_checked", "needs_review"}:
        report.add_error(f"[{char_label}] Invalid verification_status: {ver_status!r}.")

    # Structure & Component Pedagogy checks (Rule 03)
    raw_struct = entry.get("structure")
    if not isinstance(raw_struct, dict):
        report.add_error(f"[{char_label}] 'structure' must be an object.")
        struct: Dict[str, Any] = {}
    else:
        struct = raw_struct

    ids_str = struct.get("ids", "")
    parsed_ids = None
    try:
        parsed_ids = parse_ids(ids_str)
    except IDSParseError as exc:
        report.add_error(f"[{char_label}] Invalid structure.ids: {exc}")

    layout_vi = struct.get("layout_vi")
    if not isinstance(layout_vi, str) or not layout_vi.strip():
        report.add_error(f"[{char_label}] Missing structure.layout_vi.")
    elif parsed_ids is not None and layout_vi != parsed_ids.layout_vi:
        report.add_error(
            f"[{char_label}] structure.layout_vi ({layout_vi!r}) disagrees with IDS layout ({parsed_ids.layout_vi!r})."
        )

    raw_radical = struct.get("radical_kangxi")
    if not isinstance(raw_radical, dict):
        report.add_error(f"[{char_label}] structure.radical_kangxi must be an object.")
        radical: Dict[str, Any] = {}
    else:
        radical = raw_radical

    rad_idx = radical.get("index")
    if not _is_strict_int(rad_idx) or not (1 <= rad_idx <= 214):
        report.add_error(f"[{char_label}] radical_kangxi.index must be integer 1..214.")
    for rad_field in ("symbol", "name_vi"):
        if not isinstance(radical.get(rad_field), str) or not radical[rad_field].strip():
            report.add_error(f"[{char_label}] Missing radical_kangxi.{rad_field}.")

    components = struct.get("components")
    if not isinstance(components, list) or not components:
        report.add_error(f"[{char_label}] structure.components must be a non-empty list.")
    else:
        roles: Set[str] = set()
        for c_idx, comp in enumerate(components):
            if not isinstance(comp, dict):
                report.add_error(f"[{char_label}] structure.components[{c_idx}] must be an object.")
                continue
            for c_field in ("symbol", "role_label_vi", "meaning_or_sound_vi"):
                if not isinstance(comp.get(c_field), str) or not comp[c_field].strip():
                    report.add_error(f"[{char_label}] structure.components[{c_idx}] missing {c_field}.")
            role = comp.get("role")
            if role not in VALID_COMPONENT_ROLES:
                report.add_error(f"[{char_label}] Invalid component role: {role!r}.")
            else:
                roles.add(role)
        if luc_thu == "hinh_thanh":
            if "semantic" not in roles or "phonetic" not in roles:
                report.add_error(
                    f"[{char_label}] Rule 03 violation: Hình thanh character MUST have at least one "
                    "'semantic' component and one 'phonetic' component."
                )
            phon_id = struct.get("phonetic_series_id")
            if not isinstance(phon_id, str) or not phon_id.strip():
                report.add_error(
                    f"[{char_label}] Rule 03 violation: Hình thanh character MUST declare 'phonetic_series_id'."
                )

    if not isinstance(struct.get("composition_formula_vi"), str) or not struct["composition_formula_vi"].strip():
        report.add_error(f"[{char_label}] Missing structure.composition_formula_vi.")
    for opt_struct_field in ("formula_short_vi", "composition_method_vi"):
        if opt_struct_field in struct:
            val = struct.get(opt_struct_field)
            if not isinstance(val, str) or not val.strip():
                report.add_error(f"[{char_label}] structure.{opt_struct_field} must be a non-empty string.")

    # Optional rich usage guide validation
    if "usage" in entry:
        raw_usage = entry.get("usage")
        if not isinstance(raw_usage, dict):
            report.add_error(f"[{char_label}] 'usage' must be an object.")
        else:
            for u_field in ("part_of_speech_vi", "usage_notes_vi"):
                u_val = raw_usage.get(u_field)
                if not isinstance(u_val, str) or not u_val.strip():
                    report.add_error(f"[{char_label}] Missing usage.{u_field}.")
            ex_list = raw_usage.get("example_sentences")
            if not isinstance(ex_list, list) or not ex_list:
                report.add_error(f"[{char_label}] usage.example_sentences must be a non-empty list.")
            else:
                for ex_idx, ex in enumerate(ex_list):
                    if not isinstance(ex, dict):
                        report.add_error(f"[{char_label}] usage.example_sentences[{ex_idx}] must be an object.")
                        continue
                    zh_text = ex.get("zh")
                    if not isinstance(zh_text, str) or len(zh_text.strip()) < 2:
                        report.add_error(f"[{char_label}] usage.example_sentences[{ex_idx}].zh must be >= 2 chars.")
                    for ex_field in ("pinyin", "meaning_vi", "grammar_note_vi"):
                        ex_val = ex.get(ex_field)
                        if not isinstance(ex_val, str) or not ex_val.strip():
                            report.add_error(
                                f"[{char_label}] usage.example_sentences[{ex_idx}] missing {ex_field}."
                            )

    compounds = struct.get("compound_words")
    if not isinstance(compounds, list) or not compounds:
        report.add_error(f"[{char_label}] structure.compound_words must contain at least 1 compound word.")
    else:
        for idx, cw in enumerate(compounds):
            if not isinstance(cw, dict):
                report.add_error(f"[{char_label}] compound_words[{idx}] must be an object.")
                continue
            word = cw.get("word")
            if not isinstance(word, str) or len(word) < 2:
                report.add_error(f"[{char_label}] compound_words[{idx}].word must be >= 2 characters.")
            for cw_field in ("pinyin", "han_viet", "meaning_vi", "breakdown_vi"):
                if not isinstance(cw.get(cw_field), str) or not cw[cw_field].strip():
                    report.add_error(f"[{char_label}] compound_words[{idx}] missing {cw_field}.")

    # Writing checks
    raw_writing = entry.get("writing")
    if not isinstance(raw_writing, dict):
        report.add_error(f"[{char_label}] 'writing' must be an object.")
        writing: Dict[str, Any] = {}
    else:
        writing = raw_writing

    strokes = writing.get("stroke_count")
    if not _is_strict_int(strokes) or not (1 <= strokes <= 64):
        report.add_error(f"[{char_label}] writing.stroke_count must be integer 1..64.")
    elif isinstance(components, list) and components:
        declared_indices: List[int] = []
        any_declared = False
        for c_idx, comp in enumerate(components):
            if not isinstance(comp, dict) or "stroke_indices" not in comp:
                continue
            any_declared = True
            si = comp.get("stroke_indices")
            if not isinstance(si, list) or not si:
                report.add_error(
                    f"[{char_label}] structure.components[{c_idx}].stroke_indices must be a non-empty list."
                )
                continue
            for idx_val in si:
                if not _is_strict_int(idx_val) or not (0 <= idx_val < strokes):
                    report.add_error(
                        f"[{char_label}] structure.components[{c_idx}].stroke_indices has out-of-range index {idx_val!r} "
                        f"for stroke_count={strokes}."
                    )
                else:
                    declared_indices.append(idx_val)
        if any_declared and len(declared_indices) > 0:
            if len(declared_indices) != len(set(declared_indices)):
                report.add_error(f"[{char_label}] Duplicate stroke index across structure.components.")
            elif sorted(declared_indices) != list(range(strokes)):
                report.add_error(
                    f"[{char_label}] structure.components stroke_indices {sorted(declared_indices)} do not cover "
                    f"0..{strokes - 1}."
                )
    if not isinstance(writing.get("stroke_order_rules_vi"), str) or not writing["stroke_order_rules_vi"].strip():
        report.add_error(f"[{char_label}] Missing writing.stroke_order_rules_vi.")
    for bool_field in ("hanzi_writer_compatible", "makemeahanzi_source"):
        if not isinstance(writing.get(bool_field), bool):
            report.add_error(f"[{char_label}] writing.{bool_field} must be boolean.")

    return report


def validate_component_entry(
    comp: Dict[str, Any], valid_source_ids: Set[str] | None = None
) -> ValidationReport:
    report = ValidationReport(checked_items=1)
    if not isinstance(comp, dict):
        report.add_error(f"Component entry must be an object, got {type(comp).__name__}.")
        return report

    sym = comp.get("symbol")
    if not isinstance(sym, str) or not sym.strip():
        report.add_error("Component missing valid 'symbol'.")
        sym = "<unknown>"

    variants = comp.get("variants")
    if not isinstance(variants, list) or not all(isinstance(v, str) and v.strip() for v in variants):
        report.add_error(f"[Component {sym}] 'variants' must be a list of non-empty strings.")
    else:
        if sym in variants:
            report.add_error(f"[Component {sym}] 'variants' must not contain its own symbol {sym!r}.")
        if len(variants) != len(set(variants)):
            report.add_error(f"[Component {sym}] 'variants' contains duplicate entries.")

    for req in ("name_vi", "core_meaning_vi", "origin_image_vi"):
        if not isinstance(comp.get(req), str) or not comp[req].strip():
            report.add_error(f"[Component {sym}] Missing {req}.")

    is_rad = comp.get("is_kangxi_radical")
    rad_idx = comp.get("kangxi_radical_index")
    if not isinstance(is_rad, bool):
        report.add_error(f"[Component {sym}] 'is_kangxi_radical' must be boolean.")
    elif is_rad:
        if not _is_strict_int(rad_idx) or not (1 <= rad_idx <= 214):
            report.add_error(
                f"[Component {sym}] is_kangxi_radical=true requires kangxi_radical_index 1..214."
            )
    else:
        if rad_idx is not None:
            report.add_error(
                f"[Component {sym}] is_kangxi_radical=false requires kangxi_radical_index=null."
            )

    rank = comp.get("dong_chinese_rank")
    if rank is not None and (not _is_strict_int(rank) or rank < 1):
        report.add_error(f"[Component {sym}] 'dong_chinese_rank' must be integer >= 1 or null.")

    category = comp.get("category")
    if category is not None and (
        not isinstance(category, str) or category not in VALID_COMPONENT_CATEGORIES
    ):
        report.add_error(f"[Component {sym}] Invalid category: {category!r}.")

    roles = comp.get("primary_roles")
    if (
        not isinstance(roles, list)
        or not roles
        or not all(isinstance(r, str) for r in roles)
        or not set(roles).issubset({"semantic", "phonetic", "iconic"})
    ):
        report.add_error(f"[Component {sym}] Invalid primary_roles: {roles!r}.")

    example_chars = comp.get("example_chars")
    if not isinstance(example_chars, list) or not example_chars or not all(
        isinstance(ch, str) and len(ch.strip()) == 1 for ch in example_chars
    ):
        report.add_error(
            f"[Component {sym}] 'example_chars' must be a non-empty list of single-character strings."
        )
    elif len(example_chars) != len(set(example_chars)):
        report.add_error(f"[Component {sym}] 'example_chars' contains duplicate characters.")

    sources = comp.get("sources")
    if not isinstance(sources, list) or not sources:
        report.add_error(f"[Component {sym}] 'sources' must be non-empty.")
    elif not all(isinstance(s, str) and s.strip() for s in sources):
        report.add_error(f"[Component {sym}] 'sources' must contain only non-empty strings.")
    elif valid_source_ids is not None:
        unknown = sorted(set(sources) - valid_source_ids)
        if unknown:
            report.add_error(f"[Component {sym}] Unknown source ids: {', '.join(unknown)}.")

    return report


_STAGE_RANK: Dict[str, int] = {
    "stage_1": 1,
    "stage_2": 2,
    "stage_3": 3,
    "stage_4": 4,
}


def _validate_dag_prerequisites(entries: List[Any], report: ValidationReport) -> None:
    """Verify DAG prerequisites exist, respect forward stage order, and contain no cycles."""
    by_char: Dict[str, Dict[str, Any]] = {}
    graph: Dict[str, List[str]] = {}
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        ch = entry.get("char")
        if isinstance(ch, str):
            by_char[ch] = entry
            graph[ch] = []

    for ch, entry in by_char.items():
        ls = entry.get("learning_stage")
        if not isinstance(ls, dict) or not isinstance(ls.get("prerequisites"), list):
            continue
        my_stage_id = ls.get("stage_id")
        my_rank = _STAGE_RANK.get(my_stage_id) if isinstance(my_stage_id, str) else None
        my_day = ls.get("day") if _is_strict_int(ls.get("day")) else None
        for prereq in ls["prerequisites"]:
            if not isinstance(prereq, str) or prereq not in by_char:
                report.add_error(
                    f"[{ch}] learning_stage.prerequisites references missing character: {prereq!r}"
                )
            elif prereq == ch:
                report.add_error(f"[{ch}] learning_stage.prerequisites cannot reference itself.")
            else:
                graph[ch].append(prereq)
                p_ls = by_char[prereq].get("learning_stage")
                p_stage_id = p_ls.get("stage_id") if isinstance(p_ls, dict) else None
                p_rank = _STAGE_RANK.get(p_stage_id) if isinstance(p_stage_id, str) else None
                p_day = p_ls.get("day") if isinstance(p_ls, dict) and _is_strict_int(p_ls.get("day")) else None
                if my_rank is not None and p_rank is not None and p_rank > my_rank:
                    report.add_error(
                        f"[{ch}] learning_stage.prerequisites lists later-stage character {prereq!r} "
                        f"({p_stage_id} > {my_stage_id})."
                    )
                if my_day is not None and p_day is not None and p_day > my_day:
                    report.add_error(
                        f"[{ch}] learning_stage.prerequisites lists later-day character {prereq!r} "
                        f"(day {p_day} > day {my_day})."
                    )

    # 3-color DFS cycle detection (0=unvisited, 1=visiting, 2=done)
    color: Dict[str, int] = {ch: 0 for ch in graph}
    reported_cycles: Set[str] = set()

    def _dfs(node: str, trail: List[str]) -> None:
        color[node] = 1
        for dep in graph[node]:
            if color[dep] == 1:
                cycle_start = trail.index(dep) if dep in trail else 0
                cycle_sig = " -> ".join(trail[cycle_start:] + [dep])
                if cycle_sig not in reported_cycles:
                    reported_cycles.add(cycle_sig)
                    report.add_error(f"Cyclic DAG prerequisite detected: {cycle_sig}")
            elif color[dep] == 0:
                _dfs(dep, trail + [dep])
        color[node] = 2

    for ch in graph:
        if color[ch] == 0:
            _dfs(ch, [ch])


def _validate_components_collection(
    comps: Any,
    valid_source_ids: Set[str] | None,
    source_label: str,
    report: ValidationReport,
) -> None:
    """Validate a component library list including duplicate symbol and cross-variant collisions."""
    if not isinstance(comps, list) or not comps:
        report.add_error(f"{source_label} must contain a non-empty 'components' list.")
        return

    seen_syms: Set[str] = set()
    seen_variants: Dict[str, str] = {}
    for comp in comps:
        sym = comp.get("symbol") if isinstance(comp, dict) else None
        if isinstance(sym, str):
            if sym in seen_syms:
                report.add_error(f"Duplicate component in {source_label}: {sym}")
            seen_syms.add(sym)
        report.merge(validate_component_entry(comp, valid_source_ids))

    for comp in comps:
        if not isinstance(comp, dict):
            continue
        sym = comp.get("symbol")
        variants = comp.get("variants")
        if not isinstance(sym, str) or not isinstance(variants, list):
            continue
        for var in variants:
            if not isinstance(var, str) or not var.strip():
                continue
            if var in seen_syms and var != sym:
                report.add_error(
                    f"Component variant collision in {source_label}: variant {var!r} of {sym!r} "
                    "matches another component symbol."
                )
            if var in seen_variants and seen_variants[var] != sym:
                report.add_error(
                    f"Duplicate component variant {var!r} in {source_label} shared by "
                    f"{seen_variants[var]!r} and {sym!r}."
                )
            seen_variants[var] = sym


def validate_samples(root: Path) -> ValidationReport:
    report = ValidationReport()
    registry_path = root / "sources" / "sources_registry.json"
    reg_report = validate_sources_registry(registry_path)
    if not reg_report.ok:
        report.merge(reg_report)
        return report

    registry_data = json.loads(_read_utf8_text(registry_path))
    valid_source_ids = {s["id"] for s in registry_data["sources"]}

    hanzi_path = root / "data" / "samples" / "gold_hanzi_samples.json"
    comp_path = root / "data" / "samples" / "gold_components_samples.json"

    for json_path in (hanzi_path, comp_path):
        if not json_path.exists():
            report.add_error(f"Missing sample dataset: {json_path}")
            continue
        size = json_path.stat().st_size
        if size > MAX_PUBLIC_JSON_BYTES:
            report.add_error(
                f"JSON file exceeds 400 KB limit ({size} bytes): {json_path}"
            )

    if hanzi_path.exists():
        hanzi_data = json.loads(_read_utf8_text(hanzi_path))
        entries = hanzi_data.get("entries")
        if not isinstance(entries, list) or not entries:
            report.add_error("gold_hanzi_samples.json must contain a non-empty 'entries' list.")
        else:
            seen_chars: Set[str] = set()
            for entry in entries:
                ch = entry.get("char") if isinstance(entry, dict) else None
                if isinstance(ch, str):
                    if ch in seen_chars:
                        report.add_error(f"Duplicate character in gold_hanzi_samples.json: {ch}")
                    seen_chars.add(ch)
                report.merge(validate_hanzi_entry(entry, valid_source_ids))

            _validate_dag_prerequisites(entries, report)

    if comp_path.exists():
        comp_data = json.loads(_read_utf8_text(comp_path))
        _validate_components_collection(
            comp_data.get("components"),
            valid_source_ids,
            "gold_components_samples.json",
            report,
        )

    return report


REQUIRED_DESIGN_SECTIONS: Tuple[str, ...] = (
    "## 1. Visual Theme & Atmosphere",
    "## 2. Color Palette & Roles",
    "## 3. Typography Rules",
    "## 4. Component Stylings",
    "## 5. Layout Principles",
    "## 6. Design System Notes for Stitch Generation",
)


def validate_release_artifacts(root: Path) -> ValidationReport:
    """Validate Stitch design artifacts, Vercel deployment config, and app/public/data bundle."""
    report = ValidationReport()

    # 1. Stitch design documentation (DESIGN.md, SITE.md, docs/UX_PEDAGOGY.md)
    design_md = root / "DESIGN.md"
    report.checked_items += 1
    if not design_md.exists():
        report.add_error("Missing Stitch design system file: DESIGN.md")
    else:
        try:
            text = _read_utf8_text(design_md)
            for heading in REQUIRED_DESIGN_SECTIONS:
                if heading not in text:
                    report.add_error(f"DESIGN.md missing required Stitch section: {heading}")
            if not re.search(r"#[0-9A-Fa-f]{6}\b", text):
                report.add_error("DESIGN.md must specify canonical hex color tokens (e.g. #FAF6EE).")
        except Exception as exc:
            report.add_error(str(exc))

    for rel in ("SITE.md", "docs/UX_PEDAGOGY.md"):
        target = root / rel
        report.checked_items += 1
        if not target.exists():
            report.add_error(f"Missing UX/architecture artifact: {rel}")
        else:
            try:
                _read_utf8_text(target)
            except Exception as exc:
                report.add_error(str(exc))

    # 2. Stitch Canvas manifest & downloaded references
    stitch_manifest = root / "design" / "stitch" / "manifest.json"
    report.checked_items += 1
    if not stitch_manifest.exists():
        report.add_error("Missing Stitch manifest: design/stitch/manifest.json")
    else:
        try:
            sm = json.loads(_read_utf8_text(stitch_manifest))
            if not isinstance(sm, dict) or not sm.get("project_id"):
                report.add_error("design/stitch/manifest.json missing valid 'project_id'.")
            screens = sm.get("screens") if isinstance(sm, dict) else None
            if not isinstance(screens, list) or not screens:
                report.add_error("design/stitch/manifest.json must list at least 1 generated Stitch screen.")
            else:
                for idx, sc in enumerate(screens):
                    if not isinstance(sc, dict):
                        report.add_error(f"design/stitch/manifest.json screens[{idx}] must be an object.")
                        continue
                    for key in ("local_html", "local_png"):
                        rel_asset = sc.get(key)
                        asset_path = (root / rel_asset) if isinstance(rel_asset, str) else None
                        if asset_path is None or not asset_path.exists():
                            report.add_error(
                                f"Stitch screen[{idx}] missing referenced asset '{key}': {rel_asset!r}"
                            )
                        elif asset_path.stat().st_size == 0:
                            report.add_error(
                                f"Stitch screen[{idx}] referenced asset '{key}' is empty (0 bytes): {rel_asset!r}"
                            )
        except Exception as exc:
            report.add_error(f"Failed to parse design/stitch/manifest.json: {exc}")

    # 3. Vercel configuration (vercel.json)
    vercel_path = root / "vercel.json"
    report.checked_items += 1
    if not vercel_path.exists():
        report.add_error("Missing Vercel deployment config: vercel.json")
    else:
        try:
            vc = json.loads(_read_utf8_text(vercel_path))
            if not isinstance(vc, dict):
                report.add_error("vercel.json root must be a JSON object.")
            else:
                if "rootDirectory" in vc:
                    report.add_error(
                        "vercel.json must not define unsupported 'rootDirectory' key; configure buildCommand/outputDirectory or Vercel Project Settings."
                    )
                for req_key in ("buildCommand", "outputDirectory", "rewrites", "headers"):
                    if not vc.get(req_key):
                        report.add_error(f"vercel.json missing required key: {req_key}")

                rewrites = vc.get("rewrites")
                if isinstance(rewrites, list):
                    has_spa_rewrite = any(
                        isinstance(rw, dict) and rw.get("destination") == "/index.html"
                        for rw in rewrites
                    )
                    if not has_spa_rewrite:
                        report.add_error(
                            "vercel.json 'rewrites' must include an SPA fallback destination '/index.html'."
                        )

                headers = vc.get("headers")
                if isinstance(headers, list):
                    declared_header_keys: Set[str] = set()
                    has_data_cache = False
                    for rule in headers:
                        if not isinstance(rule, dict):
                            continue
                        src_pat = str(rule.get("source", ""))
                        for hdr in rule.get("headers", []) if isinstance(rule.get("headers"), list) else []:
                            if not isinstance(hdr, dict):
                                continue
                            hkey = hdr.get("key")
                            if isinstance(hkey, str):
                                declared_header_keys.add(hkey.lower())
                                if "/data/" in src_pat and hkey.lower() == "cache-control":
                                    has_data_cache = True
                    for req_hdr in ("x-content-type-options", "x-frame-options", "referrer-policy"):
                        if req_hdr not in declared_header_keys:
                            report.add_error(
                                f"vercel.json missing required security header '{req_hdr}' (Rule 05)."
                            )
                    if not has_data_cache:
                        report.add_error(
                            "vercel.json missing Cache-Control header rule for '/data/' JSON chunks (Rule 05)."
                        )
        except Exception as exc:
            report.add_error(f"Invalid vercel.json: {exc}")

    # 4. App package.json checks
    pkg_path = root / "app" / "package.json"
    report.checked_items += 1
    if not pkg_path.exists():
        report.add_error("Missing web app manifest: app/package.json")
    else:
        try:
            pkg = json.loads(_read_utf8_text(pkg_path))
            deps = pkg.get("dependencies") if isinstance(pkg, dict) else None
            scripts = pkg.get("scripts") if isinstance(pkg, dict) else None
            if not isinstance(deps, dict) or "hanzi-writer" not in deps:
                report.add_error("app/package.json must declare 'hanzi-writer' dependency.")
            for script_name in ("typecheck", "lint", "test", "build"):
                if not isinstance(scripts, dict) or not scripts.get(script_name):
                    report.add_error(f"app/package.json missing required QA script: {script_name}")
        except Exception as exc:
            report.add_error(f"Invalid app/package.json: {exc}")

    # 5. Public JSON bundle size <= 400 KB, NFC encoding, zero raw/normalized leak, and local stroke data
    public_dir = root / "app" / "public"
    if (public_dir / "raw").exists() or (public_dir / "data" / "raw").exists():
        report.add_error("Rule 04 violation: raw crawl directory leaked into app/public/.")
    if (public_dir / "normalized").exists() or (public_dir / "data" / "normalized").exists():
        report.add_error("Rule 05 violation: normalized data directory leaked into app/public/.")

    public_data_dir = public_dir / "data"
    report.checked_items += 1
    if not public_data_dir.exists():
        report.add_error("Missing app public data directory: app/public/data/")
        return report

    for req_data in ("hanzi_chunk_01.json", "components_core.json", "sources_attribution.json"):
        if not (public_data_dir / req_data).exists():
            report.add_error(f"Missing required app dataset: app/public/data/{req_data}")

    for json_file in sorted(public_data_dir.rglob("*.json")):
        report.checked_items += 1
        size = json_file.stat().st_size
        if size > MAX_PUBLIC_JSON_BYTES:
            report.add_error(
                f"Public JSON exceeds 400 KB limit ({size} bytes): {json_file.relative_to(root)}"
            )
        try:
            json.loads(_read_utf8_text(json_file))
        except Exception as exc:
            report.add_error(f"Invalid UTF-8 NFC JSON in {json_file.relative_to(root)}: {exc}")

    # Verify hanzi chunk entries (single or multi-chunk), manifest, component entries, 12-source attribution, and matching local stroke JSONs
    hanzi_chunks = sorted(public_data_dir.glob("hanzi_chunk_*.json"))
    manifest_path = public_data_dir / "hanzi_manifest.json"
    comp_chunk = public_data_dir / "components_core.json"
    sources_chunk = public_data_dir / "sources_attribution.json"
    registry_path = root / "sources" / "sources_registry.json"
    valid_source_ids: Set[str] | None = None
    if registry_path.exists():
        try:
            valid_source_ids = {
                s["id"] for s in json.loads(_read_utf8_text(registry_path)).get("sources", [])
            }
        except Exception:
            valid_source_ids = None

    all_entries: List[Any] = []
    seen_release_chars: Set[str] = set()
    for chunk_file in hanzi_chunks:
        try:
            chunk_entries = json.loads(_read_utf8_text(chunk_file)).get("entries", [])
            if not isinstance(chunk_entries, list) or not chunk_entries:
                report.add_error(f"{chunk_file.relative_to(root)} must contain non-empty 'entries'.")
                continue
            for entry in chunk_entries:
                all_entries.append(entry)
                report.merge(validate_hanzi_entry(entry, valid_source_ids))
                ch = entry.get("char") if isinstance(entry, dict) else None
                if manifest_path.exists() and isinstance(entry, dict):
                    comps_rel = entry.get("structure", {}).get("components")
                    if isinstance(comps_rel, list) and any(
                        not isinstance(c, dict) or not c.get("stroke_indices")
                        for c in comps_rel
                    ):
                        report.add_error(
                            f"Release entry '{ch}' is missing stroke_indices on one or more structure.components."
                        )
                if isinstance(ch, str):
                    if ch in seen_release_chars:
                        report.add_error(f"Duplicate character across app/public/data chunks: {ch}")
                    seen_release_chars.add(ch)
                expected_strokes = (
                    entry.get("writing", {}).get("stroke_count")
                    if isinstance(entry, dict) and isinstance(entry.get("writing"), dict)
                    else None
                )
                if isinstance(ch, str) and len(ch) == 1:
                    stroke_file = public_data_dir / "strokes" / f"{ch}.json"
                    report.checked_items += 1
                    if not stroke_file.exists():
                        report.add_error(
                            f"Missing local Hanzi Writer stroke JSON for '{ch}': app/public/data/strokes/{ch}.json"
                        )
                    else:
                        try:
                            stroke_payload = json.loads(_read_utf8_text(stroke_file))
                            strokes_list = stroke_payload.get("strokes")
                            medians_list = stroke_payload.get("medians")
                            if (
                                not isinstance(strokes_list, list)
                                or not isinstance(medians_list, list)
                                or not strokes_list
                                or len(strokes_list) != len(medians_list)
                            ):
                                report.add_error(
                                    f"Invalid stroke JSON structure for '{ch}': strokes/medians mismatch."
                                )
                            elif _is_strict_int(expected_strokes) and len(strokes_list) != expected_strokes:
                                report.add_error(
                                    f"Stroke count mismatch for '{ch}': entry declares {expected_strokes}, "
                                    f"stroke JSON has {len(strokes_list)}."
                                )
                        except Exception as exc:
                            report.add_error(f"Failed validating stroke JSON for '{ch}': {exc}")
        except Exception as exc:
            report.add_error(f"Failed validating {chunk_file.relative_to(root)}: {exc}")

    if all_entries:
        _validate_dag_prerequisites(all_entries, report)

    if manifest_path.exists():
        try:
            manifest_data = json.loads(_read_utf8_text(manifest_path))
            declared_chunks = manifest_data.get("chunks", [])
            actual_chunk_names = [f"/data/{p.name}" for p in hanzi_chunks]
            if not isinstance(declared_chunks, list) or declared_chunks != actual_chunk_names:
                report.add_error(
                    f"hanzi_manifest.json chunks {declared_chunks!r} disagree with actual files {actual_chunk_names!r}."
                )
            total_decl = manifest_data.get("total_characters")
            if not _is_strict_int(total_decl) or total_decl != len(all_entries):
                report.add_error(
                    f"hanzi_manifest.json total_characters ({total_decl!r}) != actual loaded entries ({len(all_entries)})."
                )
            days_list = manifest_data.get("days", [])
            if not isinstance(days_list, list) or len(days_list) != 30:
                report.add_error("hanzi_manifest.json must declare exactly 30 curriculum days.")
            else:
                day_nums = [d.get("day") for d in days_list if isinstance(d, dict)]
                if day_nums != list(range(1, 31)):
                    report.add_error(f"hanzi_manifest.json days must cover 1..30 sequentially, got {day_nums!r}.")
                manifest_chars: List[str] = []
                for d in days_list:
                    if not isinstance(d, dict):
                        continue
                    d_chars = d.get("chars", [])
                    if not isinstance(d_chars, list) or not d_chars:
                        report.add_error(f"hanzi_manifest.json day {d.get('day')} missing non-empty 'chars'.")
                        continue
                    for ch in d_chars:
                        if ch not in seen_release_chars:
                            report.add_error(f"hanzi_manifest.json day {d.get('day')} references missing char {ch!r}.")
                        manifest_chars.append(ch)
                if len(manifest_chars) != len(set(manifest_chars)):
                    report.add_error("hanzi_manifest.json contains duplicate characters across days.")
                if set(manifest_chars) != seen_release_chars:
                    report.add_error("hanzi_manifest.json day characters do not exactly match exported chunks.")
        except Exception as exc:
            report.add_error(f"Failed validating app/public/data/hanzi_manifest.json: {exc}")

    if comp_chunk.exists():
        try:
            comps = json.loads(_read_utf8_text(comp_chunk)).get("components")
            _validate_components_collection(
                comps,
                valid_source_ids,
                "app/public/data/components_core.json",
                report,
            )
        except Exception as exc:
            report.add_error(f"Failed validating app/public/data/components_core.json: {exc}")

    if sources_chunk.exists():
        try:
            attr_sources = json.loads(_read_utf8_text(sources_chunk)).get("sources", [])
            attr_ids = {s.get("id") for s in attr_sources if isinstance(s, dict) and isinstance(s.get("id"), str)}
            missing_attr = sorted(EXPECTED_SOURCE_IDS - attr_ids)
            if missing_attr:
                report.add_error(
                    f"app/public/data/sources_attribution.json missing required source attributions: {', '.join(missing_attr)}"
                )
        except Exception as exc:
            report.add_error(f"Failed validating app/public/data/sources_attribution.json: {exc}")

    boost_manifest_path = public_data_dir / "boost_manifest.json"
    if boost_manifest_path.exists():
        try:
            bm = json.loads(_read_utf8_text(boost_manifest_path))
            b_chunks = bm.get("vocab_chunks", [])
            seen_boost_chars: Set[str] = set()
            if not isinstance(b_chunks, list) or not b_chunks:
                report.add_error("boost_manifest.json must declare non-empty 'vocab_chunks'.")
            else:
                for rel_url in b_chunks:
                    cname = Path(str(rel_url)).name
                    cpath = public_data_dir / cname
                    if not cpath.exists():
                        report.add_error(f"boost_manifest.json references missing chunk: {cname}")
                        continue
                    b_entries = json.loads(_read_utf8_text(cpath)).get("entries", [])
                    for be in b_entries:
                        bch = be.get("char") if isinstance(be, dict) else None
                        if not isinstance(bch, str) or len(bch) != 1:
                            report.add_error(f"Invalid boost char entry in {cname}: {bch!r}")
                            continue
                        if bch in seen_release_chars:
                            report.add_error(f"Boost char {bch!r} duplicates core curriculum character.")
                        if bch in seen_boost_chars:
                            report.add_error(f"Duplicate boost char across chunks: {bch!r}")
                        seen_boost_chars.add(bch)
                        b_comps = be.get("compounds", [])
                        if not isinstance(b_comps, list) or not b_comps:
                            report.add_error(f"Boost char {bch!r} missing non-empty 'compounds'.")
                        else:
                            for bc in b_comps:
                                bw = bc.get("word") if isinstance(bc, dict) else None
                                if not isinstance(bw, str) or len(bw) < 2 or bch not in bw:
                                    report.add_error(
                                        f"Boost char {bch!r} compound {bw!r} must contain {bch!r} and have len >= 2."
                                    )
                        b_ex = be.get("example")
                        b_ex_zh = b_ex.get("zh") if isinstance(b_ex, dict) else None
                        if not isinstance(b_ex_zh, str) or bch not in b_ex_zh:
                            report.add_error(f"Boost char {bch!r} example.zh must contain {bch!r}.")
                        b_stroke_file = public_data_dir / "strokes" / f"{bch}.json"
                        if not b_stroke_file.exists():
                            report.add_error(f"Missing local stroke JSON for boost char {bch!r}.")
                        else:
                            bs_payload = json.loads(_read_utf8_text(b_stroke_file))
                            b_sc = be.get("stroke_count")
                            if _is_strict_int(b_sc) and len(bs_payload.get("strokes", [])) != b_sc:
                                report.add_error(
                                    f"Boost stroke count mismatch for {bch!r}: declared {b_sc}, "
                                    f"stroke JSON has {len(bs_payload.get('strokes', []))}."
                                )

                b_decl = bm.get("boost_characters")
                if not _is_strict_int(b_decl) or b_decl != len(seen_boost_chars):
                    report.add_error(
                        f"boost_manifest.json boost_characters ({b_decl!r}) != actual ({len(seen_boost_chars)})."
                    )
                combined_decl = bm.get("combined_live_characters")
                expected_combined = len(seen_release_chars) + len(seen_boost_chars)
                if not _is_strict_int(combined_decl) or combined_decl != expected_combined:
                    report.add_error(
                        f"boost_manifest.json combined_live_characters ({combined_decl!r}) != expected ({expected_combined})."
                    )
                topics_list = bm.get("topics", [])
                if not isinstance(topics_list, list) or not topics_list:
                    report.add_error("boost_manifest.json must declare non-empty 'topics'.")
                else:
                    topic_chars: List[str] = []
                    for topic in topics_list:
                        if not isinstance(topic, dict):
                            continue
                        tchars = topic.get("chars", [])
                        if not isinstance(tchars, list) or not tchars:
                            report.add_error(f"boost_manifest.json topic {topic.get('id')!r} missing non-empty 'chars'.")
                            continue
                        topic_chars.extend(c for c in tchars if isinstance(c, str))
                    if len(topic_chars) != len(set(topic_chars)):
                        report.add_error("boost_manifest.json contains duplicate characters across topics.")
                    if set(topic_chars) != seen_boost_chars:
                        report.add_error("boost_manifest.json topic characters do not exactly match exported boost chunks.")

            sb_path = public_data_dir / "sentence_builder.json"
            if not sb_path.exists():
                report.add_error("boost_manifest.json present but missing app/public/data/sentence_builder.json.")
            else:
                sb_data = json.loads(_read_utf8_text(sb_path))
                if not isinstance(sb_data.get("formulas"), list) or not sb_data["formulas"]:
                    report.add_error("sentence_builder.json must contain non-empty 'formulas'.")
                sb_cjk_chars: Set[str] = set()
                for formula in sb_data.get("formulas", []):
                    for slot in formula.get("slots", []) if isinstance(formula, dict) else []:
                        for opt in slot.get("options", []) if isinstance(slot, dict) else []:
                            for ch_val in str(opt.get("zh", "")) if isinstance(opt, dict) else "":
                                if "\u4e00" <= ch_val <= "\u9fff":
                                    sb_cjk_chars.add(ch_val)
                for drill in sb_data.get("scramble_drills", []):
                    tokens = drill.get("tokens", []) if isinstance(drill, dict) else []
                    shuffled = drill.get("shuffled", []) if isinstance(drill, dict) else []
                    target_zh = drill.get("target_zh") if isinstance(drill, dict) else None
                    if "".join(tokens) != target_zh:
                        report.add_error(f"Scramble drill {drill.get('id')} tokens do not match target_zh.")
                    if sorted(tokens) != sorted(shuffled):
                        report.add_error(f"Scramble drill {drill.get('id')} shuffled tokens mismatch.")
                    if tokens == shuffled:
                        report.add_error(f"Scramble drill {drill.get('id')} shuffled tokens equal answer.")
                    for ch_val in str(target_zh or ""):
                        if "\u4e00" <= ch_val <= "\u9fff":
                            sb_cjk_chars.add(ch_val)
                for sc in sb_data.get("scenarios", []):
                    for ph in sc.get("phrases", []) if isinstance(sc, dict) else []:
                        for ch_val in str(ph.get("zh", "")) if isinstance(ph, dict) else "":
                            if "\u4e00" <= ch_val <= "\u9fff":
                                sb_cjk_chars.add(ch_val)
                for sb_ch in sorted(sb_cjk_chars):
                    if not (public_data_dir / "strokes" / f"{sb_ch}.json").exists():
                        report.add_error(
                            f"Missing local stroke JSON for sentence_builder CJK char {sb_ch!r}."
                        )
        except Exception as exc:
            report.add_error(f"Failed validating boost dataset: {exc}")

    # 5b. Wave 3 (+600) & Wave 4 (+1,300) full roadmap expansion validation (total 2,500 chars)
    exp_manifest_path = public_data_dir / "expansion_manifest.json"
    if exp_manifest_path.exists():
        report.checked_items += 1
        try:
            em = json.loads(_read_utf8_text(exp_manifest_path))
            waves = em.get("waves", [])
            if not isinstance(waves, list) or len(waves) < 2:
                report.add_error("expansion_manifest.json must declare Wave 3 and Wave 4 in 'waves'.")
            else:
                existing_wave12 = set(seen_release_chars)
                if boost_manifest_path.exists():
                    bm_tmp = json.loads(_read_utf8_text(boost_manifest_path))
                    for t in bm_tmp.get("topics", []):
                        if isinstance(t, dict):
                            existing_wave12.update(c for c in t.get("chars", []) if isinstance(c, str))
                seen_exp_chars: Set[str] = set()
                for wave_obj in waves:
                    if not isinstance(wave_obj, dict):
                        report.add_error("expansion_manifest.json wave entry must be an object.")
                        continue
                    w_num = wave_obj.get("wave")
                    w_chunks = wave_obj.get("chunks", [])
                    w_chars: Set[str] = set()
                    for rel_url in w_chunks:
                        cname = Path(str(rel_url)).name
                        cpath = public_data_dir / cname
                        if not cpath.exists():
                            report.add_error(f"expansion_manifest.json wave {w_num} missing chunk: {cname}")
                            continue
                        w_entries = json.loads(_read_utf8_text(cpath)).get("entries", [])
                        for we in w_entries:
                            wch = we.get("char") if isinstance(we, dict) else None
                            if not isinstance(wch, str) or len(wch) != 1:
                                report.add_error(f"Invalid expansion char in {cname}: {wch!r}")
                                continue
                            if wch in existing_wave12:
                                report.add_error(f"Expansion char {wch!r} duplicates Wave 1/2 character.")
                            if wch in seen_exp_chars:
                                report.add_error(f"Duplicate expansion char across Wave 3/4: {wch!r}")
                            seen_exp_chars.add(wch)
                            w_chars.add(wch)
                            hv = we.get("han_viet")
                            if not isinstance(hv, str) or not hv.strip() or "[" in hv:
                                report.add_error(f"Expansion char {wch!r} has invalid han_viet: {hv!r}")
                            mv = we.get("meaning_vi")
                            if not isinstance(mv, str) or not mv.strip():
                                report.add_error(f"Expansion char {wch!r} missing meaning_vi.")
                            elif re.search(
                                r"(?:biến thể của|biến thể cũ của|\bpr\.|\[[^\]]+\]|máy phân loại|bộ phân loại|trình phân loại)",
                                mv,
                                re.I,
                            ):
                                report.add_error(
                                    f"Expansion char {wch!r} has uncleaned dictionary/MT artifact in meaning_vi: {mv!r}"
                                )
                            for cw in we.get("compounds", []) if isinstance(we.get("compounds"), list) else []:
                                cmv = cw.get("meaning_vi") if isinstance(cw, dict) else None
                                if isinstance(cmv, str) and re.search(
                                    r"(?:biến thể của|biến thể cũ của|\bpr\.|\[[^\]]+\]|máy phân loại|bộ phân loại)",
                                    cmv,
                                    re.I,
                                ):
                                    report.add_error(
                                        f"Expansion compound {cw.get('word')!r} (char {wch!r}) has uncleaned artifact: {cmv!r}"
                                    )
                            w_stroke_file = public_data_dir / "strokes" / f"{wch}.json"
                            if not w_stroke_file.exists():
                                report.add_error(f"Missing local stroke JSON for expansion char {wch!r}.")
                            else:
                                ws_payload = json.loads(_read_utf8_text(w_stroke_file))
                                w_sc = we.get("stroke_count")
                                if _is_strict_int(w_sc) and len(ws_payload.get("strokes", [])) != w_sc:
                                    report.add_error(
                                        f"Expansion stroke count mismatch for {wch!r}: declared {w_sc}, "
                                        f"stroke JSON has {len(ws_payload.get('strokes', []))}."
                                    )
                    if wave_obj.get("char_count") != len(w_chars):
                        report.add_error(
                            f"expansion_manifest.json wave {w_num} char_count ({wave_obj.get('char_count')!r}) "
                            f"!= actual ({len(w_chars)})."
                        )
                    t_chars_list: List[str] = []
                    for t_obj in wave_obj.get("topics", []):
                        if isinstance(t_obj, dict):
                            t_chars_list.extend(c for c in t_obj.get("chars", []) if isinstance(c, str))
                    if len(t_chars_list) != len(set(t_chars_list)) or set(t_chars_list) != w_chars:
                        report.add_error(
                            f"expansion_manifest.json wave {w_num} topic chars do not match exported chunks."
                        )

                total_roadmap_decl = em.get("total_roadmap_characters")
                expected_total = len(existing_wave12) + len(seen_exp_chars)
                if not _is_strict_int(total_roadmap_decl) or total_roadmap_decl != expected_total:
                    report.add_error(
                        f"expansion_manifest.json total_roadmap_characters ({total_roadmap_decl!r}) "
                        f"!= expected ({expected_total})."
                    )

            ep_rel = em.get("practice_data")
            if isinstance(ep_rel, str) and ep_rel.strip():
                ep_path = public_data_dir / Path(ep_rel).name
                if not ep_path.exists():
                    report.add_error(f"Missing expansion practice dataset: {ep_path.name}")
                else:
                    ep_data = json.loads(_read_utf8_text(ep_path))
                    ep_cjk: Set[str] = set()
                    for formula in ep_data.get("formulas", []):
                        for sl in formula.get("slots", []) if isinstance(formula, dict) else []:
                            for opt in sl.get("options", []) if isinstance(sl, dict) else []:
                                for ch_val in str(opt.get("zh", "")) if isinstance(opt, dict) else "":
                                    if "\u4e00" <= ch_val <= "\u9fff":
                                        ep_cjk.add(ch_val)
                    for drill in ep_data.get("scramble_drills", []):
                        tokens = drill.get("tokens", []) if isinstance(drill, dict) else []
                        shuffled = drill.get("shuffled", []) if isinstance(drill, dict) else []
                        target_zh = drill.get("target_zh") if isinstance(drill, dict) else None
                        if "".join(tokens) != target_zh:
                            report.add_error(f"Expansion drill {drill.get('id')} tokens != target_zh.")
                        if sorted(tokens) != sorted(shuffled) or tokens == shuffled:
                            report.add_error(f"Expansion drill {drill.get('id')} invalid shuffled tokens.")
                        for ch_val in str(target_zh or ""):
                            if "\u4e00" <= ch_val <= "\u9fff":
                                ep_cjk.add(ch_val)
                    for sc in ep_data.get("scenarios", []):
                        for ph in sc.get("phrases", []) if isinstance(sc, dict) else []:
                            for ch_val in str(ph.get("zh", "")) if isinstance(ph, dict) else "":
                                if "\u4e00" <= ch_val <= "\u9fff":
                                    ep_cjk.add(ch_val)
                    for ep_ch in sorted(ep_cjk):
                        if not (public_data_dir / "strokes" / f"{ep_ch}.json").exists():
                            report.add_error(
                                f"Missing local stroke JSON for expansion_practice CJK char {ep_ch!r}."
                            )
        except Exception as exc:
            report.add_error(f"Failed validating expansion Wave 3/4 dataset: {exc}")

    # 6. Mandarin audio manifest & text-only Vietnamese audio governance
    vi_audio_dir = public_dir / "audio" / "vi"
    if vi_audio_dir.exists():
        report.add_error("Heavy Vietnamese audio directory app/public/audio/vi/ must not exist (text-only Vietnamese).")

    audio_manifest_path = public_data_dir / "audio_manifest.json"
    if audio_manifest_path.exists():
        report.checked_items += 1
        try:
            am_data = json.loads(_read_utf8_text(audio_manifest_path))
            vi_map = am_data.get("vi")
            zh_map = am_data.get("zh")
            if vi_map != {}:
                report.add_error("audio_manifest.json 'vi' map must stay empty ({}, 0 Vietnamese MP3 clips).")
            if not isinstance(zh_map, dict) or not zh_map:
                report.add_error("audio_manifest.json must contain a non-empty 'zh' map.")
            else:
                zh_audio_dir = public_dir / "audio" / "zh"
                if zh_audio_dir.exists():
                    missing_mp3s: List[str] = []
                    for text_key, rel_audio_url in zh_map.items():
                        mp3_file = zh_audio_dir / Path(str(rel_audio_url)).name
                        if not mp3_file.exists() or mp3_file.stat().st_size <= 512:
                            missing_mp3s.append(f"{text_key} -> {rel_audio_url}")
                            if len(missing_mp3s) >= 5:
                                break
                    if missing_mp3s:
                        report.add_error(
                            f"audio_manifest.json references missing or invalid MP3 files: {', '.join(missing_mp3s)}"
                        )
                else:
                    report.add_error("audio_manifest.json present but missing app/public/audio/zh/ directory.")

                if boost_manifest_path.exists() and (public_data_dir / "sentence_builder.json").exists():
                    bm_aud = json.loads(_read_utf8_text(boost_manifest_path))
                    missing_boost_keys: List[str] = []
                    for rel_url in bm_aud.get("vocab_chunks", []):
                        cpath = public_data_dir / Path(str(rel_url)).name
                        if not cpath.exists():
                            continue
                        for be in json.loads(_read_utf8_text(cpath)).get("entries", []):
                            for req_key in (be.get("char"), (be.get("example") or {}).get("zh")):
                                if isinstance(req_key, str) and req_key.strip() and req_key.strip() not in zh_map:
                                    missing_boost_keys.append(req_key.strip())
                    for practice_file in ("sentence_builder.json", "expansion_practice.json"):
                        pf_path = public_data_dir / practice_file
                        if not pf_path.exists():
                            continue
                        sb_aud = json.loads(_read_utf8_text(pf_path))
                        for formula in sb_aud.get("formulas", []):
                            slots = formula.get("slots", []) if isinstance(formula, dict) else []
                            default_parts: List[str] = []
                            for slot in slots:
                                opts = slot.get("options", []) if isinstance(slot, dict) else []
                                if opts and isinstance(opts[0], dict) and opts[0].get("zh"):
                                    default_parts.append(str(opts[0]["zh"]))
                                for opt in opts:
                                    oz = opt.get("zh") if isinstance(opt, dict) else None
                                    if isinstance(oz, str) and oz.strip() and oz.strip() not in zh_map:
                                        missing_boost_keys.append(oz.strip())
                            def_sentence = "".join(default_parts).strip()
                            if def_sentence and def_sentence not in zh_map:
                                missing_boost_keys.append(def_sentence)
                        for drill in sb_aud.get("scramble_drills", []):
                            dz = drill.get("target_zh") if isinstance(drill, dict) else None
                            if isinstance(dz, str) and dz.strip() and dz.strip() not in zh_map:
                                missing_boost_keys.append(dz.strip())
                        for sc in sb_aud.get("scenarios", []):
                            for ph in sc.get("phrases", []) if isinstance(sc, dict) else []:
                                pz = ph.get("zh") if isinstance(ph, dict) else None
                                if isinstance(pz, str) and pz.strip() and pz.strip() not in zh_map:
                                    missing_boost_keys.append(pz.strip())
                    if missing_boost_keys:
                        report.add_error(
                            f"audio_manifest.json missing Boost Mandarin audio keys: {', '.join(missing_boost_keys[:8])}"
                        )
        except Exception as exc:
            report.add_error(f"Failed validating app/public/data/audio_manifest.json: {exc}")

    return report
