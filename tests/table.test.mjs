import test from "node:test";
import assert from "node:assert/strict";
import { sortRows, filterRows, formatValue } from "../table.js";

test("nulls sort last both ways", () => {
  const rows = [{ pl: 5 }, { pl: null }, { pl: 2 }];
  assert.deepEqual(sortRows(rows, "pl", "asc").map((r) => r.pl), [2, 5, null]);
  assert.deepEqual(sortRows(rows, "pl", "desc").map((r) => r.pl), [5, 2, null]);
});

test("sortRows does not mutate its input", () => {
  const rows = [{ pl: 5 }, { pl: 2 }];
  sortRows(rows, "pl", "asc");
  assert.deepEqual(rows.map((r) => r.pl), [5, 2]);
});

test("text sorts alphabetically", () => {
  const rows = [{ ticker: "VALE3" }, { ticker: "ABEV3" }, { ticker: "PETR4" }];
  assert.deepEqual(sortRows(rows, "ticker", "asc").map((r) => r.ticker), ["ABEV3", "PETR4", "VALE3"]);
  assert.deepEqual(sortRows(rows, "ticker", "desc").map((r) => r.ticker), ["VALE3", "PETR4", "ABEV3"]);
});

test("search trims and ignores case", () => {
  const rows = [{ ticker: "PETR4", liq_2meses: 10 }, { ticker: "VALE3", liq_2meses: 10 }];
  assert.deepEqual(filterRows(rows, { query: " petr ", minLiq: 0 }).map((r) => r.ticker), ["PETR4"]);
});

test("min liquidity filter", () => {
  const rows = [{ ticker: "A", liq_2meses: 100 }, { ticker: "B", liq_2meses: 5 }];
  assert.deepEqual(filterRows(rows, { query: "", minLiq: 50 }).map((r) => r.ticker), ["A"]);
  assert.equal(filterRows(rows, { query: "", minLiq: "" }).length, 2);
});

test("pt-BR formatting", () => {
  assert.equal(formatValue(1234.5, "money"), "1.234,50");
  assert.equal(formatValue(-13.5, "percent"), "-13,50%");
  assert.equal(formatValue(0.987, "number"), "0,99");
  assert.equal(formatValue("PETR4", "text"), "PETR4");
  assert.equal(formatValue(null, "number"), "–");
});

test("custom decimals", () => {
  assert.equal(formatValue(0.987, "number", 3), "0,987");
  assert.equal(formatValue(12.3, "percent", 2), "12,30%");
});

import { DEFAULT_VISIBLE, visibleColumns, parseInputNumber } from "../table.js";

test("default visible columns", () => {
  assert.deepEqual(DEFAULT_VISIBLE, [
    "ticker", "cotacao", "pl", "pvp", "ev_ebit", "ev_ebitda", "roic", "roe", "liq_2meses", "patrim_liq",
  ]);
});

test("visibleColumns keeps source order and always shows ticker", () => {
  const cols = [{ key: "ticker" }, { key: "cotacao" }, { key: "pl" }, { key: "roe" }];
  assert.deepEqual(visibleColumns(cols, ["roe", "cotacao"]).map((c) => c.key), ["ticker", "cotacao", "roe"]);
  assert.deepEqual(visibleColumns(cols, []).map((c) => c.key), ["ticker"]);
});

test("range filters: min, max, both; missing values are excluded", () => {
  const rows = [
    { ticker: "A", roic: 5, pl: 3 },
    { ticker: "B", roic: 15, pl: 8 },
    { ticker: "C", roic: null, pl: 12 },
  ];
  const t = (ranges) => filterRows(rows, { ranges }).map((r) => r.ticker);
  assert.deepEqual(t({ roic: { min: 10 } }), ["B"]);
  assert.deepEqual(t({ pl: { max: 8 } }), ["A", "B"]);
  assert.deepEqual(t({ pl: { min: 4, max: 20 }, roic: { min: 0 } }), ["B"]);
  assert.deepEqual(t({ roic: { min: null, max: null } }), ["A", "B", "C"]);
});

test("parseInputNumber understands pt-BR and plain input", () => {
  assert.equal(parseInputNumber(""), null);
  assert.equal(parseInputNumber("  "), null);
  assert.equal(parseInputNumber("10"), 10);
  assert.equal(parseInputNumber("-2,5"), -2.5);
  assert.equal(parseInputNumber("1.000.000"), 1000000);
  assert.equal(parseInputNumber("1.000.000,50"), 1000000.5);
  assert.equal(parseInputNumber("0.5"), 0.5);
  assert.equal(parseInputNumber("abc"), null);
});
