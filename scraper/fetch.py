"""Download the Fundamentus results page."""

from __future__ import annotations

import requests

SOURCE_URL = "https://www.fundamentus.com.br/resultado.php"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
}


def fetch_html(url: str = SOURCE_URL, timeout: int = 60) -> str:
    """Return the page as text. Raises requests.HTTPError on a non-200 reply."""
    resp = requests.get(url, headers=HEADERS, timeout=timeout)
    resp.raise_for_status()
    resp.encoding = "ISO-8859-1"
    return resp.text
