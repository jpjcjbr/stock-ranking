import json

import pytest
import requests

from scraper.main import TooFewRowsError, build_outputs, run_with_retries
from scraper.parse import COLUMNS, MalformedDataError, ParseError, UnknownHeaderError


def test_build_outputs_writes_json_and_csv(tmp_path, fixture_html):
    n = build_outputs(fixture_html, tmp_path, "2026-12-09", min_rows=1)
    data = json.loads((tmp_path / "latest.json").read_text(encoding="utf-8"))
    assert n == 3 and data["updated_at"] == "2026-12-09"
    assert data["columns"] == COLUMNS and len(data["rows"]) == 3
    csv_text = (tmp_path / "history" / "2026-12-09.csv").read_text(encoding="utf-8")
    assert csv_text.splitlines()[0].startswith("ticker,cotacao,pl")
    assert len(csv_text.strip().splitlines()) == 4


def test_too_few_rows_leaves_existing_files(tmp_path, fixture_html):
    (tmp_path / "latest.json").write_text('{"old": true}', encoding="utf-8")
    with pytest.raises(TooFewRowsError):
        build_outputs(fixture_html, tmp_path, "2026-12-09")  # default min_rows=200
    assert json.loads((tmp_path / "latest.json").read_text())["old"] is True
    assert not (tmp_path / "history").exists()


def test_error_page_leaves_existing_files(tmp_path):
    (tmp_path / "latest.json").write_text('{"old": true}', encoding="utf-8")
    with pytest.raises(ParseError):
        build_outputs("<html>Erro</html>", tmp_path, "2026-12-09", min_rows=1)
    assert json.loads((tmp_path / "latest.json").read_text())["old"] is True


def test_retries_until_success(tmp_path, fixture_html):
    calls, waits = [], []

    def fetch():
        calls.append(1)
        if len(calls) < 4:
            raise requests.ConnectionError("boom")
        return fixture_html

    n = run_with_retries(fetch, tmp_path, "2026-12-09", wait=waits.append, min_rows=1)
    assert n == 3
    assert len(calls) == 4 and waits == [1, 2, 3]


def test_gives_up_after_five_attempts(tmp_path):
    calls = []

    def fetch():
        calls.append(1)
        return "<html>Erro</html>"

    with pytest.raises(ParseError):
        run_with_retries(fetch, tmp_path, "2026-12-09", wait=lambda n: None, min_rows=1)
    assert len(calls) == 5 and not (tmp_path / "latest.json").exists()


def test_unknown_header_is_not_retried(tmp_path, fixture_html):
    calls = []

    def fetch():
        calls.append(1)
        return fixture_html.replace(">PSR<", ">Novo Header<")

    with pytest.raises(UnknownHeaderError):
        run_with_retries(fetch, tmp_path, "2026-12-09", wait=lambda n: None, min_rows=1)
    assert len(calls) == 1


def test_malformed_cell_is_not_retried(tmp_path, fixture_html):
    calls = []

    def fetch():
        calls.append(1)
        return fixture_html.replace("<td>38,50</td>", "<td>abc</td>", 1)

    with pytest.raises(MalformedDataError):
        run_with_retries(fetch, tmp_path, "2026-12-09", wait=lambda n: None, min_rows=1)
    assert len(calls) == 1


def test_nan_never_reaches_json(tmp_path, fixture_html):
    import scraper.main as m

    rows = [{c["key"]: None for c in COLUMNS} | {"ticker": "X", "cotacao": float("nan"), "liq_2meses": 1.0}]
    with pytest.raises(ValueError):
        m._to_json({"updated_at": "2026-12-09", "columns": COLUMNS, "rows": rows})
