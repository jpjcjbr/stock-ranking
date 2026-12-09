"""Parse the Fundamentus results table (resultado.php) into plain dicts."""

from __future__ import annotations

import re

from lxml import html as lxml_html

# (source header, key, kind) in the order Fundamentus shows them.
_COLUMN_SPEC = [
    ("Papel", "ticker", "text"),
    ("Cotação", "cotacao", "money"),
    ("P/L", "pl", "number"),
    ("P/VP", "pvp", "number"),
    ("PSR", "psr", "number"),
    ("Div.Yield", "div_yield", "percent"),
    ("P/Ativo", "p_ativo", "number"),
    ("P/Cap.Giro", "p_cap_giro", "number"),
    ("P/EBIT", "p_ebit", "number"),
    ("P/Ativ Circ.Liq", "p_ativ_circ_liq", "number"),
    ("EV/EBIT", "ev_ebit", "number"),
    ("EV/EBITDA", "ev_ebitda", "number"),
    ("Mrg Bruta", "mrg_bruta", "percent"),
    ("Mrg Ebit", "mrg_ebit", "percent"),
    ("Mrg. Líq.", "mrg_liq", "percent"),
    ("Liq. Corr.", "liq_corr", "number"),
    ("ROIC", "roic", "percent"),
    ("ROE", "roe", "percent"),
    ("Liq.2meses", "liq_2meses", "money"),
    ("Patrim. Líq", "patrim_liq", "money"),
    ("Dív.Líq/ Patrim.", "div_liq_patrim", "number"),
    ("Cresc. Rec.5a", "cresc_rec_5a", "percent"),
]

COLUMNS: list[dict] = [
    {"key": key, "label": label, "kind": kind} for label, key, kind in _COLUMN_SPEC
]


class ParseError(Exception):
    """The page could not be turned into the expected table."""


class UnknownHeaderError(ParseError):
    """The table has a header we don't recognise (the site changed)."""


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _match_key(text: str) -> str:
    """Headers are compared with all whitespace removed, so '<br>' or extra spaces don't matter."""
    return re.sub(r"\s+", "", text)


_LABEL_TO_COLUMN = {_match_key(c["label"]): c for c in COLUMNS}


def parse_br_number(text: str) -> float | None:
    """'1.083,05' -> 1083.05, '-13,50%' -> -13.5, '' or '-' -> None."""
    s = _norm(text or "").replace("%", "").strip()
    if s in ("", "-"):
        return None
    s = s.replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError as exc:
        raise ParseError(f"Not a number: {text!r}") from exc


def parse_table(html: str) -> list[dict]:
    try:
        doc = lxml_html.fromstring(html)
    except Exception as exc:  # empty or unparseable document
        raise ParseError(f"Could not parse HTML: {exc}") from exc

    tables = doc.xpath('//table[@id="resultado"]')
    if not tables:
        raise ParseError("Results table (id='resultado') not found in page")
    table = tables[0]

    headers = [_norm(th.text_content()) for th in table.xpath(".//thead//th")]
    keys = [_match_key(h) for h in headers]
    unknown = [h for h, k in zip(headers, keys) if k not in _LABEL_TO_COLUMN]
    if unknown:
        raise UnknownHeaderError(f"Unknown column header(s): {', '.join(unknown)}")
    missing = [c["label"] for c in COLUMNS if _match_key(c["label"]) not in keys]
    if missing:
        raise ParseError(f"Missing column header(s): {', '.join(missing)}")
    columns = [_LABEL_TO_COLUMN[k] for k in keys]

    rows: list[dict] = []
    for tr in table.xpath(".//tbody/tr"):
        cells = [_norm(td.text_content()) for td in tr.xpath("./td")]
        if len(cells) != len(columns):
            raise ParseError(
                f"Row has {len(cells)} cells, expected {len(columns)}: {cells[:1]}"
            )
        row = {}
        for col, cell in zip(columns, cells):
            row[col["key"]] = cell if col["kind"] == "text" else parse_br_number(cell)
        rows.append(row)
    return rows


def filter_active(rows: list[dict]) -> list[dict]:
    """Keep only stocks that have a price and were traded in the last 2 months."""
    return [r for r in rows if r.get("cotacao") and r.get("liq_2meses")]
