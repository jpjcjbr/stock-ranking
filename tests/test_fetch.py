import requests

from scraper import fetch
from scraper.parse import parse_table


def test_fetch_decodes_iso_8859_1(monkeypatch, fixture_html):
    def fake_get(url, headers, timeout):
        resp = requests.Response()
        resp.status_code = 200
        resp._content = fixture_html.encode("iso-8859-1")
        resp.headers["Content-Type"] = "text/html"  # no charset, like the real site
        return resp

    monkeypatch.setattr(fetch.requests, "get", fake_get)
    rows = parse_table(fetch.fetch_html())
    assert rows[0]["cotacao"] == 38.5 and rows[0]["mrg_liq"] == 18.2
