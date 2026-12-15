const plcCount = document.getElementById("plc-count");
const variableCount = document.getElementById("variable-count");
const activeCount = document.getElementById("active-count");
const modeSelect = document.getElementById("dashboard-mode");
const modeLabel = document.getElementById("data-mode");
const monitoringCount = document.getElementById("monitoring-count");
const variablesGrid = document.getElementById("variables-grid");
const variableFilters = document.getElementById("variable-filters");
const dashboardMessage = document.getElementById("dashboard-message");

const REFRESH_INTERVAL = 1000;
const MAX_POINTS = 20;

let variables = [];
let currentMode = "demo";
let selectedIds = new Set();

const charts = new Map();
const demoHistory = new Map();

let refreshVersion = 0;
let refreshing = false;

// Communication API
async function fetchData(endpoint) {
  const response = await fetch(`/api${endpoint}`, {
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Erreur HTTP ${response.status}`);
  }

  return response.json();
}

// Variables activées dans la configuration
function activeVariables() {
  return variables.filter((v) => Number(v.enabled) === 1);
}

// Variables sélectionnées pour l'affichage
function visibleVariables() {
  return activeVariables().filter((v) => selectedIds.has(String(v.id)));
}

function showMessage(text, error = false) {
  dashboardMessage.textContent = text;
  dashboardMessage.style.color = error ? "var(--fault)" : "";
}

// Vérification des mesures
function validMeasurement(m) {
  return (
    m &&
    m.value !== null &&
    m.value !== "" &&
    Number.isFinite(Number(m.value)) &&
    Number.isFinite(Date.parse(m.recorded_at))
  );
}

// Construction des cases de sélection
function buildVariableFilters() {
  variableFilters.replaceChildren();

  const active = activeVariables();

  if (active.length === 0) {
    variableFilters.textContent = "Aucune variable activée.";
    return;
  }

  active.forEach((variable) => {
    const label = document.createElement("label");
    label.className = "variable-checkbox";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = String(variable.id);
    input.checked = selectedIds.has(String(variable.id));

    input.addEventListener("change", () => {
      if (input.checked) {
        selectedIds.add(String(variable.id));
      } else {
        selectedIds.delete(String(variable.id));
      }

      refreshVersion++;
      buildCards();
      refreshDashboard();
    });

    const text = document.createElement("span");
    text.textContent = `${variable.name} — ${variable.plc_name}`;

    label.append(input, text);
    variableFilters.append(label);
  });
}

// Créer une carte de supervision
function createVariableCard(variable) {
  const id = String(variable.id);

  const card = document.createElement("article");
  card.className = "monitor-card";

  const title = document.createElement("h4");
  title.textContent = variable.name;

  const plc = document.createElement("p");
  plc.className = "monitor-plc";
  plc.textContent = variable.plc_name;

  const value = document.createElement("p");
  value.className = "monitor-value";
  value.textContent = "--";

  const status = document.createElement("p");
  status.className = "monitor-status";
  status.textContent = "En attente";

  const chartBox = document.createElement("div");
  chartBox.className = "monitor-chart";

  const canvas = document.createElement("canvas");
  chartBox.append(canvas);

  card.append(title, plc, value, status, chartBox);
  variablesGrid.append(card);

  const chart = new Chart(canvas, {
    type: "line",
    data: {
      labels: [],
      datasets: [
        {
          label: variable.name,
          data: [],
          fill: true,
          tension: 0.25,
          pointRadius: 0,
          borderWidth: 2,
        },
        // Seuils : lignes horizontales en pointillés, absentes si le seuil est vide
        ...["Min", "Max"].map((label) => ({
          label,
          data: [],
          fill: false,
          pointRadius: 0,
          borderWidth: 1.5,
          borderDash: [6, 4],
        })),
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: { ticks: { maxTicksLimit: 5 } },
        y: { beginAtZero: false },
      },
    },
  });

  applyChartTheme(chart);
  charts.set(id, { chart, card, value, status });
}

// Couleurs des graphiques lues dans le thème CSS actif
function applyChartTheme(chart) {
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();

  const [dataset, ...limits] = chart.data.datasets;
  dataset.borderColor = color("--chart-line");
  dataset.backgroundColor = color("--chart-fill");
  limits.forEach((limit) => {
    limit.borderColor = color("--fault");
  });

  for (const axis of Object.values(chart.options.scales)) {
    axis.grid = { color: color("--chart-grid") };
    axis.border = { color: color("--chart-grid") };
    axis.ticks.color = color("--muted");
  }
}

document.addEventListener("themechange", () => {
  charts.forEach(({ chart }) => {
    applyChartTheme(chart);
    chart.update("none");
  });
});

// Texte d'état -> voyant de la carte
function statusState(text) {
  if (text.startsWith("Données récentes")) return "ok";
  if (text.startsWith("Simulation")) return "demo";
  if (text.startsWith("Données anciennes")) return "stale";
  if (text === "En attente") return "idle";
  return "fault";
}

// Afficher les données d'une carte
function updateCard(variable, points, statusText, latest = null, state = statusState(statusText)) {
  const card = charts.get(String(variable.id));
  if (!card) return;

  card.chart.data.labels = points.map((p) => p.time);
  const [measures, min, max] = card.chart.data.datasets;
  measures.data = points.map((p) => p.value);
  min.data = points.map(() => variable.min_value);
  max.data = points.map(() => variable.max_value);
  card.chart.update();

  if (latest === null) {
    card.value.textContent = "--";
  } else {
    const unit = document.createElement("span");
    unit.className = "monitor-unit";
    unit.textContent = variable.unit || "";
    card.value.replaceChildren(String(latest), unit);
  }

  card.status.textContent = statusText;
  card.card.dataset.state = state;
}

// Reconstruire uniquement les cartes visibles
function buildCards() {
  charts.forEach((item) => item.chart.destroy());
  charts.clear();
  demoHistory.clear();
  variablesGrid.replaceChildren();

  const visible = visibleVariables();

  monitoringCount.textContent = `${visible.length} variable(s) affichée(s)`;

  if (visible.length === 0) {
    const message = document.createElement("p");
    message.textContent = "Sélectionnez au moins une variable à surveiller.";
    variablesGrid.append(message);
    return;
  }

  visible.forEach(createVariableCard);
}

// Charger les configurations
async function loadConfiguration() {
  const [plcs, configuredVariables] = await Promise.all([
    fetchData("/plcs"),
    fetchData("/variables"),
  ]);

  if (!Array.isArray(plcs) || !Array.isArray(configuredVariables)) {
    throw new Error("Format de configuration invalide");
  }

  variables = configuredVariables;

  plcCount.textContent = plcs.length;
  variableCount.textContent = variables.length;
  activeCount.textContent = activeVariables().length;

  // Sélectionner toutes les variables actives au démarrage
  selectedIds = new Set(activeVariables().map((v) => String(v.id)));

  buildVariableFilters();
  buildCards();
}

// Mode démonstration
function refreshDemo() {
  visibleVariables().forEach((variable) => {
    const id = String(variable.id);
    const history = demoHistory.get(id) || [];

    const value = Number((20 + Math.random() * 15).toFixed(2));

    history.push({
      time: new Date().toLocaleTimeString("fr-FR"),
      value,
    });

    if (history.length > MAX_POINTS) {
      history.shift();
    }

    demoHistory.set(id, history);

    updateCard(variable, history, "Simulation — aucune lecture PLC", value);
  });
}

// Convertir l'historique API en points
function historyToPoints(data, variableId) {
  if (!Array.isArray(data)) {
    throw new Error("Format historique incorrect");
  }

  return data
    .filter(
      (m) =>
        String(m.variable_id) === String(variableId) && validMeasurement(m),
    )
    .sort((a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at))
    .slice(-MAX_POINTS)
    .map((m) => ({
      time: new Date(m.recorded_at).toLocaleTimeString("fr-FR"),
      value: Number(m.value),
    }));
}

// Déterminer l'état d'une dernière mesure
function getMeasurementStatus(measurement, variable) {
  if (!validMeasurement(measurement)) {
    return "Aucune mesure disponible";
  }

  const age = Date.now() - Date.parse(measurement.recorded_at);

  const staleThreshold = Math.max(5000, Number(variable.interval_ms) * 3);

  if (age < -5000) {
    return "Horodatage incohérent";
  }

  if (age > staleThreshold) {
    return "Données anciennes";
  }

  return "Données récentes";
}

// Compléter l'état d'une carte avec l'alarme de la variable (en cours, ou finie mais pas acquittée)
function withAlarm(status, alarm, value, { unit, data_type }) {
  if (!alarm) return [status];
  if (alarm.ended_at) return [`${status} · alarme à acquitter`, "alarm-pending"];
  if (value === null || !status.startsWith("Données récentes")) return [`${status} · alarme en cours`, "alarm"];

  // Seuils actuels (pas ceux du début de l'alarme) et même arrondi float32 que le backend
  const { min_value: min, max_value: max } = alarm;
  const current = data_type === "float32" ? Number(value.toPrecision(7)) : value;
  const format = (n) => `${n.toLocaleString("fr-FR")}${unit ? ` ${unit}` : ""}`;

  if (max !== null && current > max) return [`Au-dessus du max : ${format(current)} (max ${format(max)})`, "alarm"];
  if (min !== null && current < min) return [`Sous le min : ${format(current)} (min ${format(min)})`, "alarm"];
  return [`Retour dans la plage : ${format(current)}`, "alarm"];
}

document.addEventListener("alarmsummary", (event) => {
  document.getElementById("alarm-count").textContent = event.detail.active;
  document.getElementById("alarm-card").dataset.active = event.detail.active > 0;
});

// Afficher les mesures réelles
async function refreshReal(version) {
  const visible = visibleVariables();

  if (visible.length === 0) return;

  // Dernières valeurs et historiques sont indépendants
  const [latestResult, alarmsResult, ...historyResults] = await Promise.allSettled([
    fetchData("/measurements/latest"),
    fetchData("/alarms?state=open"),
    ...visible.map((variable) =>
      fetchData(
        `/measurements/history?variableId=${encodeURIComponent(variable.id)}&limit=${MAX_POINTS}`,
      ),
    ),
  ]);

  // Ignorer les réponses devenues obsolètes
  if (version !== refreshVersion || currentMode !== "real") {
    return;
  }

  const latestData =
    latestResult.status === "fulfilled" && Array.isArray(latestResult.value)
      ? latestResult.value
      : null;

  const alarms = alarmsResult.status === "fulfilled" ? alarmsResult.value : null;

  visible.forEach((variable, index) => {
    const id = String(variable.id);
    const historyResult = historyResults[index];

    const historyAvailable =
      historyResult.status === "fulfilled" &&
      Array.isArray(historyResult.value);

    let points = [];

    if (historyAvailable) {
      points = historyToPoints(historyResult.value, id);
    }

    const latest = latestData?.find((m) => String(m.variable_id) === id);

    const latestValid = validMeasurement(latest);

    let latestValue = latestValid ? Number(latest.value) : null;

    let status = getMeasurementStatus(latest, variable);

    if (!latestData) {
      status = "Dernière mesure indisponible";
    } else if (!historyAvailable) {
      status = latestValid
        ? `${status} — historique indisponible`
        : "Mesure et historique indisponibles";
    }

    // Une erreur d'historique ne supprime pas la dernière valeur
    if (!alarms) {
      updateCard(variable, points, `${status} — alarmes indisponibles`, latestValue);
      return;
    }

    const own = alarms.filter((a) => String(a.variable_id) === id);
    const alarm = own.find((a) => !a.ended_at) || own[0];
    const [text, state] = withAlarm(status, alarm, latestValue, variable);
    updateCard(variable, points, text, latestValue, state);
  });
}

// Actualisation générale
async function refreshDashboard() {
  if (refreshing) return;

  const version = ++refreshVersion;
  const mode = currentMode;

  refreshing = true;

  try {
    if (mode === "demo") {
      refreshDemo();
    } else {
      await refreshReal(version);
    }

    if (version === refreshVersion) {
      showMessage("");
    }
  } catch (error) {
    if (version === refreshVersion) {
      showMessage(error.message, true);
    }
  } finally {
    refreshing = false;
  }
}

// Changement de mode
modeSelect.addEventListener("change", () => {
  currentMode = modeSelect.value;
  refreshVersion++;

  modeLabel.textContent =
    currentMode === "demo" ? "Mode démonstration" : "Mode réel";

  buildCards();
  refreshDashboard();
});

// Tout sélectionner
document.getElementById("select-all").addEventListener("click", () => {
  selectedIds = new Set(activeVariables().map((v) => String(v.id)));

  refreshVersion++;
  buildVariableFilters();
  buildCards();
  refreshDashboard();
});

// Tout désélectionner
document.getElementById("select-none").addEventListener("click", () => {
  selectedIds.clear();

  refreshVersion++;
  buildVariableFilters();
  buildCards();
});

// Initialisation
async function initializeDashboard() {
  try {
    if (typeof Chart === "undefined") {
      throw new Error("Chart.js indisponible");
    }

    await loadConfiguration();
    await refreshDashboard();

    // Attendre la fin du cycle avant le suivant
    async function pollingLoop() {
      await refreshDashboard();
      setTimeout(pollingLoop, REFRESH_INTERVAL);
    }

    setTimeout(pollingLoop, REFRESH_INTERVAL);
  } catch (error) {
    showMessage(error.message, true);
  }
}

initializeDashboard();
