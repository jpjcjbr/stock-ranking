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

/** Ticker search (trimmed, case-insensitive) and minimum 2-month liquidity. */
export function filterRows(rows, { query = "", minLiq = 0 } = {}) {
  const q = String(query).trim().toUpperCase();
  const min = Number(minLiq) || 0;
  return rows.filter((r) => {
    if (q && !String(r.ticker ?? "").toUpperCase().includes(q)) return false;
    if (min > 0 && !((r.liq_2meses ?? 0) >= min)) return false;
    return true;
  });
}

/** Format a cell for display. Missing values show as an en dash. */
export function formatValue(value, kind, decimals = 2) {
  if (isMissing(value)) return "–";
  if (kind === "text") return String(value);
  const text = formatter(decimals).format(value);
  return kind === "percent" ? `${text}%` : text;
}
