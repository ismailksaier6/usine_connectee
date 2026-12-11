const variableForm = document.getElementById("variable-form");
const variableList = document.getElementById("variable-list");
const variableMessage = document.getElementById("variable-message");
const variableSubmit = document.getElementById("variable-submit");
const variableCancel = document.getElementById("variable-cancel");
const variableFormTitle = document.getElementById("variable-form-title");
const variablePLC = document.getElementById("variable-plc");

let variables = [];
let editingVariableId = null;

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
    throw new Error(error.error || `Erreur HTTP ${response.status}`);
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

  delete: (id) =>
    variableRequest(`/variables/${id}`, {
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
  } catch (error) {
    showVariableMessage(error.message, true);
  }
}

// Récupérer les informations du formulaire
function getVariableFormData() {
  return {
    plc_id: Number(variablePLC.value),
    name: document.getElementById("variable-name").value.trim(),
    register_address: Number(document.getElementById("register-address").value),
    register_type: document.getElementById("register-type").value,
    data_type: document.getElementById("data-type").value,
    word_order: document.getElementById("word-order").value,
    unit: document.getElementById("variable-unit").value.trim(),
    formula: document.getElementById("variable-formula").value.trim(),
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

    if (variables.length === 0) {
      const row = variableList.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 7;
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
      deleteButton.className = "admin-only";
      deleteButton.textContent = "Supprimer";
      deleteButton.addEventListener("click", () => {
        deleteVariable(variable.id);
      });

      actions.append(editButton, " ", toggleButton, " ", deleteButton);
    });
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
    await variableAPI.delete(id);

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

// Nouvelle variable : l'adresse propose le nom (401 → « MW401 »),
// tant que le nom est vide ou encore celui proposé (jamais en modification)
const variableName = document.getElementById("variable-name");
let autoName = "";

document.getElementById("register-address").addEventListener("input", (event) => {
  if (editingVariableId !== null || variableName.value !== autoName) return;
  autoName = event.target.value === "" ? "" : `MW${event.target.value}`;
  variableName.value = autoName;
});

// Initialisation de la page
async function initializeVariables() {
  await loadVariablePLCs();
  await loadVariables();
}

initializeVariables();
