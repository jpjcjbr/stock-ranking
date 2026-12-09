import pytest

from scraper.parse import (
    COLUMNS,
    ParseError,
    UnknownHeaderError,
    filter_active,
    parse_br_number,
    parse_table,
)


def test_parse_br_number():
    assert parse_br_number("1.083.050.000,00") == 1083050000.0
    assert parse_br_number("-13,50%") == -13.5
    assert parse_br_number("0,000") == 0.0
    assert parse_br_number("-") is None
    assert parse_br_number("") is None


def test_parse_table_maps_all_columns(fixture_html):
    rows = parse_table(fixture_html)
    assert [r["ticker"] for r in rows] == ["PETR4", "MNSA3", "IVTT3", "XPTO3"]
    assert set(rows[0]) == {c["key"] for c in COLUMNS}
    assert rows[0]["cotacao"] == 38.5
    assert rows[0]["patrim_liq"] == 400000000000.0
    assert rows[1]["mrg_ebit"] == -208.15
    assert rows[1]["patrim_liq"] == -9105000.0
    assert rows[3]["pl"] is None and rows[3]["roe"] is None


def test_filter_active_drops_zero_price_or_liquidity(fixture_html):
    active = filter_active(parse_table(fixture_html))
    assert [r["ticker"] for r in active] == ["PETR4", "MNSA3", "XPTO3"]


def test_unknown_header_raises(fixture_html):
    with pytest.raises(UnknownHeaderError, match="Novo Header"):
        parse_table(fixture_html.replace(">PSR<", ">Novo Header<"))


def test_missing_table_raises():
    with pytest.raises(ParseError):
        parse_table("<html><body>Erro</body></html>")


def test_header_with_br_and_no_space_still_matches(fixture_html):
    html = fixture_html.replace(">Dív.Líq/ Patrim.<", ">Dív.Líq/<br>Patrim.<").replace(
        ">Mrg Bruta<", ">Mrg<br>Bruta<"
    )
    rows = parse_table(html)
    assert rows[0]["div_liq_patrim"] == 0.85 and rows[0]["mrg_bruta"] == 52.1
