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

# Fundamentus prints these with 3 decimals ("0,987").
_THREE_DECIMALS = {"psr", "p_ativo"}

# Valuation ratios where Fundamentus shows "0,00" when it has no value.
ZERO_MEANS_MISSING = {
    "pl", "pvp", "psr", "p_ativo", "p_cap_giro", "p_ebit",
    "p_ativ_circ_liq", "ev_ebit", "ev_ebitda",
}

COLUMNS: list[dict] = [
    {"key": key, "label": label, "kind": kind}
    | ({"decimals": 3} if key in _THREE_DECIMALS else {})
    for label, key, kind in _COLUMN_SPEC
]


class ParseError(Exception):
    """The page could not be turned into the expected table."""


class PermanentParseError(ParseError):
    """The page has the table, but its content is wrong; retrying won't help."""


class UnknownHeaderError(PermanentParseError):
    """The table has a header we don't recognise (the site changed)."""


class MalformedDataError(PermanentParseError):
    """A header is missing, a row has the wrong number of cells, or a cell isn't a number."""


_NUMBER_RE = re.compile(r"^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$")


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
    if not _NUMBER_RE.match(s):
        raise MalformedDataError(f"Not a number: {text!r}")
    return float(s.replace(".", "").replace(",", "."))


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
        raise MalformedDataError(f"Missing column header(s): {', '.join(missing)}")
    columns = [_LABEL_TO_COLUMN[k] for k in keys]

    rows: list[dict] = []
    for tr in table.xpath(".//tbody/tr"):
        cells = [_norm(td.text_content()) for td in tr.xpath("./td")]
        if len(cells) != len(columns):
            raise MalformedDataError(
                f"Row has {len(cells)} cells, expected {len(columns)}: {cells[:1]}"
            )
        row = {}
        for col, cell in zip(columns, cells):
            if col["kind"] == "text":
                row[col["key"]] = cell
                continue
            value = parse_br_number(cell)
            if value == 0 and col["key"] in ZERO_MEANS_MISSING:
                value = None
            row[col["key"]] = value
        rows.append(row)
    return rows


def filter_active(rows: list[dict]) -> list[dict]:
    """Keep only stocks that have a price and were traded in the last 2 months."""
    return [r for r in rows if r.get("cotacao") and r.get("liq_2meses")]
