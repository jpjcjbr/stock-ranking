import {
  sortRows,
  filterRows,
  formatValue,
  visibleColumns,
  parseInputNumber,
  DEFAULT_VISIBLE,
} from "./table.js";

const STORE_COLUMNS = "stock-ranking.columns";
const STORE_FILTERS = "stock-ranking.filters";

const state = {
  columns: [],
  rows: [],
  sortKey: "ticker",
  sortDir: "asc",
  query: "",
  minLiq: null,
  visible: [...DEFAULT_VISIBLE],
  // [{ key, min: "text typed", max: "text typed" }]
  filters: [],
};

const $ = (id) => document.getElementById(id);

// ---- persistence (per browser; ignore failures) ----
function load(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

// ---- helpers ----
function formatDate(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}
const colByKey = (key) => state.columns.find((c) => c.key === key);
const numericColumns = () => state.columns.filter((c) => c.kind !== "text");
const unitOf = (col) => (col.kind === "percent" ? "%" : col.kind === "money" ? "R$" : "");

function activeRanges() {
  const ranges = {};
  for (const f of state.filters) {
    const min = parseInputNumber(f.min);
    const max = parseInputNumber(f.max);
    if (min === null && max === null) continue;
    ranges[f.key] = { min, max };
  }
  return ranges;
}

// ---- table ----
function renderHead(cols) {
  const tr = $("head");
  tr.replaceChildren();
  for (const col of cols) {
    const th = document.createElement("th");
    th.textContent = col.label;
    th.className = col.kind;
    th.title = `Ordenar por ${col.label}`;
    if (col.key === state.sortKey) {
      th.setAttribute("aria-sort", state.sortDir === "asc" ? "ascending" : "descending");
    }
    th.addEventListener("click", () => {
      if (state.sortKey === col.key) {
        state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.sortKey = col.key;
        state.sortDir = col.kind === "text" ? "asc" : "desc";
      }
      renderTable();
    });
    tr.appendChild(th);
  }
}

function renderBody(cols) {
  const visible = sortRows(
    filterRows(state.rows, { query: state.query, minLiq: state.minLiq, ranges: activeRanges() }),
    state.sortKey,
    state.sortDir,
  );
  const frag = document.createDocumentFragment();
  for (const row of visible) {
    const tr = document.createElement("tr");
    for (const col of cols) {
      const td = document.createElement("td");
      const value = row[col.key];
      td.className = col.kind;
      if (typeof value === "number" && value < 0) td.classList.add("neg");
      if (col.key === "ticker") {
        const a = document.createElement("a");
        a.href = `https://www.fundamentus.com.br/detalhes.php?papel=${encodeURIComponent(value)}`;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = value;
        td.appendChild(a);
      } else {
        td.textContent = formatValue(value, col.kind, col.decimals ?? 2);
      }
      tr.appendChild(td);
    }
    frag.appendChild(tr);
  }
  $("body").replaceChildren(frag);
  $("count").textContent = `${visible.length} de ${state.rows.length} ações`;
}

function renderTable() {
  const cols = visibleColumns(state.columns, state.visible);
  renderHead(cols);
  renderBody(cols);
}

// ---- column picker ----
function renderColumnPicker() {
  const grid = $("colgrid");
  grid.replaceChildren();
  for (const col of state.columns) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = col.key === "ticker" || state.visible.includes(col.key);
    box.disabled = col.key === "ticker";
    box.addEventListener("change", () => {
      state.visible = box.checked
        ? [...state.visible, col.key]
        : state.visible.filter((k) => k !== col.key);
      save(STORE_COLUMNS, state.visible);
      updateButtons();
      renderTable();
    });
    label.append(box, document.createTextNode(col.label));
    grid.appendChild(label);
  }
}

function setVisible(keys) {
  state.visible = [...keys];
  save(STORE_COLUMNS, state.visible);
  renderColumnPicker();
  updateButtons();
  renderTable();
}

// ---- filters ----
function filtersChanged({ rebuild = false } = {}) {
  save(STORE_FILTERS, state.filters);
  if (rebuild) renderFilterRows();
  renderChips();
  updateButtons();
  renderTable();
}

