"""Independent adversarial fact-verification & bug-hunting engine (Agent: hanzi-fact-verifier).

Performs zero-trust programmatic verification against live workspace data, source provenance,
and frontend source files. Never trusts self-declared labels such as verification_status='verified'
or simulated ancient glyph SVGs without concrete file/provenance evidence.

Usage (Windows PowerShell 5.1):
    python scripts/verify/run_fact_verification.py --write-report
    python scripts/verify/run_fact_verification.py --strict
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import unicodedata
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

MAX_PUBLIC_JSON_BYTES = 400 * 1024

# High-frequency mandatory polyphones (多音字) that MUST carry multi-reading metadata
MANDATORY_POLYPHONES: Dict[str, List[str]] = {
    "得": ["dé", "de", "děi"],
    "划": ["huà", "huá"],
    "了": ["le", "liǎo"],
    "着": ["zhe", "zháo", "zhuó"],
    "地": ["dì", "de"],
    "行": ["xíng", "háng"],
    "长": ["cháng", "zhǎng"],
    "还": ["hái", "huán"],
    "都": ["dōu", "dū"],
    "觉": ["jué", "jiào"],
    "为": ["wèi", "wéi"],
    "重": ["zhòng", "chóng"],
    "乐": ["lè", "yuè"],
    "调": ["diào", "tiáo"],
    "便": ["biàn", "pián"],
    "好": ["hǎo", "hào"],
    "发": ["fā", "fà"],
    "干": ["gān", "gàn"],
    "教": ["jiāo", "jiào"],
    "数": ["shù", "shǔ"],
    "朝": ["cháo", "zhāo"],
    "倒": ["dǎo", "dào"],
    "弹": ["tán", "dàn"],
    "落": ["luò", "là"],
    "差": ["chà", "chā", "chāi"],
    "参": ["cān", "shēn"],
    "给": ["gěi", "jǐ"],
    "假": ["jiǎ", "jià"],
    "间": ["jiān", "jiàn"],
    "将": ["jiāng", "jiàng"],
}

# Confirmed machine-translation defect signatures from audit
KNOWN_MT_DEFECT_PATTERNS: Dict[str, Tuple[str, str]] = {
    "杆": (r"^Cực\b", "Dịch máy từ 'pole' -> cần 'Cây sào, cột; cán (bút)'"),
    "庞": (r"Mất trật tự", "Nghĩa phụ lấn nghĩa chính -> cần 'To lớn, khổng lồ (庞大); họ Bàng'"),
    "派": (r"trường học", "Dịch máy từ 'school (of thought)' -> cần 'Phái, trường phái; cử đi'"),
    "致": (r"giao hàng", "Dịch máy -> cần 'Gửi tới; dẫn đến (导致); tinh tế (细致)'"),
    "届": (r"Đến;\s*Giai đoạn", "Thiếu nghĩa thông dụng nhất -> cần 'Khóa, kỳ, lần (第一届, 应届)'"),
    "般": (r"Sắp xếp,\s*cách thức", "Dịch máy lủng củng -> cần 'Loại, kiểu (一般 = thông thường)'"),
    "喇": (r"lạc đà không bướu|hạt cuối cùng", "Dịch máy 'lama/particle' -> cần 'Cái kèn, loa (喇叭); Lạt-ma'"),
    "核": (r"^Hố;\s*cục đá", "Dịch máy 'pit; stone' -> cần 'Hạt (quả); hạt nhân (核心)'"),
    "盆": (r"^Lưu vực", "Dịch máy 'basin' -> cần 'Cái chậu, bồn (脸盆, 花盆)'"),
    "阿": (r"hạt ban đầu", "Dịch máy 'initial particle' -> cần 'Tiền tố gọi thân mật (阿姨, 阿哥)'"),
    "否": (r"hạt cuối cùng", "Dịch máy 'final particle' -> cần 'Không, phủ định (是否, 否则)'"),
    "哟": (r"hạt cuối cùng", "Dịch máy 'final particle' -> cần 'Ôi, ồ (thán từ / trợ từ cuối câu)'"),
    "尔": (r"hạt cuối cùng", "Dịch máy 'final particle' -> cần 'Ngươi, như vậy; 偶尔'"),
    "斯": (r"hạt nhấn mạnh", "Dịch máy 'emphatic particle' -> cần 'Này, ấy; phiên âm (俄罗斯)'"),
    "戏": (r"^Thủ đoạn", "Dịch máy 'trick' đặt đầu -> cần 'Kịch, vở diễn; trò chơi (游戏)'"),
    "课": (r"^Chủ đề", "Dịch máy 'subject' -> cần 'Bài học, môn học, tiết học (上课)'"),
    "途": (r"khóa học", "Dịch máy 'course' -> cần 'Con đường, chặng đường, tiền đồ'"),
    "量": (r"số tiền", "Dịch máy 'amount' -> cần 'Số lượng, khối lượng; đo lường'"),
    "秀": (r"chảy,\s*um tùm", "Dịch máy 'flowing' -> cần 'Ưu tú, thanh tú, đẹp đẽ (优秀)'"),
    "脱": (r"^Đổ;\s*cất cánh", "Dịch máy 'shed; take off' -> cần 'Cởi ra (脱鞋); bong tróc; thoát khỏi'"),
    "簸": (r"Người quét rác", "Dịch máy -> cần 'Sàng sảy gạo; xóc nảy (颠簸)'"),
    "倍": (r"^Nếp gấp", "Dịch máy 'fold' -> cần 'Lần, gấp bội (两倍, 加倍)'"),
    "某": (r"\b(sb|sth)\b", "Lọt chữ tiếng Anh 'sb/sth' -> cần 'Nào đó, một người/vật nhất định'"),
    "唉": (r"Sự xen vào", "Dịch máy 'interjection' -> cần 'Ôi, chao ôi; dạ, ừ'"),
    "瘦": (r"^Mỏng;", "Dịch máy 'thin' -> cần 'Gầy, ốm (变瘦); thịt nạc (瘦肉)'"),
    "踢": (r"đồ tể", "Dịch máy sai nghĩa -> cần 'Đá, đá bóng (踢足球)'"),
}

# High-yield phonetic stems to audit for Phonetic Series Network coverage
HIGH_YIELD_PHONETIC_STEMS: Tuple[str, ...] = (
    "青", "包", "马", "巴", "方", "交", "工", "主", "肖", "寺",
    "分", "古", "可", "皮", "令", "羊", "艮", "莫", "且", "每",
    "兆", "反", "平", "中", "申", "台", "也", "占", "周", "各", "合",
)

# Confirmed non-phonetic coincidences (Hội ý / Tượng hình / simplified graphic coincidences)
# mirrored from scripts/curate/build_phonetic_network.py to prevent false positives in
# MISSING_PHONETIC_SERIES_NETWORK without falsifying linguistics (Rule 02):
# - 羊: 差 (Hội ý), 盖 (giản từ 蓋), 善 (Hội ý), 鲜 (Hội ý 鱼+羊)
# - 巴: 色 (Hội ý 𠂊+卩), 肥 (Hội ý ⺼+卩)
# - 工: 毁 (giản từ 毀, 臼+土+殳)
# - 中: 虫 (Tượng hình), 遣 (thanh phù 𠂤/贵 cổ)
# - 马: 闯 (Hội ý 门+马)
# - 方: 愣 (biến thể 楞, thanh phù 棱)
# - 分: 掰 (Hội ý 手+分+手)
# - 且: 县 (giản từ 縣)
# - 合: 拿 (Hội ý 合+手)
NON_PHONETIC_COINCIDENCES: Dict[str, Tuple[str, ...]] = {
    "羊": ("差", "盖", "善", "鲜"),
    "巴": ("色", "肥"),
    "工": ("毁",),
    "中": ("虫", "遣"),
    "马": ("闯",),
    "方": ("愣",),
    "分": ("掰",),
    "且": ("县",),
    "合": ("拿",),
}


@dataclass
class AuditFinding:
    id: str
    severity: str  # CRITICAL | HIGH | MEDIUM | INFO
    category: str
    title: str
    detail: str
    evidence: Dict[str, Any] = field(default_factory=dict)


@dataclass
class VerificationReport:
    generated_at_utc: str
    workspace_root: str
    summary: Dict[str, Any]
    metrics: Dict[str, Any]
    findings: List[AuditFinding]

    def count_by_severity(self) -> Dict[str, int]:
        counts = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "INFO": 0}
        for f in self.findings:
            counts[f.severity] = counts.get(f.severity, 0) + 1
        return counts


def _ensure_utf8_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8")
            except Exception:
                pass


def _safe_read_json(path: Path, malformed: List[Dict[str, str]]) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError, OSError) as exc:
        malformed.append({"file": str(path.name), "error": f"{type(exc).__name__}: {exc}"})
        return None


def _is_valid_provenance_file(path: Path, malformed: List[Dict[str, str]]) -> bool:
    if not path.exists():
        return False
    payload = _safe_read_json(path, malformed)
    if not isinstance(payload, dict) or not payload.get("source_id"):
        return False
    if payload.get("sha256") or payload.get("verified_at"):
        return True
    for key in ("files", "artifacts", "records"):
        items = payload.get(key)
        if isinstance(items, list) and len(items) > 0:
            if any(isinstance(it, dict) and (it.get("sha256") or it.get("fetched_at") or it.get("verified_at")) for it in items):
                return True
    return False


def _is_valid_ancient_manifest(path: Path, malformed: List[Dict[str, str]]) -> bool:
    if not path.exists():
        return False
    payload = _safe_read_json(path, malformed)
    if not isinstance(payload, dict):
        return False
    glyphs = payload.get("glyphs") or payload.get("entries")
    if isinstance(glyphs, dict) and len(glyphs) > 0:
        for stages in glyphs.values():
            if isinstance(stages, dict) and any(
                isinstance(meta, dict) and (meta.get("source_id") or meta.get("asset_url"))
                for meta in stages.values()
            ):
                return True
    elif isinstance(glyphs, list) and len(glyphs) > 0:
        return True
    return False


def _load_all_waves(data_dir: Path, malformed: List[Dict[str, str]]) -> Dict[str, List[Dict[str, Any]]]:
    waves: Dict[str, List[Dict[str, Any]]] = {
        "wave1": [],
        "wave2": [],
        "wave3": [],
        "wave4": [],
    }
    if not data_dir.exists():
        return waves
    patterns = (
        ("wave1", "hanzi_chunk_*.json"),
        ("wave2", "boost_vocab_chunk_*.json"),
        ("wave3", "wave3_chunk_*.json"),
        ("wave4", "wave4_chunk_*.json"),
    )
    for w_name, pattern in patterns:
        for p in sorted(data_dir.glob(pattern)):
            payload = _safe_read_json(p, malformed)
            if isinstance(payload, dict) and isinstance(payload.get("entries"), list):
                waves[w_name].extend(e for e in payload["entries"] if isinstance(e, dict))
    return waves


def _extract_meaning(entry: Dict[str, Any]) -> str:
    return str(entry.get("meaning_vi_short") or entry.get("meaning_vi") or "")


def _extract_pinyin(entry: Dict[str, Any]) -> str:
    pron = entry.get("pronunciation")
    if isinstance(pron, dict) and pron.get("pinyin"):
        return str(pron["pinyin"])
    return str(entry.get("pinyin") or "")


def _extract_readings(entry: Dict[str, Any]) -> List[Any]:
    if isinstance(entry.get("readings"), list):
        return entry["readings"]
    pron = entry.get("pronunciation")
    if isinstance(pron, dict) and isinstance(pron.get("readings"), list):
        return pron["readings"]
    return []


def _extract_compounds(entry: Dict[str, Any]) -> List[Dict[str, Any]]:
    struct = entry.get("structure")
    if isinstance(struct, dict) and isinstance(struct.get("compound_words"), list):
        return [c for c in struct["compound_words"] if isinstance(c, dict)]
    if isinstance(entry.get("compounds"), list):
        return [c for c in entry["compounds"] if isinstance(c, dict)]
    return []


def _strip_pinyin_tones(text: str) -> str:
    nfd = unicodedata.normalize("NFD", text.lower())
    cleaned = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z]", "", cleaned)


def run_verification(root: Path) -> VerificationReport:
    root = root.resolve()
    data_dir = root / "app" / "public" / "data"
    src_dir = root / "app" / "src"
    prov_dir = root / "sources" / "provenance"

    findings: List[AuditFinding] = []
    metrics: Dict[str, Any] = {}
    malformed_json_files: List[Dict[str, str]] = []

    waves = _load_all_waves(data_dir, malformed_json_files)
    all_entries: List[Tuple[str, Dict[str, Any]]] = []
    for w_name, entries in waves.items():
        for e in entries:
            all_entries.append((w_name, e))

    metrics["wave_counts"] = {k: len(v) for k, v in waves.items()}
    metrics["total_characters"] = len(all_entries)

    if len(all_entries) == 0:
        findings.append(
            AuditFinding(
                id="EMPTY_CORPUS",
                severity="CRITICAL",
                category="bundle_integrity",
                title="Kho dữ liệu trống (0 chữ Hán) trong app/public/data/",
                detail="Không tìm thấy bản ghi chữ Hán nào hợp lệ trong app/public/data/; không thể qua QA Gate.",
                evidence={"data_dir": str(data_dir), "data_dir_exists": data_dir.exists()},
            )
        )

    # ------------------------------------------------------------------
    # CHECK 1: Ancient Glyph Authenticity (No simulated SVG / Kaiti fake)
    # ------------------------------------------------------------------
    glyph_tsx = src_dir / "components" / "HistoricalGlyphSvg.tsx"
    timeline_tsx = src_dir / "components" / "EtymologyTimeline.tsx"
    ancient_manifest = data_dir / "ancient_glyph_manifest.json"
    ancient_dir = data_dir / "ancient_glyphs"

    synthetic_cases = 0
    uses_modern_font_fallback = False
    hardcoded_verified_ui_badge = False

    if glyph_tsx.exists():
        g_text = glyph_tsx.read_text(encoding="utf-8")
        synthetic_cases = len(re.findall(r"case\s+['\"][^'\"]+:(giap_cot|kim_van|tieu_trien|le_thu)['\"]", g_text))
        # Check if fallback renders modern character text for ancient stages
        if re.search(r"<text[^>]*>.*?(traditional|char)", g_text, re.DOTALL) or "font-serif" in g_text:
            uses_modern_font_fallback = True
    if timeline_tsx.exists():
        t_text = timeline_tsx.read_text(encoding="utf-8")
        if "Lịch sử thật · Đối chiếu học thuật" in t_text and "verification_status" not in t_text:
            hardcoded_verified_ui_badge = True

    valid_ancient_manifest = _is_valid_ancient_manifest(ancient_manifest, malformed_json_files)
    has_ancient_assets = ancient_dir.exists() and any(
        p.is_file() and p.suffix.lower() in {".svg", ".png", ".webp", ".woff2"} for p in ancient_dir.rglob("*")
    )
    has_authentic_corpus = valid_ancient_manifest or has_ancient_assets
    metrics["ancient_glyphs"] = {
        "synthetic_svg_cases": synthetic_cases,
        "uses_modern_font_fallback": uses_modern_font_fallback,
        "hardcoded_verified_ui_badge": hardcoded_verified_ui_badge,
        "valid_ancient_glyph_manifest": valid_ancient_manifest,
        "has_authentic_paleographic_corpus": has_authentic_corpus,
    }

    if synthetic_cases > 0 or (uses_modern_font_fallback and not has_authentic_corpus):
        findings.append(
            AuditFinding(
                id="ANCIENT_GLYPH_SIMULATED",
                severity="CRITICAL",
                category="ancient_glyph_authenticity",
                title="Chữ cổ đang dùng SVG vẽ mô phỏng / font hiện đại thay vì tự hình khảo cổ chuẩn",
                detail=(
                    f"Phát hiện {synthetic_cases} mốc tự hình vẽ SVG mô phỏng thủ công trong HistoricalGlyphSvg.tsx "
                    f"(fallback font hiện đại={uses_modern_font_fallback}) và chưa có kho tự hình khảo cổ/phông cổ chuẩn "
                    f"(valid_ancient_glyph_manifest={valid_ancient_manifest})."
                ),
                evidence=metrics["ancient_glyphs"],
            )
        )
    if hardcoded_verified_ui_badge:
        findings.append(
            AuditFinding(
                id="UI_HARDCODED_VERIFIED_BADGE",
                severity="CRITICAL",
                category="ancient_glyph_authenticity",
                title="EtymologyTimeline.tsx gắn cứng nhãn 'Lịch sử thật · Đối chiếu học thuật' không theo trạng thái xác minh",
                detail="Nhãn UI luôn hiển thị 'Lịch sử thật · Đối chiếu học thuật' bất kể verification_status và nguồn ảnh cổ.",
                evidence={"file": "app/src/components/EtymologyTimeline.tsx"},
            )
        )

    # CHECK 1B (Round 2 Strict Gate): No *-silk.svg / *-slip.svg mislabeled as Han Clerical Script (le_thu)
    mislabeled_le_thu: List[Dict[str, str]] = []
    if ancient_manifest.exists():
        am_payload = _safe_read_json(ancient_manifest, malformed_json_files)
        if isinstance(am_payload, dict) and isinstance(am_payload.get("glyphs"), dict):
            for ch, stages in am_payload["glyphs"].items():
                if not isinstance(stages, dict):
                    continue
                le_meta = stages.get("le_thu")
                if isinstance(le_meta, dict):
                    ref = str(le_meta.get("artifact_ref") or "")
                    url = str(le_meta.get("asset_url") or "")
                    if any(tag in ref.lower() or tag in url.lower() for tag in ("-silk.svg", "-slip.svg")):
                        mislabeled_le_thu.append({"char": ch, "artifact_ref": ref, "asset_url": url})
    metrics["ancient_glyphs"]["mislabeled_le_thu_count"] = len(mislabeled_le_thu)
    if mislabeled_le_thu:
        findings.append(
            AuditFinding(
                id="ANCIENT_GLYPH_PERIOD_MISMATCH",
                severity="CRITICAL",
                category="ancient_glyph_authenticity",
                title=f"{len(mislabeled_le_thu)} ảnh chữ Sở Chiến Quốc (*-silk.svg/*-slip.svg) bị gắn nhãn nhầm là Lệ thư nhà Hán (le_thu)",
                detail="Mốc le_thu chỉ được phép chứa tư liệu Lệ thư thật (*-clerical.svg); ảnh Sở giản bạch phải tách sang mốc so_gian riêng.",
                evidence={"count": len(mislabeled_le_thu), "samples": mislabeled_le_thu[:12]},
            )
        )

    # ------------------------------------------------------------------
    # CHECK 2: Academic Verification Honesty (Rule 02) — ALL WAVES
    # ------------------------------------------------------------------
    verified_entries_count = 0
    verified_by_wave: Dict[str, int] = {"wave1": 0, "wave2": 0, "wave3": 0, "wave4": 0}
    stages_missing_glyph_ref = 0
    verified_available_stages_missing_glyph_ref = 0
    for w_name, e in all_entries:
        etym = e.get("etymology")
        if not isinstance(etym, dict):
            continue
        is_verified = etym.get("verification_status") == "verified"
        if is_verified:
            verified_entries_count += 1
            verified_by_wave[w_name] = verified_by_wave.get(w_name, 0) + 1
        for st in etym.get("evolution_stages", []):
            if not isinstance(st, dict):
                continue
            gref = st.get("glyph_ref")
            if not gref:
                stages_missing_glyph_ref += 1
                if is_verified and st.get("available") is True:
                    verified_available_stages_missing_glyph_ref += 1

    has_sinica_prov = _is_valid_provenance_file(prov_dir / "xiaoxue_sinica.json", malformed_json_files)
    has_cuhk_prov = _is_valid_provenance_file(prov_dir / "cuhk_multi_function.json", malformed_json_files)

    metrics["academic_verification"] = {
        "verified_entries_total": verified_entries_count,
        "verified_by_wave": verified_by_wave,
        "stages_without_glyph_ref": stages_missing_glyph_ref,
        "verified_available_stages_without_glyph_ref": verified_available_stages_missing_glyph_ref,
        "has_xiaoxue_sinica_provenance": has_sinica_prov,
        "has_cuhk_provenance": has_cuhk_prov,
    }

    if verified_entries_count > 0 and (
        not (has_sinica_prov or has_cuhk_prov) or verified_available_stages_missing_glyph_ref > 0
    ):
        findings.append(
            AuditFinding(
                id="UNVERIFIED_VERIFIED_CLAIM",
                severity="CRITICAL",
                category="academic_integrity",
                title="Tuyên bố verification_status='verified' quá mức khi chưa có provenance đối chiếu thật",
                detail=(
                    f"{verified_entries_count} chữ gắn 'verified' ({verified_by_wave}), "
                    f"nhưng provenance hợp lệ từ xiaoxue_sinica={has_sinica_prov}, cuhk_multi_function={has_cuhk_prov}, "
                    f"và có {verified_available_stages_missing_glyph_ref} mốc available=true thuộc chữ 'verified' thiếu glyph_ref "
                    f"(tổng {stages_missing_glyph_ref} mốc glyph_ref=null)."
                ),
                evidence=metrics["academic_verification"],
            )
        )

    # CHECK 2B (Round 2 Strict Gate): Auto-generated templated etymologies MUST NOT claim cross_checked/verified
    templated_etym_re = re.compile(
        r"^(Chữ (Hình thanh|Hội ý) \(.*?\): (ghép nghĩa phù|kết hợp các bộ kiện quanh)|Chữ gốc thuộc .*, khắc họa trực tiếp)"
    )
    templated_claimed_checked: List[Dict[str, str]] = []
    for w_name in ("wave2", "wave3", "wave4"):
        for e in waves[w_name]:
            etym = e.get("etymology")
            if not isinstance(etym, dict):
                continue
            status = str(etym.get("verification_status") or "")
            orig = str(etym.get("original_meaning_vi") or "")
            if status in ("cross_checked", "verified") and templated_etym_re.search(orig):
                templated_claimed_checked.append(
                    {"char": str(e.get("char") or ""), "wave": w_name, "status": status}
                )
    metrics["academic_verification"]["templated_etymology_marked_cross_checked"] = len(templated_claimed_checked)
    if templated_claimed_checked:
        findings.append(
            AuditFinding(
                id="TEMPLATED_ETYMOLOGY_MARKED_CROSS_CHECKED",
                severity="CRITICAL",
                category="academic_integrity",
                title=f"{len(templated_claimed_checked)} mục từ nguyên khuôn mẫu Chặng 2–4 bị gắn nhầm verification_status='cross_checked'",
                detail="Từ nguyên sinh tự động theo khuôn mẫu không được gắn nhãn đã đối chiếu; phải đổi sang 'ai_drafted' hoặc 'needs_review' (Rule 02).",
                evidence={"count": len(templated_claimed_checked), "samples": templated_claimed_checked[:12]},
            )
        )

    # ------------------------------------------------------------------
    # CHECK 3: Etymology Coverage Across Waves 1-4
    # ------------------------------------------------------------------
    etym_cov: Dict[str, Dict[str, int]] = {}
    for w_name, entries in waves.items():
        with_etym = sum(1 for e in entries if isinstance(e.get("etymology"), dict) and e["etymology"])
        etym_cov[w_name] = {"with_etymology": with_etym, "total": len(entries)}
    metrics["etymology_coverage"] = etym_cov

    missing_etym_w234 = sum(
        etym_cov[w]["total"] - etym_cov[w]["with_etymology"] for w in ("wave2", "wave3", "wave4")
    )
    if missing_etym_w234 > 0:
        findings.append(
            AuditFinding(
                id="MISSING_ETYMOLOGY_WAVES_2_4",
                severity="HIGH",
                category="etymology_coverage",
                title=f"{missing_etym_w234} chữ Chặng 2–4 thiếu hoàn toàn dữ liệu từ nguyên (etymology)",
                detail=(
                    f"Chỉ Chặng 1 ({etym_cov['wave1']['with_etymology']}/{etym_cov['wave1']['total']}) có từ nguyên; "
                    f"Chặng 2–4 thiếu {missing_etym_w234} chữ, khiến 92% kho chữ hiện là thẻ từ điển thuần."
                ),
                evidence=etym_cov,
            )
        )

    # ------------------------------------------------------------------
    # CHECK 4: Machine-Translation Defects & Polyphones (多音字)
    # ------------------------------------------------------------------
    mt_hits: List[Dict[str, str]] = []
    polyphone_missing_readings: List[Dict[str, Any]] = []
    compound_pinyin_mismatches: List[Dict[str, str]] = []

    by_char: Dict[str, Tuple[str, Dict[str, Any]]] = {}
    for w_name, e in all_entries:
        ch = e.get("char", "")
        if ch and ch not in by_char:
            by_char[ch] = (w_name, e)

    for ch, (pattern, fix_hint) in KNOWN_MT_DEFECT_PATTERNS.items():
        if ch in by_char:
            w_name, e = by_char[ch]
            meaning = _extract_meaning(e)
            if re.search(pattern, meaning, re.IGNORECASE):
                mt_hits.append(
                    {"char": ch, "wave": w_name, "current_meaning_vi": meaning, "expected_fix": fix_hint}
                )

    present_polyphones_count = 0
    for ch, expected_readings in MANDATORY_POLYPHONES.items():
        if ch in by_char:
            present_polyphones_count += 1
            w_name, e = by_char[ch]
            readings = _extract_readings(e)
            actual_pinyins = {
                str(r.get("pinyin", "")).strip().lower()
                for r in readings
                if isinstance(r, dict) and r.get("pinyin")
            }
            missing_expected = [r for r in expected_readings if r.lower() not in actual_pinyins]
            if len(readings) < 2 or missing_expected:
                polyphone_missing_readings.append(
                    {
                        "char": ch,
                        "wave": w_name,
                        "current_pinyin": _extract_pinyin(e),
                        "expected_readings": expected_readings,
                        "missing_readings": missing_expected,
                    }
                )

    # Check compound pinyin contradictions (both same-syllable tone diffs AND different-syllable readings)
    for ch, expected_readings in MANDATORY_POLYPHONES.items():
        if ch not in by_char:
            continue
        w_name, e = by_char[ch]
        if len(_extract_readings(e)) >= 2:
            continue
        base_py = _extract_pinyin(e).strip().lower()
        if not base_py:
            continue
        other_readings = [r.lower() for r in expected_readings if r.lower() != base_py]
        matched_contradiction = False
        for cw in _extract_compounds(e):
            word = str(cw.get("word", ""))
            cw_py = str(cw.get("pinyin", "")).strip().lower()
            if not word or not cw_py:
                continue
            if word.startswith(ch) and not cw_py.startswith(base_py):
                if _strip_pinyin_tones(cw_py).startswith(_strip_pinyin_tones(base_py)) or any(
                    cw_py.startswith(alt) for alt in other_readings
                ):
                    compound_pinyin_mismatches.append(
                        {
                            "char": ch,
                            "wave": w_name,
                            "char_pinyin": base_py,
                            "compound": word,
                            "compound_pinyin": cw_py,
                        }
                    )
                    matched_contradiction = True
                    break
            elif word.endswith(ch) and not cw_py.endswith(base_py):
                if any(cw_py.endswith(alt) and len(alt) >= 2 for alt in other_readings):
                    compound_pinyin_mismatches.append(
                        {
                            "char": ch,
                            "wave": w_name,
                            "char_pinyin": base_py,
                            "compound": word,
                            "compound_pinyin": cw_py,
                        }
                    )
                    matched_contradiction = True
                    break
        if matched_contradiction:
            continue

    metrics["translation_and_polyphones"] = {
        "confirmed_mt_defects": len(mt_hits),
        "present_mandatory_polyphones": present_polyphones_count,
        "polyphones_missing_readings_array": len(polyphone_missing_readings),
        "compound_pinyin_contradictions": len(compound_pinyin_mismatches),
    }

    if mt_hits:
        findings.append(
            AuditFinding(
                id="MACHINE_TRANSLATION_DEFECTS",
                severity="CRITICAL",
                category="translation_accuracy",
                title=f"Phát hiện {len(mt_hits)} chữ dịch máy sai nghĩa cốt lõi (Chặng 3–4)",
                detail="Các chữ có nghĩa tiếng Việt dịch sát chữ tiếng Anh gây hiểu sai bản chất.",
                evidence={"samples": mt_hits},
            )
        )
    if polyphone_missing_readings:
        findings.append(
            AuditFinding(
                id="POLYPHONES_MISSING_READINGS",
                severity="CRITICAL",
                category="phonetics_polyphones",
                title=f"{len(polyphone_missing_readings)}/{present_polyphones_count} chữ đa âm cốt lõi (多音字) chưa có đầy đủ readings[]",
                detail=(
                    "Các chữ đa âm tần suất rất cao (như 得, 划, 了, 着, 地, 行, 长, 还, 都, 觉...) chỉ lưu 1 âm đọc duy nhất hoặc thiếu âm đọc, "
                    f"trong đó có {len(compound_pinyin_mismatches)} chữ mâu thuẫn trực tiếp với Pinyin từ ghép đi kèm."
                ),
                evidence={
                    "missing_chars": [p["char"] for p in polyphone_missing_readings],
                    "contradictions": compound_pinyin_mismatches[:15],
                },
            )
        )

    # ------------------------------------------------------------------
    # CHECK 5: Components & Phonetic Series Network (Mạng Họ Chữ)
    # ------------------------------------------------------------------
    comp_path = data_dir / "components_core.json"
    comp_payload = _safe_read_json(comp_path, malformed_json_files) if comp_path.exists() else None
    comp_count = len(comp_payload.get("components", [])) if isinstance(comp_payload, dict) and isinstance(comp_payload.get("components"), list) else 0

    w2_missing_structure = sum(
        1 for e in waves["wave2"] if not e.get("ids") and not isinstance(e.get("structure"), dict)
    )
    w34_missing_sem_phon = sum(
        1
        for e in (*waves["wave3"], *waves["wave4"])
        if not e.get("semantic_part") and not e.get("phonetic_part")
    )

    series_manifest_path = data_dir / "phonetic_series_manifest.json"
    series_network_path = data_dir / "phonetic_series_network.json"
    network_series_list: List[Any] = []
    network_linked_chars: Set[str] = set()
    network_payload: Any = None
    if series_manifest_path.exists():
        network_payload = _safe_read_json(series_manifest_path, malformed_json_files)
        chunk_paths = sorted(data_dir.glob("phonetic_series_chunk_*.json"))
        for cp in chunk_paths:
            cp_payload = _safe_read_json(cp, malformed_json_files)
            if isinstance(cp_payload, dict) and isinstance(cp_payload.get("series"), list):
                network_series_list.extend(cp_payload["series"])
    elif series_network_path.exists():
        network_payload = _safe_read_json(series_network_path, malformed_json_files)
        if isinstance(network_payload, dict):
            raw_series = network_payload.get("series") or network_payload.get("families")
            if isinstance(raw_series, list):
                network_series_list = raw_series

    for item in network_series_list:
        if isinstance(item, dict) and isinstance(item.get("members"), list):
            for m in item["members"]:
                if isinstance(m, dict) and m.get("char"):
                    network_linked_chars.add(str(m["char"]))
                elif isinstance(m, str) and m:
                    network_linked_chars.add(m)
    has_valid_series_network = len(network_series_list) > 0

    declared_series_ids: Set[str] = set()
    for _, e in all_entries:
        sid = e.get("phonetic_series_id")
        if not sid and isinstance(e.get("structure"), dict):
            sid = e["structure"].get("phonetic_series_id")
        if isinstance(sid, str) and sid.strip():
            declared_series_ids.add(sid.strip())

    # Discover missing phonetic families across the corpus (excluding semantic-only / radical-only false positives)
    missing_families: List[Dict[str, Any]] = []
    for stem in HIGH_YIELD_PHONETIC_STEMS:
        members: List[str] = []
        linked_members: List[str] = []
        excluded_coincidences = NON_PHONETIC_COINCIDENCES.get(stem, ())
        for _, e in all_entries:
            ch = e.get("char", "")
            if not ch or ch == stem or ch in excluded_coincidences:
                continue
            struct = e.get("structure") if isinstance(e.get("structure"), dict) else {}
            ids_str = str(e.get("ids") or struct.get("ids") or "")
            phon_part = str(e.get("phonetic_part") or "")
            sem_part = str(e.get("semantic_part") or "")
            rad = str(
                e.get("radical")
                or (struct.get("radical_kangxi", {}).get("symbol") if isinstance(struct.get("radical_kangxi"), dict) else "")
                or ""
            )
            comps = struct.get("components", []) if isinstance(struct.get("components"), list) else []
            is_explicit_phon = (phon_part == stem) or any(
                isinstance(c, dict) and c.get("symbol") == stem and c.get("role") == "phonetic" for c in comps
            )
            is_explicit_sem_only = (sem_part == stem and phon_part != stem) or (
                any(isinstance(c, dict) and c.get("symbol") == stem and c.get("role") == "semantic" for c in comps)
                and not is_explicit_phon
            )
            if is_explicit_phon or (not is_explicit_sem_only and stem in ids_str and rad != stem):
                members.append(ch)
                sid = e.get("phonetic_series_id") or struct.get("phonetic_series_id")
                if sid or ch in network_linked_chars:
                    linked_members.append(ch)
        if len(members) >= 3 and len(linked_members) < len(members):
            missing_families.append(
                {
                    "stem": stem,
                    "corpus_members_count": len(members),
                    "linked_count": len(linked_members),
                    "unlinked_count": len(members) - len(linked_members),
                    "sample_members": members[:8],
                }
            )

    missing_families.sort(key=lambda x: x["unlinked_count"], reverse=True)
    # CHECK 5B (Round 2 Strict Gate): Single Source of Truth between phonetic_series_network.json and Wave 2-4 chunks
    network_contradictions: List[Dict[str, Any]] = []
    if isinstance(network_payload, dict) and isinstance(network_series_list, list):
        for s_item in network_series_list:
            if not isinstance(s_item, dict):
                continue
            stem = str(s_item.get("phonetic_stem") or "")
            for m in s_item.get("members", []):
                if not isinstance(m, dict):
                    continue
                ch = str(m.get("char") or "")
                net_sem = str(m.get("semantic_radical") or "")
                if ch not in by_char:
                    continue
                w_name, entry = by_char[ch]
                if w_name == "wave1":
                    continue
                chunk_phon = entry.get("phonetic_part")
                chunk_sem = entry.get("semantic_part")
                if chunk_phon != stem:
                    network_contradictions.append({
                        "char": ch,
                        "wave": w_name,
                        "field": "phonetic_part",
                        "network": stem,
                        "chunk": chunk_phon,
                    })
                if net_sem and net_sem != "—" and chunk_sem != net_sem:
                    network_contradictions.append({
                        "char": ch,
                        "wave": w_name,
                        "field": "semantic_part",
                        "network": net_sem,
                        "chunk": chunk_sem,
                    })
    metrics["components_and_phonetic_network"] = {
        "components_core_count": comp_count,
        "wave2_missing_structure": w2_missing_structure,
        "wave34_missing_sem_and_phon": w34_missing_sem_phon,
        "declared_phonetic_series_count": len(declared_series_ids),
        "has_valid_phonetic_series_network_file": has_valid_series_network,
        "network_series_count": len(network_series_list),
        "underlinked_high_yield_families_count": len(missing_families),
        "network_chunk_contradictions_count": len(network_contradictions),
    }

    if network_contradictions:
        findings.append(
            AuditFinding(
                id="PHONETIC_NETWORK_CHUNK_CONTRADICTION",
                severity="CRITICAL",
                category="phonetic_series_network",
                title=f"Phát hiện {len(network_contradictions)} mâu thuẫn phonetic_part/semantic_part giữa Mạng Họ Chữ và chunk chữ",
                detail="Mạng Họ Chữ và thẻ chữ Studio phải dùng một nguồn sự thật duy nhất (không được lệch thanh phù/nghĩa phù hoặc để null).",
                evidence={"count": len(network_contradictions), "samples": network_contradictions[:15]},
            )
        )

    if not has_valid_series_network or len(missing_families) > 0:
        findings.append(
            AuditFinding(
                id="MISSING_PHONETIC_SERIES_NETWORK",
                severity="HIGH",
                category="phonetic_series_network",
                title=f"Thiếu Mạng Họ Chữ Thanh Phù: {len(missing_families)} họ năng suất cao chưa được liên kết đủ",
                detail=(
                    f"Hiện chỉ có {len(declared_series_ids)} phonetic_series_id được khai báo và tệp "
                    f"phonetic_series_network.json hợp lệ={has_valid_series_network} ({len(network_series_list)} họ); "
                    f"phát hiện {len(missing_families)} họ thanh phù lớn "
                    f"(như {', '.join(f['stem'] for f in missing_families[:8])}) có nhiều chữ chưa nối mạng."
                ),
                evidence={"top_missing_families": missing_families[:12]},
            )
        )

    if w2_missing_structure > 0 or w34_missing_sem_phon > 0:
        findings.append(
            AuditFinding(
                id="INCOMPLETE_COMPONENT_DECOMPOSITION",
                severity="HIGH",
                category="components_pedagogy",
                title=f"Thiếu cấu tạo bộ kiện: {w2_missing_structure} chữ Chặng 2 và {w34_missing_sem_phon} chữ Chặng 3–4",
                detail=(
                    f"Chặng 2 có {w2_missing_structure}/400 chữ không có IDS/nghĩa phù/thanh phù; "
                    f"Chặng 3–4 có {w34_missing_sem_phon}/{len(waves['wave3']) + len(waves['wave4'])} chữ trống cả semantic_part lẫn phonetic_part."
                ),
                evidence={
                    "wave2_missing_structure": w2_missing_structure,
                    "wave34_missing_sem_and_phon": w34_missing_sem_phon,
                },
            )
        )

    if comp_count < 250:
        findings.append(
            AuditFinding(
                id="LOW_COMPONENT_COUNT",
                severity="MEDIUM",
                category="components_pedagogy",
                title=f"Kho bộ kiện mới có {comp_count} mục (mục tiêu 250–300 bộ kiện tần suất cao)",
                detail="120 bộ kiện chưa đủ phủ toàn bộ 2.500 chữ; cần mở rộng theo chuẩn Dong Chinese Top 300.",
                evidence={"current_count": comp_count, "target_min": 250},
            )
        )

    # ------------------------------------------------------------------
    # CHECK 6: Audio MP3 & Example Sentence Coverage
    # ------------------------------------------------------------------
    audio_path = data_dir / "audio_manifest.json"
    audio_payload = _safe_read_json(audio_path, malformed_json_files) if audio_path.exists() else None
    audio_zh: Dict[str, str] = (
        audio_payload.get("zh", {}) if isinstance(audio_payload, dict) and isinstance(audio_payload.get("zh"), dict) else {}
    )

    audio_cov: Dict[str, Dict[str, int]] = {}
    example_cov: Dict[str, Dict[str, int]] = {}
    for w_name, entries in waves.items():
        with_mp3 = sum(1 for e in entries if e.get("char") in audio_zh)
        if w_name == "wave1":
            with_ex = sum(
                1 for e in entries if isinstance(e.get("usage"), dict) and bool(e["usage"].get("example_sentences"))
            )
        else:
            with_ex = sum(1 for e in entries if isinstance(e.get("example"), dict) and bool(e["example"].get("zh")))
        audio_cov[w_name] = {"with_mp3": with_mp3, "total": len(entries)}
        example_cov[w_name] = {"with_example": with_ex, "total": len(entries)}

    missing_mp3_total = sum(v["total"] - v["with_mp3"] for v in audio_cov.values())
    missing_ex_total = sum(v["total"] - v["with_example"] for v in example_cov.values())
    vi_leak_in_zh: List[Dict[str, str]] = []
    for w_name, entries in waves.items():
        if w_name == "wave1":
            continue
        for e in entries:
            zh_text = str((e.get("example") or {}).get("zh") or "")
            if re.search(r"[À-ỹ]", zh_text) or re.search(r"[a-z]{3,}\s+[a-z]{2,}", zh_text):
                vi_leak_in_zh.append({"char": str(e.get("char", "")), "wave": w_name, "zh": zh_text[:90]})
    metrics["audio_coverage"] = audio_cov
    metrics["example_coverage"] = example_cov
    metrics["vietnamese_leak_in_zh_examples"] = len(vi_leak_in_zh)

    if vi_leak_in_zh:
        findings.append(
            AuditFinding(
                id="VIETNAMESE_LEAK_IN_CHINESE_EXAMPLE",
                severity="CRITICAL",
                category="sentence_usage",
                title=f"Phát hiện {len(vi_leak_in_zh)} câu ví dụ tiếng Trung (example.zh) bị lẫn chữ tiếng Việt/Latin",
                detail="Trường example.zh dùng để hiển thị câu tiếng Trung và đọc TTS zh-CN nên tuyệt đối không được chèn nghĩa tiếng Việt vào bên trong.",
                evidence={"count": len(vi_leak_in_zh), "samples": vi_leak_in_zh[:15]},
            )
        )

    if missing_mp3_total > 0:
        findings.append(
            AuditFinding(
                id="MISSING_AUDIO_MP3",
                severity="HIGH",
                category="audio_phonetics",
                title=f"{missing_mp3_total}/{len(all_entries)} chữ chưa có tệp MP3 trong audio_manifest.json",
                detail="Trên máy Windows không cài sẵn giọng zh-CN, người học bấm nghe các chữ Chặng 3–4 sẽ không có tiếng.",
                evidence=audio_cov,
            )
        )
    if missing_ex_total > 0:
        findings.append(
            AuditFinding(
                id="MISSING_EXAMPLE_SENTENCES",
                severity="MEDIUM",
                category="sentence_usage",
                title=f"{missing_ex_total}/{len(all_entries)} chữ chưa có câu ví dụ ngữ cảnh",
                detail="Chặng 3–4 hiện chưa gắn câu ví dụ thực tế để nối vốn chữ vào giao tiếp.",
                evidence=example_cov,
            )
        )

    # ------------------------------------------------------------------
    # CHECK 7: SRS Scope & HSK Ordering Consistency
    # ------------------------------------------------------------------
    home_tsx = src_dir / "components" / "HomeView.tsx"
    curriculum_ts = src_dir / "lib" / "curriculum.ts"
    srs_limited_to_core = False
    srs_evidence_files: List[str] = []
    if home_tsx.exists():
        home_text = home_tsx.read_text(encoding="utf-8")
        if re.search(r"getDueReviewChars\(\s*characters\s*,", home_text):
            srs_limited_to_core = True
            srs_evidence_files.append("app/src/components/HomeView.tsx")
    if curriculum_ts.exists():
        curr_text = curriculum_ts.read_text(encoding="utf-8")
        if re.search(r"export function getDueReviewChars\(\s*characters:\s*HanziEntry\[\]", curr_text):
            srs_limited_to_core = True
            srs_evidence_files.append("app/src/lib/curriculum.ts")

    hsk_by_wave: Dict[str, Dict[str, int]] = {}
    for w_name, entries in waves.items():
        dist: Dict[str, int] = {}
        for e in entries:
            lvl = str(e.get("hsk_level", "unknown"))
            dist[lvl] = dist.get(lvl, 0) + 1
        hsk_by_wave[w_name] = dict(sorted(dist.items()))

    w1_hsk3_plus = sum(1 for e in waves["wave1"] if isinstance(e.get("hsk_level"), int) and e["hsk_level"] >= 3)
    w234_hsk1_2 = sum(
        1
        for e in (*waves["wave2"], *waves["wave3"], *waves["wave4"])
        if isinstance(e.get("hsk_level"), int) and e["hsk_level"] <= 2
    )

    metrics["srs_and_curriculum"] = {
        "srs_limited_to_core_200": srs_limited_to_core,
        "wave1_hsk3_plus_count": w1_hsk3_plus,
        "waves_2_4_hsk1_2_count": w234_hsk1_2,
        "hsk_by_wave": hsk_by_wave,
    }

    if srs_limited_to_core:
        findings.append(
            AuditFinding(
                id="SRS_LIMITED_TO_CORE_200",
                severity="HIGH",
                category="srs_retention",
                title="Lịch ôn SM-2 SRS chỉ chạy cho 200 chữ Chặng 1, bỏ rơi 2.300 chữ Chặng 2–4",
                detail="HomeView.tsx và curriculum.ts chỉ truyền mảng `characters: HanziEntry[]` (200 chữ lõi) vào getDueReviewChars().",
                evidence={"files": srs_evidence_files},
            )
        )
    if w1_hsk3_plus > 0 and w234_hsk1_2 > 0:
        findings.append(
            AuditFinding(
                id="HSK_ORDER_ANOMALY",
                severity="MEDIUM",
                category="curriculum_pacing",
                title=f"Lệch thứ tự độ khó HSK: Chặng 1 có {w1_hsk3_plus} chữ HSK 3+, trong khi Chặng 2–4 còn {w234_hsk1_2} chữ HSK 1–2",
                detail="Một số chữ HSK 1–2 thông dụng bị đẩy sang chặng sau trong khi Chặng 1 chứa chữ HSK 3–4.",
                evidence=metrics["srs_and_curriculum"],
            )
        )

    # ------------------------------------------------------------------
    # CHECK 8: Stroke JSONs & Component stroke_indices
    # ------------------------------------------------------------------
    strokes_dir = data_dir / "strokes"
    missing_stroke_files = [
        e.get("char", "")
        for _, e in all_entries
        if e.get("char") and not (strokes_dir / f"{e['char']}.json").exists()
    ]
    def _has_w234_stroke_colors(entry_obj: Dict[str, Any]) -> bool:
        struct = entry_obj.get("structure")
        if isinstance(struct, dict) and any("stroke_indices" in c for c in struct.get("components", [])):
            return True
        ch_str = str(entry_obj.get("char") or "")
        sp = strokes_dir / f"{ch_str}.json"
        if not sp.exists():
            return False
        try:
            raw_sp = sp.read_text(encoding="utf-8")
            return '"semanticStrokes"' in raw_sp or '"phoneticStrokes"' in raw_sp
        except OSError:
            return False

    w234_entries = (*waves["wave2"], *waves["wave3"], *waves["wave4"])
    w234_without_stroke_indices = sum(1 for e in w234_entries if not _has_w234_stroke_colors(e))
    metrics["writing"] = {
        "missing_stroke_json_count": len(missing_stroke_files),
        "waves_2_4_without_stroke_indices": w234_without_stroke_indices,
    }
    if missing_stroke_files:
        findings.append(
            AuditFinding(
                id="MISSING_STROKE_JSON",
                severity="CRITICAL",
                category="writing_assets",
                title=f"Thiếu {len(missing_stroke_files)} tệp JSON nét viết trong app/public/data/strokes/",
                detail="Người học không thể tập viết Hanzi Writer cho các chữ bị thiếu tệp nét.",
                evidence={"sample_missing": missing_stroke_files[:20]},
            )
        )
    # Only flag MEDIUM if more than 20% of Wave 2-4 lacks stroke coloring (remaining ~7% are single-body/monolithic chars)
    if len(w234_entries) > 0 and w234_without_stroke_indices > len(w234_entries) * 0.20:
        findings.append(
            AuditFinding(
                id="MISSING_STROKE_INDICES_WAVES_2_4",
                severity="MEDIUM",
                category="writing_pedagogy",
                title=f"{w234_without_stroke_indices}/{len(w234_entries)} chữ Chặng 2–4 thiếu stroke_indices để tô màu nét theo bộ kiện",
                detail="Khi tập viết Chặng 2–4, app chưa tô màu phân tách Nghĩa phù / Thanh phù như Chặng 1.",
                evidence={"count": w234_without_stroke_indices},
            )
        )

    # ------------------------------------------------------------------
    # CHECK 9: Bundle Integrity (<= 400 KB, UTF-8 NFC, Zero Duplicates)
    # ------------------------------------------------------------------
    seen_chars: Set[str] = set()
    dup_chars: List[str] = []
    for _, e in all_entries:
        ch = e.get("char", "")
        if ch in seen_chars:
            dup_chars.append(ch)
        seen_chars.add(ch)

    oversized_files: List[Dict[str, Any]] = []
    non_nfc_files: List[str] = []
    if data_dir.exists():
        for jf in sorted(data_dir.glob("*.json")):
            size = jf.stat().st_size
            if size > MAX_PUBLIC_JSON_BYTES:
                oversized_files.append({"file": jf.name, "bytes": size})
            raw = jf.read_bytes()
            if raw.startswith(b"\xef\xbb\xbf"):
                non_nfc_files.append(f"{jf.name} (BOM)")
            else:
                try:
                    txt = raw.decode("utf-8")
                    if txt != unicodedata.normalize("NFC", txt):
                        non_nfc_files.append(f"{jf.name} (non-NFC)")
                except UnicodeDecodeError:
                    non_nfc_files.append(f"{jf.name} (invalid UTF-8)")

    metrics["bundle_integrity"] = {
        "unique_characters": len(seen_chars),
        "duplicate_characters": len(dup_chars),
        "oversized_json_files": len(oversized_files),
        "non_nfc_or_bom_files": len(non_nfc_files),
        "malformed_json_files": len(malformed_json_files),
    }

    if malformed_json_files:
        findings.append(
            AuditFinding(
                id="MALFORMED_JSON_FILE",
                severity="CRITICAL",
                category="bundle_integrity",
                title=f"Phát hiện {len(malformed_json_files)} tệp JSON lỗi cú pháp hoặc không đọc được",
                detail="Tệp JSON bị hỏng cú pháp sẽ làm gãy quá trình nạp dữ liệu ứng dụng.",
                evidence={"files": malformed_json_files[:15]},
            )
        )

    if dup_chars:
        findings.append(
            AuditFinding(
                id="DUPLICATE_CHARACTERS",
                severity="CRITICAL",
                category="bundle_integrity",
                title=f"Phát hiện {len(dup_chars)} chữ trùng lặp giữa các chặng",
                detail="Kho chữ công khai không được chứa mã chữ trùng lặp giữa các chặng.",
                evidence={"duplicates": dup_chars[:20]},
            )
        )
    if oversized_files or non_nfc_files:
        findings.append(
            AuditFinding(
                id="BUNDLE_RULE_VIOLATION",
                severity="CRITICAL",
                category="bundle_integrity",
                title="Vi phạm giới hạn <= 400 KB hoặc chuẩn UTF-8 NFC trong app/public/data/",
                detail="Tệp JSON công khai vi phạm Rule 04 hoặc Rule 05.",
                evidence={"oversized": oversized_files, "non_nfc": non_nfc_files},
            )
        )

    counts = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "INFO": 0}
    for f in findings:
        counts[f.severity] = counts.get(f.severity, 0) + 1

    summary = {
        "total_findings": len(findings),
        "severity_counts": counts,
        "strict_gate_pass": counts["CRITICAL"] == 0,
    }

    return VerificationReport(
        generated_at_utc=dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        workspace_root=str(root),
        summary=summary,
        metrics=metrics,
        findings=findings,
    )


def render_markdown_report(report: VerificationReport) -> str:
    sc = report.summary["severity_counts"]
    lines: List[str] = [
        "# Báo Cáo Kiểm Toán & Xác Minh Độc Lập (`hanzi-fact-verifier`)",
        "",
        f"- **Thời điểm chạy (UTC):** `{report.generated_at_utc}`",
        f"- **Tổng số chữ quét thực tế:** **{report.metrics['total_characters']}** (`wave1={report.metrics['wave_counts']['wave1']}`, `wave2={report.metrics['wave_counts']['wave2']}`, `wave3={report.metrics['wave_counts']['wave3']}`, `wave4={report.metrics['wave_counts']['wave4']}`)",
        f"- **Tổng lỗ hổng phát hiện:** **{report.summary['total_findings']}** (`CRITICAL={sc['CRITICAL']}`, `HIGH={sc['HIGH']}`, `MEDIUM={sc['MEDIUM']}`, `INFO={sc['INFO']}`)",
        f"- **Strict Release Gate (`CRITICAL == 0`):** **{'PASS' if report.summary['strict_gate_pass'] else 'FAIL'}**",
        "",
        "## Danh Sách Lỗ Hổng Thực Tế",
        "",
        "| Mức độ | Mã lỗi | Hạng mục | Mô tả ngắn |",
        "|---|---|---|---|",
    ]
    for f in report.findings:
        lines.append(f"| `{f.severity}` | `{f.id}` | `{f.category}` | {f.title} |")

    lines.extend(["", "## Chi Tiết & Bằng Chứng Đo Đạc", ""])
    for f in report.findings:
        lines.append(f"### [{f.severity}] `{f.id}` — {f.title}")
        lines.append(f"- **Chi tiết:** {f.detail}")
        if f.evidence:
            ev_json = json.dumps(f.evidence, ensure_ascii=False, indent=2)
            lines.append("- **Bằng chứng:**")
            lines.append("```json")
            lines.append(ev_json)
            lines.append("```")
        lines.append("")

    return unicodedata.normalize("NFC", "\n".join(lines))


def write_reports(report: VerificationReport, root: Path) -> Tuple[Path, Path]:
    out_dir = root / "reports" / "audit"
    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / "latest_verification_report.json"
    md_path = out_dir / "latest_verification_report.md"

    payload = {
        "generated_at_utc": report.generated_at_utc,
        "workspace_root": report.workspace_root,
        "summary": report.summary,
        "metrics": report.metrics,
        "findings": [asdict(f) for f in report.findings],
    }
    json_text = unicodedata.normalize("NFC", json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    json_path.write_text(json_text, encoding="utf-8")
    md_path.write_text(render_markdown_report(report), encoding="utf-8")
    return json_path, md_path


def main(argv: List[str] | None = None) -> int:
    _ensure_utf8_stdio()
    parser = argparse.ArgumentParser(description="Independent fact-verification & bug-hunting audit (hanzi-fact-verifier).")
    parser.add_argument("--root", default=str(Path(__file__).resolve().parent.parent.parent), help="Workspace root path.")
    parser.add_argument("--write-report", action="store_true", help="Write JSON & Markdown reports to reports/audit/.")
    parser.add_argument("--strict", action="store_true", help="Exit with code 1 if any CRITICAL finding exists.")
    args = parser.parse_args(argv)

    root = Path(args.root).resolve()
    report = run_verification(root)

    if args.write_report:
        jp, mp = write_reports(report, root)
        print(f"Wrote verification reports: {jp} and {mp}")

    sc = report.summary["severity_counts"]
    print(
        f"Fact Verification Summary: total={report.summary['total_findings']} "
        f"(CRITICAL={sc['CRITICAL']}, HIGH={sc['HIGH']}, MEDIUM={sc['MEDIUM']}, INFO={sc['INFO']}) "
        f"| chars={report.metrics['total_characters']}"
    )
    for f in report.findings:
        print(f"  [{f.severity}] {f.id}: {f.title}")

    if args.strict and not report.summary["strict_gate_pass"]:
        print("STRICT GATE: FAIL (unresolved CRITICAL findings)")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
