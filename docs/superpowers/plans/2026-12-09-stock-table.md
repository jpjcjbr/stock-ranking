# Stock Table Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a daily-updated, sortable table of Brazilian stocks from Fundamentus, served on GitHub Pages.

**Architecture:** A Python package `scraper/` downloads and parses `resultado.php` and writes `data/latest.json` plus `data/history/YYYY-MM-DD.csv`. A GitHub Actions cron job runs it on weekdays and commits the new data. A static page (`index.html`, `app.js`, `table.js`) at the repo root reads `data/latest.json` and renders the table.

**Tech Stack:** Python 3.12 (requests, pandas, lxml, pytest), vanilla JS (tested with `node --test`), GitHub Actions, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-09-stock-ranking-design.md`

## Global Constraints

- Source URL: `https://www.fundamentus.com.br/resultado.php`. Decode as ISO-8859-1. Send a browser-like `User-Agent`.
- Active row: `cotacao != 0` and `liq_2meses != 0`.
- Minimum active rows to publish: 200. Fewer than that → raise, and write nothing.
- Schedule: cron `0 22 * * 1-5` (19:00 Brasília) plus `workflow_dispatch`.
- No front-end build step and no JS libraries.
- Numbers display in pt-BR format. Null displays as `–`.

## Column map (exact, in order)

| Label (source header) | key | kind |
|---|---|---|
| Papel | ticker | text |
| Cotação | cotacao | money |
| P/L | pl | number |
| P/VP | pvp | number |
| PSR | psr | number |
| Div.Yield | div_yield | percent |
| P/Ativo | p_ativo | number |
| P/Cap.Giro | p_cap_giro | number |
| P/EBIT | p_ebit | number |
| P/Ativ Circ.Liq | p_ativ_circ_liq | number |
| EV/EBIT | ev_ebit | number |
| EV/EBITDA | ev_ebitda | number |
| Mrg Bruta | mrg_bruta | percent |
| Mrg Ebit | mrg_ebit | percent |
| Mrg. Líq. | mrg_liq | percent |
| Liq. Corr. | liq_corr | number |
| ROIC | roic | percent |
| ROE | roe | percent |
| Liq.2meses | liq_2meses | money |
| Patrim. Líq | patrim_liq | money |
| Dív.Líq/ Patrim. | div_liq_patrim | number |
| Cresc. Rec.5a | cresc_rec_5a | percent |

Headers are matched after collapsing whitespace.

## Review Focus

1. Cells that are blank or `-` → `null`, never 0 and never a crash. On the page they sort last in both directions.
2. Negative values (`-13,50%`, `-9.105.000,00`) parse with the correct sign.
3. Fundamentus returns an error page or a page without the table → the job fails and `data/latest.json` is left unchanged.
4. A renamed or new column header → the job fails loudly with the unknown header in the error message.
5. Ticker search ignores case and surrounding spaces (`" petr "` matches `PETR4`).

---

### Task 1: Parsing (`scraper/parse.py`)

**Files:**
- Create: `scraper/__init__.py`, `scraper/parse.py`, `tests/test_parse.py`, `tests/fixtures/resultado_sample.html`, `requirements.txt`, `.gitignore`

**Interfaces:**
- Produces: `COLUMNS: list[dict]` (keys `key`, `label`, `kind`, in the column map order); `parse_br_number(text: str) -> float | None`; `parse_table(html: str) -> list[dict]` (one dict per row with every column key; ticker is a str); `filter_active(rows: list[dict]) -> list[dict]`; `class ParseError(Exception)`; `class UnknownHeaderError(ParseError)` (raised for an unrecognized header).

- [ ] **Step 1: Write the fixture and the failing tests.** The fixture is a minimal `<table id="resultado">` with the exact 22 headers and 4 rows: `PETR4` (normal values), `MNSA3` (negative values, e.g. `-208,15%`, `-9.105.000,00`), `IVTT3` (`cotacao` `0,00`), and `XPTO3` with `-` in `P/L` and a blank `ROE`. Tests:

```python
def test_parse_br_number():
    assert parse_br_number("1.083.050.000,00") == 1083050000.0
    assert parse_br_number("-13,50%") == -13.5
    assert parse_br_number("0,000") == 0.0
    assert parse_br_number("-") is None
    assert parse_br_number("") is None

def test_parse_table_maps_all_columns():
    rows = parse_table(FIXTURE)
    assert [r["ticker"] for r in rows] == ["PETR4", "MNSA3", "IVTT3", "XPTO3"]
    assert set(rows[0]) == {c["key"] for c in COLUMNS}
    assert rows[1]["mrg_ebit"] == -208.15
    assert rows[3]["pl"] is None and rows[3]["roe"] is None

def test_filter_active_drops_zero_price_or_liquidity():
    assert [r["ticker"] for r in filter_active(parse_table(FIXTURE))] == ["PETR4", "MNSA3", "XPTO3"]

def test_unknown_header_raises():
    with pytest.raises(UnknownHeaderError, match="Novo Header"):
        parse_table(FIXTURE.replace("PSR", "Novo Header"))

def test_missing_table_raises():
    with pytest.raises(ParseError):
        parse_table("<html><body>Erro</body></html>")
```

