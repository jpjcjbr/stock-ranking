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