function renderFilterRows() {
  const box = $("filterrows");
  box.replaceChildren();
  state.filters.forEach((f, i) => {
    const row = document.createElement("div");
    row.className = "frow";

    const select = document.createElement("select");
    select.setAttribute("aria-label", "Coluna");
    for (const col of numericColumns()) {
      const opt = document.createElement("option");
      opt.value = col.key;
      opt.textContent = col.label;
      opt.selected = col.key === f.key;
      select.appendChild(opt);
    }
    select.addEventListener("change", () => {
      f.key = select.value;
      filtersChanged({ rebuild: true });
    });

    const mk = (field, placeholder) => {
      const input = document.createElement("input");
      input.type = "text";
      input.inputMode = "decimal";
      input.placeholder = placeholder;
      input.value = f[field] ?? "";
      input.setAttribute("aria-label", placeholder);
      input.addEventListener("input", () => {
        f[field] = input.value;
        filtersChanged();
      });
      return input;
    };

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn link";
    remove.textContent = "×";
    remove.title = "Remover filtro";
    remove.addEventListener("click", () => {
      state.filters.splice(i, 1);
      filtersChanged({ rebuild: true });
    });

    row.append(select, mk("min", "mínimo"), mk("max", "máximo"), remove);
    const col = colByKey(f.key);
    if (col && unitOf(col)) {
      const unit = document.createElement("div");
      unit.className = "unit";
      unit.textContent = `Valores em ${unitOf(col)}`;
      row.appendChild(unit);
    }
    box.appendChild(row);
  });
}

function renderChips() {
  const box = $("chips");
  box.replaceChildren();
  state.filters.forEach((f, i) => {
    const col = colByKey(f.key);
    const min = parseInputNumber(f.min);
    const max = parseInputNumber(f.max);
    if (!col || (min === null && max === null)) return;
    const fmt = (v) => formatValue(v, col.kind, col.decimals ?? 2);
    let text = col.label;
    if (min !== null && max !== null) text += ` entre ${fmt(min)} e ${fmt(max)}`;
    else if (min !== null) text += ` ≥ ${fmt(min)}`;
    else text += ` ≤ ${fmt(max)}`;
    const chip = document.createElement("span");
    chip.className = "chip";
    const x = document.createElement("button");
    x.type = "button";
    x.textContent = "×";
    x.title = "Remover filtro";
    x.addEventListener("click", () => {
      state.filters.splice(i, 1);
      filtersChanged({ rebuild: true });
    });
    chip.append(document.createTextNode(text), x);
    box.appendChild(chip);
  });
}

function updateButtons() {
  const shown = visibleColumns(state.columns, state.visible).length;
  $("colbtn").textContent = `Colunas (${shown}/${state.columns.length})`;
  const n = Object.keys(activeRanges()).length;
  $("filterbtn").textContent = n ? `Filtros (${n})` : "Filtros";
}

// ---- start ----
async function init() {
  try {
    const resp = await fetch("data/latest.json", { cache: "no-cache" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    state.columns = data.columns;
    state.rows = data.rows;
    $("updated").textContent = `Atualizado em ${formatDate(data.updated_at)}`;
  } catch (err) {
    console.error(err);
    $("updated").textContent = "";
    const msg = document.createElement("div");
    msg.className = "error";
    msg.textContent = "Não foi possível carregar os dados.";
    document.querySelector(".wrap").replaceWith(msg);
    return;
  }

  const known = new Set(state.columns.map((c) => c.key));
  const savedCols = load(STORE_COLUMNS, null);
  if (Array.isArray(savedCols)) state.visible = savedCols.filter((k) => known.has(k));
  const savedFilters = load(STORE_FILTERS, []);
  if (Array.isArray(savedFilters)) {
    state.filters = savedFilters.filter((f) => f && known.has(f.key) && colByKey(f.key).kind !== "text");
  }

  $("search").addEventListener("input", (e) => {
    state.query = e.target.value;
    renderTable();
  });
  $("minliq").addEventListener("input", (e) => {
    state.minLiq = parseInputNumber(e.target.value);
    renderTable();
  });
  $("colsdefault").addEventListener("click", () => setVisible(DEFAULT_VISIBLE));
  $("colsall").addEventListener("click", () => setVisible(state.columns.map((c) => c.key)));
  $("addfilter").addEventListener("click", () => {
    const used = new Set(state.filters.map((f) => f.key));
    const next = numericColumns().find((c) => !used.has(c.key)) ?? numericColumns()[0];
    state.filters.push({ key: next.key, min: "", max: "" });
    filtersChanged({ rebuild: true });
    $("filterrows").querySelector(".frow:last-child input")?.focus();
  });
  $("clearfilters").addEventListener("click", () => {
    state.filters = [];
    filtersChanged({ rebuild: true });
  });
  // Close a panel when clicking outside it.
  document.addEventListener("click", (e) => {
    for (const d of document.querySelectorAll("details.panel[open]")) {
      if (!d.contains(e.target)) d.open = false;
    }
  });

  renderColumnPicker();
  renderFilterRows();
  renderChips();
  updateButtons();
  renderTable();
}

init();