(For MNSA3, set `liq_2meses` non-zero in the fixture so it counts as active.)

- [ ] **Step 2: Run `python -m pytest tests/test_parse.py -v`.** Expected: FAIL (module not found).
- [ ] **Step 3: Implement `scraper/parse.py`.** Read the table with `pandas.read_html(StringIO(html), attrs={"id": "resultado"}, converters=str for every column)` (or lxml). Catch "no tables" and raise `ParseError`. Check headers against the column map after collapsing whitespace. `requirements.txt`: `requests`, `pandas`, `lxml`, `pytest`.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: parse Fundamentus results table`.

### Task 2: Fetching and writing output (`scraper/fetch.py`, `scraper/main.py`)

**Files:**
- Create: `scraper/fetch.py`, `scraper/main.py`, `tests/test_main.py`

**Interfaces:**
- Consumes: Task 1's `parse_table`, `filter_active`, `COLUMNS`, `ParseError`.
- Produces: `fetch_html(url: str = SOURCE_URL, timeout: int = 60) -> str` (raises on non-200); `build_outputs(html: str, out_dir: Path, today: str, min_rows: int = 200) -> int` (returns rows written); `class TooFewRowsError(Exception)`; `run_with_retries(fetch: Callable[[], str], out_dir: Path, today: str, attempts: int = 5, wait: Callable[[int], None] = default_wait, min_rows: int = 200) -> int`; a CLI with `python -m scraper.main` that calls `run_with_retries(fetch_html, Path("data"), date.today().isoformat())` and exits non-zero on any error.
- Retry rule (owner request): up to **5 attempts in total**, retrying the whole fetch → parse → validate cycle on any error (network error, non-200, page without the table, too few rows). The exception is an unknown column header (`UnknownHeaderError`, a subclass of `ParseError` from Task 1), which fails at once because retrying can't fix it. `default_wait(attempt)` sleeps `30 * 2 ** (attempt - 1)` seconds (30, 60, 120, 240) between attempts. Every failed attempt is logged. After the 5th failure the last error is raised.

- [ ] **Step 1: Write the failing tests** (no network; they use Task 1's fixture):

```python
def test_build_outputs_writes_json_and_csv(tmp_path):
    n = build_outputs(FIXTURE, tmp_path, "2026-12-09", min_rows=1)
    data = json.loads((tmp_path / "latest.json").read_text(encoding="utf-8"))
    assert n == 3 and data["updated_at"] == "2026-12-09"
    assert data["columns"] == COLUMNS and len(data["rows"]) == 3
    assert (tmp_path / "history" / "2026-12-09.csv").exists()

def test_too_few_rows_leaves_existing_files(tmp_path):
    (tmp_path / "latest.json").write_text('{"old": true}', encoding="utf-8")
    with pytest.raises(TooFewRowsError):
        build_outputs(FIXTURE, tmp_path, "2026-12-09")  # default min_rows=200
    assert json.loads((tmp_path / "latest.json").read_text())["old"] is True
    assert not (tmp_path / "history").exists()

def test_error_page_leaves_existing_files(tmp_path):
    (tmp_path / "latest.json").write_text('{"old": true}', encoding="utf-8")
    with pytest.raises(ParseError):
        build_outputs("<html>Erro</html>", tmp_path, "2026-12-09", min_rows=1)
    assert json.loads((tmp_path / "latest.json").read_text())["old"] is True

def test_retries_until_success(tmp_path):
    calls, waits = [], []
    def fetch():
        calls.append(1)
        if len(calls) < 4:
            raise requests.ConnectionError("boom")
        return FIXTURE
    assert run_with_retries(fetch, tmp_path, "2026-12-09", wait=waits.append, min_rows=1) == 3
    assert len(calls) == 4 and waits == [1, 2, 3]

def test_gives_up_after_five_attempts(tmp_path):
    calls = []
    def fetch():
        calls.append(1)
        return "<html>Erro</html>"
    with pytest.raises(ParseError):
        run_with_retries(fetch, tmp_path, "2026-12-09", wait=lambda n: None, min_rows=1)
    assert len(calls) == 5 and not (tmp_path / "latest.json").exists()

def test_unknown_header_is_not_retried(tmp_path):
    calls = []
    def fetch():
        calls.append(1)
        return FIXTURE.replace("PSR", "Novo Header")
    with pytest.raises(UnknownHeaderError):
        run_with_retries(fetch, tmp_path, "2026-12-09", wait=lambda n: None, min_rows=1)
    assert len(calls) == 1
