import json
import unittest
import unicodedata
from pathlib import Path

from scripts.curate.build_typing_index import (
    encode_medians_hex,
    normalize_pinyin_plain,
    to_xiaohe,
)

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "app" / "public" / "data"


class TypingIndexTest(unittest.TestCase):
    def test_files_exist_under_400kb_and_utf8_nfc(self) -> None:
        for fname in ("typing_index.json", "handwriting_index.json"):
            path = DATA_DIR / fname
            self.assertTrue(path.exists(), f"Missing {path}")
            size_kb = path.stat().st_size / 1024.0
            self.assertLessEqual(size_kb, 400.0, f"{fname} exceeds 400 KB: {size_kb:.2f} KB")
            raw = path.read_bytes()
            self.assertFalse(raw.startswith(b"\xef\xbb\xbf"), f"{fname} has UTF-8 BOM")
            text = raw.decode("utf-8")
            self.assertEqual(text, unicodedata.normalize("NFC", text), f"{fname} not NFC")

    def test_typing_index_coverage_and_xiaohe(self) -> None:
        data = json.loads((DATA_DIR / "typing_index.json").read_text(encoding="utf-8"))
        self.assertEqual(data["total_chars"], 2500)
        self.assertEqual(len(data["chars"]), 2500)
        self.assertGreater(len(data["compounds"]), 100)
        self.assertGreater(len(data["sentences"]), 20)

        # Verify Xiaohe Shuangpin mappings
        expected = {
            "qing": "qy",
            "zhong": "vs",
            "shui": "uv",
            "chi": "ii",
            "lv": "lv",
            "nv": "nv",
            "xue": "xt",
            "an": "an",
            "ang": "ah",
        }
        # Note: in Xiaohe, ing -> k, uan -> r, un -> y
        expected["qing"] = "qk"
        for syl, code in expected.items():
            self.assertEqual(to_xiaohe(syl), code, f"Xiaohe mismatch for {syl}")

        # Verify Vietnamese synonym groups exist for common chars
        groups = data["meaning_groups"]
        self.assertTrue(any("看" in v for v in groups.values()))
        self.assertTrue(any("大" in v for v in groups.values()))
        self.assertTrue(any("说" in v for v in groups.values()))

    def test_handwriting_index_hex_encoding(self) -> None:
        hw = json.loads((DATA_DIR / "handwriting_index.json").read_text(encoding="utf-8"))
        self.assertEqual(hw["total_chars"], 2500)
        entries = hw["entries"]
        self.assertEqual(len(entries), 2500)
        for ch, hex_str in entries.items():
            self.assertGreater(len(hex_str), 0, f"Empty strokes for {ch}")
            self.assertEqual(len(hex_str) % 6, 0, f"Invalid hex length for {ch}: {len(hex_str)}")
            int(hex_str, 16)

        # Verify Y-inversion preserves top-to-bottom order for 二 (top stroke y < bottom stroke y)
        er_hex = entries["二"]
        y_top = int(er_hex[1], 16)
        y_bot = int(er_hex[7], 16)
        self.assertLess(y_top, y_bot, "Top stroke of 二 should have smaller canvas Y than bottom stroke")

        # Verify plain normalization
        plain, tone = normalize_pinyin_plain("lǜ")
        self.assertEqual((plain, tone), ("lv", 4))

        # Verify encode_medians_hex handles empty cleanly
        self.assertEqual(encode_medians_hex([]), "")


if __name__ == "__main__":
    unittest.main()
