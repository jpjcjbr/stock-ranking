"""Fetch Fundamentus, validate the data and write data/latest.json + daily CSV.

Run with:  python -m scraper.main
"""

from __future__ import annotations

import csv
import io
import json
import logging
import os
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path
from typing import Callable
from zoneinfo import ZoneInfo

from scraper.fetch import fetch_html
from scraper.parse import COLUMNS, PermanentParseError, filter_active, parse_table

log = logging.getLogger("scraper")

MIN_ROWS = 200
ATTEMPTS = 5


class TooFewRowsError(Exception):
    """The page parsed, but had too few active stocks to be trusted."""


def default_wait(attempt: int) -> None:
    """Sleep 30, 60, 120, 240 seconds after attempts 1..4."""
    time.sleep(30 * 2 ** (attempt - 1))


def _write_atomic(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as fh:
            fh.write(text)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def _to_json(payload: dict) -> str:
    """Strict JSON: NaN/Infinity raise ValueError instead of producing invalid JSON."""
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def build_outputs(html: str, out_dir: Path, today: str, min_rows: int = MIN_ROWS) -> int:
    """Parse and validate everything first; only then write files. Returns rows written."""
    rows = filter_active(parse_table(html))
    if len(rows) < min_rows:
        raise TooFewRowsError(f"Only {len(rows)} active rows (minimum {min_rows})")

    payload = {"updated_at": today, "columns": COLUMNS, "rows": rows}
    json_text = _to_json(payload)

    keys = [c["key"] for c in COLUMNS]
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=keys, lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)

    out_dir = Path(out_dir)
    _write_atomic(out_dir / "history" / f"{today}.csv", buf.getvalue())
    _write_atomic(out_dir / "latest.json", json_text)
    return len(rows)


def run_with_retries(
    fetch: Callable[[], str],
    out_dir: Path,
    today: str,
    attempts: int = ATTEMPTS,
    wait: Callable[[int], None] = default_wait,
    min_rows: int = MIN_ROWS,
) -> int:
    """Try fetch -> parse -> validate -> write up to `attempts` times in total."""
    for attempt in range(1, attempts + 1):
        try:
            n = build_outputs(fetch(), out_dir, today, min_rows=min_rows)
            log.info("Attempt %d/%d succeeded: %d rows written", attempt, attempts, n)
            return n
        except PermanentParseError as exc:
            log.error("Page content is wrong (%s); not retrying", exc)
            raise
        except Exception as exc:
            log.warning("Attempt %d/%d failed: %s", attempt, attempts, exc)
            if attempt == attempts:
                raise
            wait(attempt)
    raise AssertionError("unreachable")


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    today = datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()
    try:
        run_with_retries(fetch_html, Path("data"), today)
    except Exception as exc:
        log.error("Update failed, previous data kept: %s", exc)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