```

- [ ] **Step 2: Run `python -m pytest tests/test_main.py -v`.** Expected: FAIL.
- [ ] **Step 3: Implement.** `fetch_html` uses `requests.get` with a desktop Chrome `User-Agent` and `Accept-Language: pt-BR`, then sets `resp.encoding = "ISO-8859-1"`. `build_outputs` validates everything before writing anything. JSON uses `ensure_ascii=False`.
- [ ] **Step 4: Run all Python tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: write latest.json and daily history`.

### Task 3: Table logic (`table.js`)

**Files:**
- Create: `table.js` (an ES module), `tests/table.test.mjs`

**Interfaces:**
- Produces: `sortRows(rows, key, dir)` (`dir` is `"asc"` or `"desc"`; returns a new array; nulls last in both directions; text compared with `localeCompare`); `filterRows(rows, { query, minLiq })` (case-insensitive ticker substring after trimming; `minLiq` compared to `liq_2meses`; empty or 0 means no filter); `formatValue(value, kind)` (pt-BR: `number` → 2 decimals, `percent` → 2 decimals + `%`, `money` → 2 decimals with thousands separators, `text` as is, null → `–`).

- [ ] **Step 1: Write the failing tests** with `node:test`:

```js
test("nulls sort last both ways", () => {
  const rows = [{ pl: 5 }, { pl: null }, { pl: 2 }];
  assert.deepEqual(sortRows(rows, "pl", "asc").map(r => r.pl), [2, 5, null]);
  assert.deepEqual(sortRows(rows, "pl", "desc").map(r => r.pl), [5, 2, null]);
});
test("search trims and ignores case", () => {
  const rows = [{ ticker: "PETR4", liq_2meses: 10 }, { ticker: "VALE3", liq_2meses: 10 }];
  assert.deepEqual(filterRows(rows, { query: " petr ", minLiq: 0 }).map(r => r.ticker), ["PETR4"]);
});
test("min liquidity filter", () => {
  const rows = [{ ticker: "A", liq_2meses: 100 }, { ticker: "B", liq_2meses: 5 }];
  assert.deepEqual(filterRows(rows, { query: "", minLiq: 50 }).map(r => r.ticker), ["A"]);
});
test("pt-BR formatting", () => {
  assert.equal(formatValue(1234.5, "money"), "1.234,50");
  assert.equal(formatValue(-13.5, "percent"), "-13,50%");
  assert.equal(formatValue(null, "number"), "–");
});
```

- [ ] **Step 2: Run `node --test tests/*.test.mjs`.** Expected: FAIL.
- [ ] **Step 3: Implement `table.js`** using `Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })`.
- [ ] **Step 4: Run `node --test tests/*.test.mjs`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: table sort, filter and pt-BR formatting`.

### Task 4: The page (`index.html`, `app.js`)

**Files:**
- Create: `index.html`, `app.js`, `.nojekyll`

**Interfaces:**
- Consumes: Task 3's `sortRows`, `filterRows`, `formatValue`; `data/latest.json` (Task 2's shape).

- [ ] **Step 1: Build the page.** Page title "Ranking de Ações". Show "Atualizado em DD/MM/AAAA" from `updated_at`, a ticker search box, a "Liquidez mínima (R$)" number input, and a row count. Render one `<th>` per `columns` entry. Clicking a header sorts by it, and clicking again reverses. The default sort is ticker ascending. Show an arrow on the sorted column. The header row stays visible while scrolling, the table scrolls sideways on phones, and numeric cells are right-aligned. If `latest.json` fails to load, show "Não foi possível carregar os dados."
- [ ] **Step 2: Check it in a browser.** Run `python -m scraper.main`-equivalent output from the fixture into `data/` (`build_outputs(FIXTURE, Path("data"), "2026-12-09", min_rows=1)`), serve with `python -m http.server`, and use Playwright to load the page. Click "P/L" twice and confirm the order flips with the null row last. Type "petr" and confirm one row is left. Confirm there are no console errors. Then delete the fixture-generated `data/` files.
- [ ] **Step 3: Commit** `feat: sortable stock table page`.

### Task 5: Automation and docs

**Files:**
- Create: `.github/workflows/update-data.yml`, `.github/workflows/tests.yml`, `README.md`

- [ ] **Step 1: `update-data.yml`.** Triggers: `schedule: cron "0 22 * * 1-5"` and `workflow_dispatch`. `permissions: contents: write`. Steps: checkout, set up Python 3.12, `pip install -r requirements.txt`, `python -m scraper.main`, then commit `data/` as `github-actions[bot]` only if something changed, and push.
- [ ] **Step 2: `tests.yml`.** On push and pull request: run `python -m pytest -q` and `node --test tests/*.test.mjs`.
- [ ] **Step 3: Validate the YAML.** Run `python -c "import yaml,sys;[yaml.safe_load(open(f)) for f in sys.argv[1:]]" .github/workflows/*.yml`. Expected: no error.
- [ ] **Step 4: `README.md`.** Cover what the project does, the data source, the schedule, how to run it locally, and how to turn on Pages (Settings → Pages → Deploy from branch → `main` / root).
- [ ] **Step 5: Run all tests and commit** `ci: daily data update and tests`.
