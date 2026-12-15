const PREVIEW_LIMIT = 1000; // identique à MAX_LIMIT côté backend
const PAGE_SIZE = 50;
const CHART_POINTS = 300;

const form = document.getElementById("history-form");
const variableSelect = document.getElementById("history-variable");
const fromInput = document.getElementById("history-from");
const toInput = document.getElementById("history-to");
const exportBtn = document.getElementById("export-btn");
const message = document.getElementById("history-message");
const presetButtons = document.querySelectorAll(".period-presets button");
const chartBox = document.getElementById("history-chart-box");
const chartHelp = document.getElementById("chart-help");
const statsBody = document.getElementById("stats-body");
const tbody = document.getElementById("history-body");
const tableInfo = document.getElementById("table-info");
const pager = document.getElementById("pager");
const pageInfo = document.getElementById("page-info");
const prevBtn = document.getElementById("page-prev");
const nextBtn = document.getElementById("page-next");

const numberFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });
const formatValue = (value) => (value === null || value === undefined ? "—" : numberFormat.format(value));
const signedFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3, signDisplay: "exceptZero" });

let rows = [];
let averages = new Map(); // moyenne de chaque variable sur la période, pour l'écart
let page = 0;
let chart = null;
let intervals = new Map(); // fréquence d'acquisition de chaque variable (ms)
let loadId = 0; // seule la dernière recherche lancée s'affiche
let controller = null;

// Date -> valeur d'un champ datetime-local (heure locale)
function toLocalInput(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

// Période saisie, vérifiée (la fin inclut toute sa minute)
function readPeriod() {
  const from = new Date(fromInput.value);
  const to = new Date(new Date(toInput.value).getTime() + 59999);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new Error("Renseignez les dates de début et de fin");
  }
  if (from > to) {
    throw new Error("La date de début doit précéder la date de fin");
  }
  return { from, to };
}

// Paramètres de recherche (dates envoyées en UTC)
function buildQuery(extra = {}) {
  const { from, to } = readPeriod();
  const params = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
    ...extra,
  });
  if (variableSelect.value) params.set("variableId", variableSelect.value);
  return params.toString();
}

function showMessage(text) {
  message.textContent = text;
}

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

// ---------- Raccourcis de période ----------

function setPreset(hours) {
  const now = new Date();
  toInput.value = toLocalInput(now);
  fromInput.value = toLocalInput(new Date(now.getTime() - hours * 3600000));
  markPreset(hours);
}

function markPreset(hours) {
  presetButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(Number(button.dataset.hours) === hours));
  });
}

presetButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setPreset(Number(button.dataset.hours));
    load();
  });
});

// Une date saisie à la main n'est plus un raccourci
[fromInput, toInput].forEach((input) => input.addEventListener("input", () => markPreset(null)));

// ---------- Courbe ----------

function themeColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function axisDate(value, spanMs) {
  const date = new Date(value);
  if (spanMs <= 36 * 3600000) {
    return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) +
    " " + date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function applyChartTheme() {
  if (!chart) return;
  const [band, line] = [themeColor("--chart-fill"), themeColor("--chart-line")];
  const [max, min, avg] = chart.data.datasets;
  max.backgroundColor = band;
  max.borderColor = "transparent";
  min.borderColor = "transparent";
  avg.borderColor = line;
  avg.backgroundColor = line;

  for (const axis of Object.values(chart.options.scales)) {
    axis.grid = { color: themeColor("--chart-grid") };
    axis.border = { color: themeColor("--chart-grid") };
    axis.ticks.color = themeColor("--muted");
  }
  chart.options.plugins.legend.labels.color = themeColor("--muted");
}

// Périodes sans mesure entre deux tranches : plus de deux tranches et plus de trois
// cycles d'acquisition sans valeur (une tranche plus courte que la fréquence est souvent vide)
function findGaps(points, bucketMs, intervalMs) {
  const limit = Math.max(2 * bucketMs, 3 * (intervalMs || 0));
  const gaps = [];
  for (let i = 1; i < points.length; i++) {
    const before = Date.parse(points[i - 1].t);
    const after = Date.parse(points[i].t);
    if (after - before > limit) {
      gaps.push({ start: before + bucketMs / 2, end: after - bucketMs / 2 });
    }
  }
  return gaps;
}

function formatDuration(ms) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${String(rest).padStart(2, "0")}` : `${hours} h`;
}

// Moyenne en trait plein, zone entre min et max de chaque tranche ;
// la courbe est coupée pendant les périodes sans mesure
function drawChart(variable, from, to, gaps) {
  const spanMs = to - from;
  const point = (key) => {
    const data = [];
    let next = 0;
    for (const p of variable.points) {
      const x = Date.parse(p.t);
      while (next < gaps.length && gaps[next].end <= x) {
        data.push({ x: (gaps[next].start + gaps[next].end) / 2, y: null });
        next++;
      }
      data.push({ x, y: p[key] });
    }
    return data;
  };
  const unit = variable.unit ? ` (${variable.unit})` : "";

  if (chart) chart.destroy();
  chart = new Chart(document.getElementById("history-chart"), {
    type: "line",
    data: {
      datasets: [
        { label: "Plage min – max", data: point("max"), fill: "+1", pointRadius: 0, borderWidth: 0 },
        { label: "Minimum", data: point("min"), fill: false, pointRadius: 0, borderWidth: 0 },
        { label: `Moyenne${unit}`, data: point("avg"), fill: false, pointRadius: 0, borderWidth: 2, tension: 0.2 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: "index", intersect: false },
      spanGaps: false,
      plugins: {
        legend: {
          labels: { filter: (item) => item.text !== "Minimum", boxWidth: 14 },
        },
        tooltip: {
          callbacks: {
            title: (items) => new Date(items[0].parsed.x).toLocaleString("fr-FR"),
            label: (item) => {
              const names = ["Maximum", "Minimum", "Moyenne"];
              return `${names[item.datasetIndex]} : ${formatValue(item.parsed.y)}${variable.unit ? " " + variable.unit : ""}`;
            },
          },
        },
      },
      scales: {
        x: {
          type: "linear",
          min: from.getTime(),
          max: to.getTime(),
          ticks: { maxTicksLimit: 7, callback: (value) => axisDate(value, spanMs) },
        },
        y: { beginAtZero: false },
      },
    },
  });
  applyChartTheme();
  chart.update("none");
}

document.addEventListener("themechange", () => {
  applyChartTheme();
  chart?.update("none");
});

function renderSummary(summary, from, to) {
  const variables = summary.variables;
  averages = new Map(variables.map((v) => [v.variable_id, v.avg]));

  statsBody.replaceChildren(
    ...variables.map((v) => {
      const tr = document.createElement("tr");
      tr.append(
        cell(v.variable_name),
        cell(numberFormat.format(v.count), "num"),
        cell(formatValue(v.min), "num"),
        cell(formatValue(v.avg), "num"),
        cell(formatValue(v.max), "num"),
        cell(formatValue(v.stddev), "num"),
        cell(formatValue(v.range), "num"),
        cell(v.unit || ""),
      );
      return tr;
    }),
  );

  const single = variableSelect.value && variables.length === 1;
  chartBox.hidden = !single;
  if (!single && chart) {
    chart.destroy();
    chart = null;
  }

  if (single) {
    const variable = variables[0];
    const gaps = findGaps(variable.points, summary.bucket_ms, intervals.get(variable.variable_id));
    drawChart(variable, from, to, gaps);
    const seconds = summary.bucket_ms / 1000;
    const step =
      seconds < 120
        ? `${Math.round(seconds)} s`
        : `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(seconds / 60)} min`;
    let help = `Moyenne par tranche de ${step}, zone claire : minimum et maximum de la tranche.`;
    if (gaps.length) {
      const when = (t) => new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      const listed = gaps
        .slice(0, 3)
        .map((g) => `du ${when(g.start)} au ${when(g.end)} (${formatDuration(g.end - g.start)})`)
        .join(", ");
      const more = gaps.length > 3 ? ` et ${gaps.length - 3} autre(s)` : "";
      help += ` Aucune mesure ${listed}${more} : la courbe est coupée.`;
    }
    chartHelp.textContent = help;
    chartHelp.classList.toggle("warn", gaps.length > 0);
  } else if (variables.length === 0) {
    chartHelp.classList.remove("warn");
    chartHelp.textContent = "Aucune mesure sur cette période.";
  } else {
    chartHelp.classList.remove("warn");
    chartHelp.textContent = "Choisissez une variable pour afficher sa courbe.";
  }
}

// ---------- Tableau des mesures ----------

// Écart de la mesure à la moyenne de sa variable, arrondi comme les mesures
function formatDeviation(m) {
  const avg = averages.get(m.variable_id);
  if (avg === null || avg === undefined || m.value === null) return "—";
  return signedFormat.format(Number((m.value - avg).toPrecision(12)));
}

function renderPage() {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  page = Math.min(page, pages - 1);
  const slice = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  tbody.replaceChildren(
    ...slice.map((m) => {
      const tr = document.createElement("tr");
      tr.append(
        cell(new Date(m.recorded_at).toLocaleString("fr-FR")),
        cell(m.variable_name),
        cell(formatValue(m.value), "num"),
        cell(formatDeviation(m), "num"),
        cell(m.unit || ""),
      );
      return tr;
    }),
  );

  pager.hidden = pages <= 1;
  pageInfo.textContent = `Page ${page + 1} / ${pages}`;
  prevBtn.disabled = page === 0;
  nextBtn.disabled = page >= pages - 1;
}

prevBtn.addEventListener("click", () => {
  page -= 1;
  renderPage();
});
nextBtn.addEventListener("click", () => {
  page += 1;
  renderPage();
});

// ---------- Chargement ----------

async function load() {
  let period;
  try {
    period = readPeriod();
  } catch (error) {
    showMessage(error.message);
    return;
  }

  // Une nouvelle recherche annule la précédente : une réponse lente ne peut
  // pas remplacer celle de la période choisie ensuite
  const id = ++loadId;
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;

  showMessage("Chargement…");
  try {
    const [summary, list] = await Promise.all([
      apiRequest(`/measurements/summary?${buildQuery({ points: CHART_POINTS })}`, { signal }),
      apiRequest(`/measurements?${buildQuery({ order: "desc" })}`, { signal }),
    ]);
    if (id !== loadId) return;

    rows = list;
    page = 0;
    renderSummary(summary, period.from, period.to);
    renderPage();

    const total = summary.variables.reduce((sum, v) => sum + v.count, 0);
    showMessage(total === 0 ? "Aucune mesure sur cette période." : `${numberFormat.format(total)} mesure(s) sur la période.`);
    tableInfo.textContent =
      total > rows.length
        ? `Les ${numberFormat.format(rows.length)} plus récentes sont affichées, de la plus récente à la plus ancienne. Exportez en CSV pour tout récupérer.`
        : rows.length
          ? "De la plus récente à la plus ancienne."
          : "";
  } catch (error) {
    if (id !== loadId || error.name === "AbortError") return;
    showMessage(error.message);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  load();
});

variableSelect.addEventListener("change", load);

async function loadVariables() {
  try {
    const variables = await apiRequest("/variables");
    intervals = new Map(variables.map((v) => [v.id, Number(v.interval_ms)]));
    variables.forEach((v) => {
      variableSelect.add(new Option(`${v.name} — ${v.plc_name}`, v.id));
    });
    // Une seule variable choisie d'emblée : la courbe s'affiche à l'ouverture
    if (variables.length) variableSelect.value = String(variables[0].id);
  } catch (error) {
    showMessage(`Variables indisponibles : ${error.message}`);
  }
}

// Télécharger le CSV (fetch pour pouvoir afficher les erreurs)
exportBtn.addEventListener("click", async () => {
  try {
    const response = await fetch(`${API_URL}/measurements/export?${buildQuery()}`);

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || `Erreur HTTP ${response.status}`);
    }

    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = `mesures_${toLocalInput(new Date()).slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showMessage("Export CSV téléchargé.");
  } catch (error) {
    showMessage(error.message);
  }
});

// Période par défaut : la dernière heure, affichée dès l'ouverture
setPreset(1);
loadVariables().then(load);
