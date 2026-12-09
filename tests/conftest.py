from pathlib import Path

import pytest

FIXTURE_PATH = Path(__file__).parent / "fixtures" / "resultado_sample.html"


@pytest.fixture
def fixture_html() -> str:
    return FIXTURE_PATH.read_text(encoding="utf-8")
