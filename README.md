# Ranking de Ações

A sortable table of Brazilian stocks, built from the screener at
[Fundamentus](https://www.fundamentus.com.br/resultado.php) and updated
automatically every weekday.

## How it works

- `scraper/` downloads the Fundamentus results table, converts Brazilian
  number formats, drops stocks with no price or no trading in the last two
  months, and writes:
  - `data/latest.json`, which the page reads
  - `data/history/YYYY-MM-DD.csv`, one file per day
- `.github/workflows/update-data.yml` runs Monday to Friday at 19:00
  Brasília time (22:00 UTC). It makes up to **5 attempts**, waiting 30s,
  60s, 120s and 240s between them. If every attempt fails, or the data
  looks wrong (fewer than 200 stocks, or Fundamentus changed its columns),
  the job fails and the previous data stays up.
- `index.html`, `app.js` and `table.js` are the page itself. Click a column
  header to sort, and click it again to reverse the order. You can also
  search by ticker and set a minimum liquidity.
- By default the table shows Papel, Cotação, P/L, P/VP, EV/EBIT, EV/EBITDA,
  ROIC, ROE, Liq.2meses and Patrim. Líq. **Colunas** adds or removes columns.
  **Filtros** sets a minimum and/or maximum for any numeric column, and each
  active filter shows as a tag you can remove. Your browser remembers the
  columns and filters you choose.

## Running locally

```bash
pip install -r requirements.txt
python -m scraper.main          # writes data/
python -m http.server 8000      # open http://localhost:8000
```

Tests:

```bash
python -m pytest -q
node --test tests/*.test.mjs
```

## Turning on the page (one time)

1. Go to **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then
   pick branch `main` and folder `/ (root)`, and save.
3. Go to **Actions → Update stock data → Run workflow** to load the first
   data right away.

The site will be at `https://<your-user>.github.io/stock-ranking/`.

## Disclaimer

The data comes from Fundamentus. This is not investment advice.
