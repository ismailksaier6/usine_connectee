const variableForm = document.getElementById("variable-form");
const variableList = document.getElementById("variable-list");
const variableMessage = document.getElementById("variable-message");
const variableSubmit = document.getElementById("variable-submit");
const variableCancel = document.getElementById("variable-cancel");
const variableFormTitle = document.getElementById("variable-form-title");
const variablePLC = document.getElementById("variable-plc");

let variables = [];
let editingVariableId = null;
// variableId -> cellule « Connexion » du tableau, mise à jour toutes les 5 s
const connectionCells = new Map();
const STATUS_REFRESH_MS = 5000;

// Communication avec l'API REST
async function variableRequest(endpoint, options = {}) {
  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    // data : détails renvoyés par l'API (ex. nombre de mesures d'une variable)
    throw Object.assign(new Error(error.error || `Erreur HTTP ${response.status}`), {
      status: response.status,
      data: error,
    });
  }

  return response.json();
}

const variableAPI = {
  getAll: () => variableRequest("/variables"),

  create: (data) =>
    variableRequest("/variables", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    variableRequest(`/variables/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  delete: (id, withHistory = false) =>
    variableRequest(`/variables/${id}${withHistory ? "?withHistory=true" : ""}`, {
      method: "DELETE",
    }),
};

// Affichage des messages
function showVariableMessage(text, error = false) {
  variableMessage.textContent = text;
  variableMessage.style.color = error ? "var(--fault)" : "var(--ok)";
}

// Charger les automates dans la liste déroulante
async function loadVariablePLCs() {
  try {
    const response = await variableRequest("/plcs");

    const previousSelection = variablePLC.value;
    variablePLC.replaceChildren();

    const placeholder = new Option("Sélectionner un automate", "");
    variablePLC.add(placeholder);

    response.forEach((plc) => {
      variablePLC.add(new Option(plc.name, plc.id));
    });

    variablePLC.value = previousSelection;

    // Même liste pour l'import CSV
    const importPLC = document.getElementById("import-plc");
    const previousImport = importPLC.value;
    importPLC.replaceChildren(...[...variablePLC.options].map((o) => new Option(o.text, o.value)));
    importPLC.value = previousImport;
  } catch (error) {
    showVariableMessage(error.message, true);
  }
}

// Seuils : vide = pas de seuil (null), sinon un nombre dans l'unité affichée
const toLimit = (value) => (value === "" || value === null || value === undefined ? null : Number(value));

function limitsText(variable) {
  const min = toLimit(variable.min_value);
  const max = toLimit(variable.max_value);
  if (min === null && max === null) return "—";
  if (min === null) return `≤ ${max}`;
  if (max === null) return `≥ ${min}`;
  return `${min} → ${max}`;
}

// Récupérer les informations du formulaire
function getVariableFormData() {
  return {
    plc_id: Number(variablePLC.value),
    name: document.getElementById("variable-name").value.trim(),
    register_address: parseRegister(document.getElementById("register-address").value)?.address ?? NaN,
    register_type: document.getElementById("register-type").value,
    data_type: document.getElementById("data-type").value,
    word_order: document.getElementById("word-order").value,
    unit: document.getElementById("variable-unit").value.trim(),
    formula: document.getElementById("variable-formula").value.trim(),
    min_value: toLimit(document.getElementById("variable-min").value),
    max_value: toLimit(document.getElementById("variable-max").value),
    interval_ms: Number(document.getElementById("interval-ms").value),
    enabled: document.getElementById("variable-enabled").checked,
    keep_history: document.getElementById("variable-keep-history").checked,
  };
}

// Réinitialiser le formulaire
function resetVariableForm() {
  variableForm.reset();
  editingVariableId = null;
  autoName = "";
  variableSubmit.textContent = "Ajouter la variable";
  variableFormTitle.textContent = "Ajouter une variable";
  variableCancel.hidden = true;
}

// Afficher les variables enregistrées
async function loadVariables() {
  try {
    variables = await variableAPI.getAll();
    variableList.replaceChildren();
    connectionCells.clear();

    if (variables.length === 0) {
      const row = variableList.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 9;
      cell.textContent = "Aucune variable enregistrée.";
      return;
    }

    variables.forEach((variable) => {
      const row = variableList.insertRow();

      const cells = [
        variable.name,
        variable.plc_name,
        variable.register_address,
        variable.data_type,
        limitsText(variable),
        `${variable.interval_ms} ms`,
        (Number(variable.enabled) === 1 ? "Activée" : "Désactivée") +
          (Number(variable.keep_history) === 1 ? " · historique conservé" : ""),
      ];

      cells.forEach((value) => {
        const cell = row.insertCell();
        cell.textContent = value;
      });

      const actions = row.insertCell();

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.textContent = "Modifier";
      editButton.addEventListener("click", () => {
        editVariable(variable.id);
      });

      const toggleButton = document.createElement("button");
      toggleButton.type = "button";
      toggleButton.textContent =
        Number(variable.enabled) === 1 ? "Désactiver" : "Activer";
      toggleButton.addEventListener("click", () => {
        toggleVariable(variable);
      });

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "editor-only"; // suppression : modérateur ou administrateur
      deleteButton.textContent = "Supprimer";
      deleteButton.addEventListener("click", () => {
        deleteVariable(variable.id);
      });

      actions.append(editButton, " ", toggleButton, " ", deleteButton);

      const connection = row.insertCell();
      connectionCells.set(variable.id, connection);
    });
    renderConnections(await loadConnectionStatus());
  } catch (error) {
    showVariableMessage(error.message, true);
  }
}

// Préparer une modification
function editVariable(id) {
  const variable = variables.find((v) => v.id === id);
  if (!variable) return;

  variablePLC.value = variable.plc_id;
  document.getElementById("variable-name").value = variable.name;
  document.getElementById("register-address").value = variable.register_address;
  document.getElementById("register-type").value = variable.register_type;
  document.getElementById("data-type").value = variable.data_type;
  document.getElementById("word-order").value = variable.word_order;
  document.getElementById("variable-unit").value = variable.unit || "";
  document.getElementById("variable-formula").value = variable.formula || "";
  document.getElementById("variable-min").value = variable.min_value ?? "";
  document.getElementById("variable-max").value = variable.max_value ?? "";
  document.getElementById("interval-ms").value = variable.interval_ms;
  document.getElementById("variable-enabled").checked =
    Number(variable.enabled) === 1;
  document.getElementById("variable-keep-history").checked =
    Number(variable.keep_history) === 1;

  editingVariableId = id;
  variableSubmit.textContent = "Enregistrer";
  variableFormTitle.textContent = "Modifier une variable";
  variableCancel.hidden = false;

  variableForm.scrollIntoView({ behavior: "smooth" });
}

// Activer ou désactiver une variable
async function toggleVariable(variable) {
  try {
    const data = {
      plc_id: variable.plc_id,
      name: variable.name,
      register_address: variable.register_address,
      register_type: variable.register_type,
      data_type: variable.data_type,
      word_order: variable.word_order,
      unit: variable.unit || "",
      formula: variable.formula || "",
      min_value: toLimit(variable.min_value),
      max_value: toLimit(variable.max_value),
      interval_ms: variable.interval_ms,
      enabled: Number(variable.enabled) !== 1,
      keep_history: Number(variable.keep_history) === 1,
    };

    await variableAPI.update(variable.id, data);
    await loadVariables();

    showVariableMessage("État de la variable modifié.");
  } catch (error) {
    showVariableMessage(error.message, true);
  }
}

// Supprimer une variable
async function deleteVariable(id) {
  if (!confirm("Voulez-vous supprimer cette variable ?")) {
    return;
  }

  try {
    try {
      await variableAPI.delete(id);
    } catch (error) {
      if (error.status !== 409 || !error.data) throw error;
      const { measurements = 0, alarms = 0 } = error.data;

      const name = variables.find((v) => v.id === id)?.name || "Cette variable";
      const confirmed = confirm(
        `${name} a un historique : mesures : ${measurements.toLocaleString("fr-FR")}, ` +
          `alarmes : ${alarms.toLocaleString("fr-FR")}.\n\n` +
          "Supprimer aussi tout son historique ? Cette action est définitive.\n" +
          "(Pour garder l'historique, annulez et utilisez « Désactiver ».)",
      );
      if (!confirmed) return;

      await variableAPI.delete(id, true);
    }

    if (editingVariableId === id) {
      resetVariableForm();
    }

    await loadVariables();
    showVariableMessage("Variable supprimée avec succès.");
  } catch (error) {
    showVariableMessage(error.message, true);
  }
}

// Ajouter ou modifier une variable
variableForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const data = getVariableFormData();
  variableSubmit.disabled = true;

  try {
    if (editingVariableId === null) {
      await variableAPI.create(data);
      showVariableMessage("Variable ajoutée avec succès.");
    } else {
      await variableAPI.update(editingVariableId, data);
      showVariableMessage("Variable modifiée avec succès.");
    }

    resetVariableForm();
    await loadVariables();
  } catch (error) {
    showVariableMessage(error.message, true);
  } finally {
    variableSubmit.disabled = false;
  }
});

variableCancel.addEventListener("click", resetVariableForm);

// Repère Schneider saisi dans « Adresse du registre » : %MW400 (mot), %MD400 (double mot),
// %MF400 (réel) ou juste 400. %MD/%MF occupent %MW400 et %MW401, mot de poids faible en premier.
const REGISTER_KINDS = {
  MW: { data_type: "int16", word_order: "ABCD" },
  MD: { data_type: "int32", word_order: "CDAB" },
  MF: { data_type: "float32", word_order: "CDAB" },
};

function parseRegister(text) {
  const match = /^\s*%?\s*(M[WDF])?\s*(\d{1,5})\s*$/i.exec(text);
  if (!match) return null;
  const kind = match[1] ? match[1].toUpperCase() : null;
  return { kind, address: Number(match[2]) };
}

// En tapant %MW400 : adresse 400, Holding Register, INT16 et nom « MW400 »
// (le nom seulement s'il est vide ou encore celui proposé, jamais en modification)
const variableName = document.getElementById("variable-name");
let autoName = "";

document.getElementById("register-address").addEventListener("input", (event) => {
  const parsed = parseRegister(event.target.value);
  if (!parsed?.kind) return;

  const { data_type, word_order } = REGISTER_KINDS[parsed.kind];
  document.getElementById("register-type").value = "holding";
  document.getElementById("data-type").value = data_type;
  document.getElementById("word-order").value = word_order;

  if (editingVariableId === null && variableName.value === autoName) {
    autoName = `${parsed.kind}${parsed.address}`;
    variableName.value = autoName;
  }
});

// L'adresse enregistrée est le nombre seul : « %MW400 » devient « 400 » en quittant le champ
document.getElementById("register-address").addEventListener("change", (event) => {
  const parsed = parseRegister(event.target.value);
  if (parsed) event.target.value = parsed.address;
});

// Import CSV : le serveur vérifie tout et n'importe rien si une ligne est fausse
const importForm = document.getElementById("import-form");
const importResult = document.getElementById("import-result");

function showImportResult(title, lines, isError) {
  const heading = document.createElement("p");
  heading.textContent = title;
  heading.style.color = isError ? "var(--fault)" : "var(--ok)";
  const list = document.createElement("ul");
  lines.forEach((text) => {
    const item = document.createElement("li");
    item.textContent = text;
    list.append(item);
  });
  importResult.replaceChildren(heading, ...(lines.length ? [list] : []));
}

// Excel enregistre souvent en Windows-1252 (« CSV séparateur point-virgule ») : sans ça, « °C » devient « Â°C »
async function readCSVFile(file) {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

importForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = document.getElementById("import-submit");
  const file = document.getElementById("import-file").files[0];
  const plcId = document.getElementById("import-plc").value;
  if (!file || !plcId) return;

  button.disabled = true;
  importResult.replaceChildren();

  try {
    const result = await variableRequest(`/variables/import?plcId=${encodeURIComponent(plcId)}`, {
      method: "POST",
      headers: { "Content-Type": "text/csv" },
      body: await readCSVFile(file),
    });

    showImportResult(
      `${result.imported} variable${result.imported > 1 ? "s" : ""} importée${result.imported > 1 ? "s" : ""}` +
        (result.skipped.length ? `, ${result.skipped.length} ignorée${result.skipped.length > 1 ? "s" : ""} (adresse déjà présente) :` : "."),
      result.skipped.map((s) => `Ligne ${s.line} : ${s.name} (adresse ${s.register_address})`),
      false,
    );
    importForm.reset();
    await loadVariables();
  } catch (error) {
    showImportResult(error.message, error.data?.errors || [], true);
  } finally {
    button.disabled = false;
  }
});

// ---------- État de connexion (voyant vert / rouge) ----------

// null si l'état n'a pas pu être lu : les voyants passent en gris
async function loadConnectionStatus() {
  try {
    return await variableRequest("/variables/status");
  } catch {
    return null;
  }
}

const CONNECTION_LABELS = {
  connected: "Connectée",
  disconnected: "Déconnectée",
  pending: "En attente",
  disabled: "Non lue",
  unknown: "Inconnu",
};

function renderConnections(statuses) {
  const byId = new Map((statuses || []).map((s) => [s.variable_id, s]));

  for (const [id, cell] of connectionCells) {
    const variable = variables.find((v) => v.id === id);
    const status = byId.get(id);
    // Absente des tâches d'acquisition : variable ou automate désactivé
    const state = !statuses ? "unknown" : status ? status.state : "disabled";

    let title = "";
    if (state === "connected" && status.last_read_at) {
      title = `Dernière lecture réussie : ${new Date(status.last_read_at).toLocaleString("fr-FR")}`;
    } else if (state === "disconnected") {
      title = `Lecture en échec : ${status.error || "erreur inconnue"}`;
    } else if (state === "pending") {
      title = "Première lecture en cours";
    } else if (state === "disabled") {
      title = Number(variable?.enabled) === 1 ? "Automate désactivé" : "Variable désactivée";
    } else {
      title = "État de connexion indisponible";
    }

    const badge = document.createElement("span");
    badge.className = "connection";
    badge.dataset.state = state;
    badge.title = title;
    badge.textContent = CONNECTION_LABELS[state];
    cell.replaceChildren(badge);
  }
}

async function refreshConnections() {
  if (connectionCells.size) renderConnections(await loadConnectionStatus());
}

// Initialisation de la page
async function initializeVariables() {
  await loadVariablePLCs();
  await loadVariables();
  setInterval(refreshConnections, STATUS_REFRESH_MS);
}

initializeVariables();
