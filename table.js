// Pure table helpers: sorting, filtering and pt-BR number formatting.

const formatters = new Map();
function formatter(decimals) {
  if (!formatters.has(decimals)) {
    formatters.set(
      decimals,
      new Intl.NumberFormat("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
    );
  }
  return formatters.get(decimals);
}

const isMissing = (v) => v === null || v === undefined || v === "";

/** Return a new array sorted by `key`; missing values always go last. */
export function sortRows(rows, key, dir = "asc") {
  const sign = dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (isMissing(x) && isMissing(y)) return 0;
    if (isMissing(x)) return 1;
    if (isMissing(y)) return -1;
    if (typeof x === "string" || typeof y === "string") {
      return sign * String(x).localeCompare(String(y), "pt-BR");
    }
    return sign * (x - y);
  });
}

/** Columns shown when the visitor hasn't chosen any. */
export const DEFAULT_VISIBLE = [
  "ticker", "cotacao", "pl", "pvp", "ev_ebit", "ev_ebitda", "roic", "roe", "liq_2meses", "patrim_liq",
];

/** Columns to show, in source order. The ticker column is always shown. */
export function visibleColumns(columns, visibleKeys) {
  const keep = new Set(visibleKeys);
  return columns.filter((c) => c.key === "ticker" || keep.has(c.key));
}

/**
 * Ticker search (trimmed, case-insensitive), minimum 2-month liquidity, and
 * per-column ranges: { key: { min, max } }. A row with no value in a filtered
 * column is left out.
 */
export function filterRows(rows, { query = "", minLiq = 0, ranges = {} } = {}) {
  const q = String(query).trim().toUpperCase();
  const min = Number(minLiq) || 0;
  const active = Object.entries(ranges).filter(
    ([, r]) => r && (typeof r.min === "number" || typeof r.max === "number"),
  );
  return rows.filter((r) => {
    if (q && !String(r.ticker ?? "").toUpperCase().includes(q)) return false;
    if (min > 0 && !((r.liq_2meses ?? 0) >= min)) return false;
    for (const [key, { min: lo, max: hi }] of active) {
      const v = r[key];
      if (isMissing(v)) return false;
      if (typeof lo === "number" && v < lo) return false;
      if (typeof hi === "number" && v > hi) return false;
    }
    return true;
  });
}

/** Read a number typed by a person: "1.000.000", "-2,5", "0.5". Empty or invalid -> null. */
export function parseInputNumber(text) {
  let s = String(text ?? "").trim().replace(/\s/g, "");
  if (!s) return null;
  if (s.includes(",")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

/** Format a cell for display. Missing values show as an en dash. */
export function formatValue(value, kind, decimals = 2) {
  if (isMissing(value)) return "–";
  if (kind === "text") return String(value);
  const text = formatter(decimals).format(value);
  return kind === "percent" ? `${text}%` : text;
}
