"""CJKVI-IDS parser and Vietnamese geometric layout mapper.

Supports all 16 Unicode 15.1 Ideographic Description Characters (U+2FF0-U+2FFF),
CJKVI regional tags (e.g., [G], [T], [V]), and unencoded entity placeholders (e.g., &CDP-8BB0;).
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from typing import Dict, List, Tuple


class IDSParseError(ValueError):
    """Raised when an Ideographic Description Sequence is malformed or incomplete."""


# (arity, Vietnamese human-friendly layout label) — Unicode U+2FF0..U+2FFF
IDS_OPERATORS: Dict[str, Tuple[int, str]] = {
    "⿰": (2, "Trái – Phải (⿰)"),
    "⿱": (2, "Trên – Dưới (⿱)"),
    "⿲": (3, "Trái – Giữa – Phải (⿲)"),
    "⿳": (3, "Trên – Giữa – Dưới (⿳)"),
    "⿴": (2, "Bao kín 4 phía (⿴)"),
    "⿵": (2, "Bao phía trên (⿵)"),
    "⿶": (2, "Bao phía dưới (⿶)"),
    "⿷": (2, "Bao bên trái (⿷)"),
    "⿸": (2, "Bao trên – trái (⿸)"),
    "⿹": (2, "Bao trên – phải (⿹)"),
    "⿺": (2, "Bao dưới – trái (⿺)"),
    "⿻": (2, "Lồng / Đan chéo nhau (⿻)"),
    "⿼": (2, "Bao bên phải (⿼)"),
    "⿽": (2, "Bao dưới – phải (⿽)"),
    "⿾": (1, "Lật gương ngang (⿾)"),
    "⿿": (1, "Xoay chữ (⿿)"),
}

_REGION_TAG_RE = re.compile(r"\[[A-Z]+\]$")
_TOKEN_RE = re.compile(r"&[^;\s&]+;|\{[0-9]+\}|.", re.DOTALL)
_RESERVED_SYNTAX_CHARS = frozenset("&;{}[]")


@dataclass(frozen=True)
class IDSNode:
    """AST node representing either an IDS operator with children or a leaf component."""

    symbol: str
    is_operator: bool
    layout_vi: str
    children: Tuple["IDSNode", ...] = field(default_factory=tuple)

    def to_dict(self) -> Dict[str, object]:
        return {
            "symbol": self.symbol,
            "is_operator": self.is_operator,
            "layout_vi": self.layout_vi,
            "children": [child.to_dict() for child in self.children],
        }

    def leaf_components(self) -> List[str]:
        if not self.is_operator:
            return [self.symbol]
        leaves: List[str] = []
        for child in self.children:
            leaves.extend(child.leaf_components())
        return leaves


def strip_region_tag(raw_ids: str) -> Tuple[str, str | None]:
    """Strip an optional trailing CJKVI regional tag such as [G], [T], [V]."""
    cleaned = unicodedata.normalize("NFC", raw_ids.strip())
    match = _REGION_TAG_RE.search(cleaned)
    if match:
        return cleaned[: match.start()].strip(), match.group(0)
    return cleaned, None


def tokenize_ids(ids_expr: str) -> List[str]:
    """Tokenize an IDS string into operators, single Unicode codepoints, or &entity;/{n} tokens."""
    if not ids_expr:
        raise IDSParseError("IDS expression is empty.")
    if any(ch.isspace() for ch in ids_expr):
        raise IDSParseError(f"IDS expression contains unexpected whitespace: {ids_expr!r}")
    tokens = _TOKEN_RE.findall(ids_expr)
    for tok in tokens:
        if len(tok) == 1 and (tok in _RESERVED_SYNTAX_CHARS or unicodedata.category(tok).startswith("C")):
            raise IDSParseError(f"Invalid or unclosed syntax token {tok!r} in IDS expression {ids_expr!r}.")
    return tokens


def parse_ids(raw_ids: str) -> IDSNode:
    """Parse a CJKVI-IDS string into a validated IDSNode tree.

    Raises IDSParseError if the sequence is empty, has missing operands, or trailing tokens.
    """
    if not isinstance(raw_ids, str):
        raise IDSParseError("IDS input must be a string.")

    expr, _ = strip_region_tag(raw_ids)
    tokens = tokenize_ids(expr)
    pos = 0

    def _parse_node() -> IDSNode:
        nonlocal pos
        if pos >= len(tokens):
            raise IDSParseError(f"Unexpected end of IDS expression in {raw_ids!r}.")
        tok = tokens[pos]
        pos += 1
        if tok in IDS_OPERATORS:
            arity, label_vi = IDS_OPERATORS[tok]
            children = tuple(_parse_node() for _ in range(arity))
            return IDSNode(symbol=tok, is_operator=True, layout_vi=label_vi, children=children)
        return IDSNode(
            symbol=tok,
            is_operator=False,
            layout_vi="Chữ đơn (không tách tiếp)",
            children=(),
        )

    root = _parse_node()
    if pos != len(tokens):
        extra = "".join(tokens[pos:])
        raise IDSParseError(
            f"Trailing unparsed tokens {extra!r} in IDS expression {raw_ids!r}."
        )
    return root


def describe_ids_layout_vi(raw_ids: str) -> str:
    """Return the Vietnamese human-readable layout description for an IDS expression."""
    node = parse_ids(raw_ids)
    return node.layout_vi


def extract_components(raw_ids: str) -> List[str]:
    """Extract ordered leaf component symbols from a valid IDS expression."""
    return parse_ids(raw_ids).leaf_components()
