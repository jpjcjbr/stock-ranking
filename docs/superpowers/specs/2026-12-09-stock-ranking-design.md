# Stock Ranking — Design

**Date:** 2026-12-09
**Status:** Approved by owner (jpjcjbr)

## Intent

A public web page with one full, sortable table of Brazilian stocks, using
data from Fundamentus (https://www.fundamentus.com.br/resultado.php). The data
updates automatically every weekday. The owner uses it to screen stocks. A
later phase adds a ranking based on Joel Greenblatt's Magic Formula.

## Goals

- One table with every active stock and all 22 Fundamentus columns.
- Clicking a column header sorts by that column. Clicking it again reverses
  the order.
- A case-insensitive ticker search and a minimum-liquidity filter
  (`Liq.2meses`).
- The page shows the date the data was last updated.
- Numbers display in Brazilian format (`1.234,56`, `12,50%`).
- The data refreshes Monday to Friday at 19:00 Brasília time (22:00 UTC),
  and can also be triggered by hand.
- Each day's data is kept as a CSV so a history builds up.

## Non-goals

- Real-time prices.
- Logins or user accounts.
- Buy or sell recommendations.

## Anti-goals

- Never publish broken data. If the download fails, the HTML has no results
  table, a column header is unrecognized, or fewer than 200 active rows come
  back, the job fails and the previous `data/latest.json` stays as it is.

## Constraints

- Hosting: GitHub Pages from the `main` branch root of the public repo
  `jpjcjbr/stock-ranking`.
- Scheduler: GitHub Actions.
- Fetching: Python with `requests`, `pandas` and `lxml`. Requests send a
  browser-like `User-Agent`. The page is decoded as ISO-8859-1.
- Front end: plain HTML and JavaScript, with no build step and no
  third-party libraries.

## Approaches considered

- **A. GitHub repo + daily GitHub Actions job + GitHub Pages (chosen).** It's
  free, runs without Claude and keeps a daily history in git. The risk is
  that Fundamentus might block GitHub's servers; browser-like headers reduce
  this.
- **B. A Claude scheduled task that republishes a Claude page.** Rejected:
  it uses Claude every day, and the large source table (about 690k
  characters) is read in pieces, which risks bad data.
- **C. The browser fetches Fundamentus directly.** Rejected: browsers block
  cross-origin requests to that site unless a proxy is run.

## Data

- Active rows: drop any row where `Cotação` is 0 or `Liq.2meses` is 0.
- Percentages are stored as percent numbers (`"12,5%"` becomes `12.5`).
- Blank or `-` cells become `null`. So does `0,00` in the valuation ratios
  (P/L, P/VP, PSR, P/Ativo, P/Cap.Giro, P/EBIT, P/Ativ Circ.Liq, EV/EBIT,
  EV/EBITDA), because Fundamentus uses 0 there to mean "no value". A 0%
  dividend yield and 0% margins stay 0.
- Cells that aren't valid Brazilian numbers (for example `nan`) fail the job
  at once, without retrying. PSR and P/Ativo display with 3 decimals.
- `data/latest.json` has the shape
  `{"updated_at": "YYYY-MM-DD", "columns": [{"key", "label", "kind"}], "rows": [{...}]}`,
  where `kind` is one of `text`, `number`, `percent` or `money`.
- `data/history/YYYY-MM-DD.csv` holds the same rows.

## Phase 2 (later, separate plan)

Add a Magic Formula column. Consider only stocks with `EV/EBIT > 0`. Rank
EV/EBIT ascending and ROIC descending, then sort by the sum of the two ranks
(lowest first).

## Left to the builder

The page's styling, CSV column order (follow the column order in the JSON),
and the commit message used by the bot.
