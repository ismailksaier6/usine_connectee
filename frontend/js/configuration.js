const form = document.getElementById("plc-form");
const plcList = document.getElementById("plc-list");
const message = document.getElementById("message");
const submitBtn = document.getElementById("submit-btn");
const cancelBtn = document.getElementById("cancel-btn");
const formTitle = document.getElementById("form-title");

let editingId = null;
let plcs = [];

function showMessage(text, isError = false) {
  message.textContent = text;
  message.style.color = isError ? "var(--fault)" : "var(--ok)";
}

function resetForm() {
  form.reset();
  editingId = null;
  submitBtn.textContent = "Ajouter";
  formTitle.textContent = "Ajouter un automate";
  cancelBtn.hidden = true;
}

function getFormData() {
  return {
    name: document.getElementById("name").value.trim(),
    ip_address: document.getElementById("ip_address").value.trim(),
    port: Number(document.getElementById("port").value),
    unit_id: Number(document.getElementById("unit_id").value),
  };
}

async function loadPLCs() {
  try {
    plcs = await plcAPI.getAll();
    plcList.replaceChildren();

    if (plcs.length === 0) {
      const row = plcList.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 5;
      cell.textContent = "Aucun automate enregistré.";
      return;
    }

    plcs.forEach((plc) => {
      const row = plcList.insertRow();

      [plc.name, plc.ip_address, plc.port, plc.unit_id].forEach((value) => {
        const cell = row.insertCell();
        cell.textContent = value;
      });

      const actions = row.insertCell();

      const editBtn = document.createElement("button");
      editBtn.textContent = "Modifier";
      editBtn.type = "button";
      editBtn.addEventListener("click", () => editPLC(plc.id));

      const deleteBtn = document.createElement("button");
      deleteBtn.textContent = "Supprimer";
      deleteBtn.type = "button";
      deleteBtn.className = "editor-only"; // suppression : modérateur ou administrateur
      deleteBtn.addEventListener("click", () => deletePLC(plc.id));

      actions.append(editBtn, " ", deleteBtn);
    });
  } catch (error) {
    showMessage(error.message, true);
  }
}

function editPLC(id) {
  const plc = plcs.find((item) => item.id === id);
  if (!plc) return;

  document.getElementById("name").value = plc.name;
  document.getElementById("ip_address").value = plc.ip_address;
  document.getElementById("port").value = plc.port;
  document.getElementById("unit_id").value = plc.unit_id;

  editingId = id;
  submitBtn.textContent = "Enregistrer";
  formTitle.textContent = "Modifier un automate";
  cancelBtn.hidden = false;

  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function deletePLC(id) {
  if (!confirm("Voulez-vous supprimer cet automate ?")) {
    return;
  }

  try {
    await plcAPI.delete(id);

    if (editingId === id) resetForm();

    await loadPLCs();
    showMessage("Automate supprimé avec succès.");
  } catch (error) {
    showMessage(error.message, true);
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const data = getFormData();
  submitBtn.disabled = true;

  try {
    if (editingId !== null) {
      await plcAPI.update(editingId, data);
      showMessage("Automate modifié avec succès.");
    } else {
      await plcAPI.create(data);
      showMessage("Automate ajouté avec succès.");
    }

    resetForm();
    await loadPLCs();
  } catch (error) {
    showMessage(error.message, true);
  } finally {
    submitBtn.disabled = false;
  }
});

cancelBtn.addEventListener("click", resetForm);

loadPLCs();
