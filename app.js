import { sortRows, filterRows, formatValue } from "./table.js";

const state = { columns: [], rows: [], sortKey: "ticker", sortDir: "asc", query: "", minLiq: 0 };

const $ = (id) => document.getElementById(id);

function formatDate(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function renderHead() {
  const tr = $("head");
  tr.replaceChildren();
  for (const col of state.columns) {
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
      render();
    });
    tr.appendChild(th);
  }
}

function renderBody() {
  const visible = sortRows(
    filterRows(state.rows, { query: state.query, minLiq: state.minLiq }),
    state.sortKey,
    state.sortDir,
  );
  const frag = document.createDocumentFragment();
  for (const row of visible) {
    const tr = document.createElement("tr");
    for (const col of state.columns) {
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

function render() {
  renderHead();
  renderBody();
}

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
  $("search").addEventListener("input", (e) => {
    state.query = e.target.value;
    renderBody();
  });
  $("minliq").addEventListener("input", (e) => {
    state.minLiq = e.target.value;
    renderBody();
  });
  render();
}

init();
