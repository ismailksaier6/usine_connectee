const PREVIEW_LIMIT = 1000; // identique à MAX_LIMIT côté backend

const form = document.getElementById("history-form");
const variableSelect = document.getElementById("history-variable");
const fromInput = document.getElementById("history-from");
const toInput = document.getElementById("history-to");
const exportBtn = document.getElementById("export-btn");
const message = document.getElementById("history-message");
const tbody = document.getElementById("history-body");

// Date -> valeur d'un champ datetime-local (heure locale)
function toLocalInput(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

// Paramètres de recherche (dates envoyées en UTC)
function buildQuery() {
  const from = new Date(fromInput.value);
  // Le champ est à la minute près : inclure toute la minute de fin
  const to = new Date(new Date(toInput.value).getTime() + 59999);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new Error("Renseignez les dates de début et de fin");
  }
  if (from > to) {
    throw new Error("La date de début doit précéder la date de fin");
  }

  const params = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
  });
  if (variableSelect.value) params.set("variableId", variableSelect.value);
  return params.toString();
}

function showMessage(text) {
  message.textContent = text;
}

function renderRows(rows) {
  tbody.replaceChildren(
    ...rows.map((m) => {
      const tr = document.createElement("tr");
      [
        new Date(m.recorded_at).toLocaleString("fr-FR"),
        m.variable_name,
        m.value,
        m.unit || "",
      ].forEach((text) => {
        const td = document.createElement("td");
        td.textContent = text;
        tr.append(td);
      });
      return tr;
    }),
  );
}

async function loadVariables() {
  try {
    const variables = await apiRequest("/variables");
    variables.forEach((v) => {
      variableSelect.add(new Option(`${v.name} — ${v.plc_name}`, v.id));
    });
  } catch (error) {
    showMessage(`Variables indisponibles : ${error.message}`);
  }
}

// Afficher les mesures de la période
form.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const rows = await apiRequest(`/measurements?${buildQuery()}`);
    renderRows(rows);
    showMessage(
      rows.length === 0
        ? "Aucune mesure sur cette période."
        : rows.length >= PREVIEW_LIMIT
          ? `${PREVIEW_LIMIT} premières mesures affichées. Exportez en CSV pour tout récupérer.`
          : `${rows.length} mesure(s).`,
    );
  } catch (error) {
    showMessage(error.message);
  }
});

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
    link.download = `mesures_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showMessage("Export CSV téléchargé.");
  } catch (error) {
    showMessage(error.message);
  }
});

// Période par défaut : la dernière heure
const now = new Date();
toInput.value = toLocalInput(now);
fromInput.value = toLocalInput(new Date(now.getTime() - 3600000));
loadVariables();
