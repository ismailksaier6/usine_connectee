// Gestion des comptes : réservée à l'administrateur (le serveur refuse aussi)

const ROLE_LABELS = { admin: "Administrateur", moderator: "Modérateur", operator: "Opérateur" };

const userForm = document.getElementById("user-form");
const userList = document.getElementById("user-list");
const userMessage = document.getElementById("user-message");
const passwordDialog = document.getElementById("password-dialog");
const passwordForm = document.getElementById("password-form");
const passwordTitle = document.getElementById("password-title");
const newPassword = document.getElementById("new-password");

let users = [];
let me = null;
let passwordUserId = null;

function showMessage(text, isError = false) {
  userMessage.textContent = text;
  userMessage.style.color = isError ? "var(--fault)" : "var(--ok)";
}

function cell(row, text) {
  const td = row.insertCell();
  td.textContent = text;
  return td;
}

function renderUsers() {
  userList.replaceChildren();

  users.forEach((user) => {
    const row = userList.insertRow();
    const self = me && user.id === me.id;

    cell(row, self ? `${user.username} (vous)` : user.username);

    // Rôle modifiable directement dans le tableau, sauf le sien
    const roleCell = row.insertCell();
    const select = document.createElement("select");
    select.className = "role-select";
    select.setAttribute("aria-label", `Rôle de ${user.username}`);
    for (const [value, label] of Object.entries(ROLE_LABELS)) {
      select.add(new Option(label, value, false, value === user.role));
    }
    select.disabled = self;
    if (self) select.title = "Vous ne pouvez pas changer votre propre rôle";
    select.addEventListener("change", () => changeRole(user, select));
    roleCell.append(select);

    cell(row, new Date(user.created_at).toLocaleDateString("fr-FR"));

    const actions = row.insertCell();
    const passwordButton = document.createElement("button");
    passwordButton.type = "button";
    passwordButton.textContent = "Nouveau mot de passe";
    passwordButton.addEventListener("click", () => openPasswordDialog(user));
    actions.append(passwordButton);

    if (!self) {
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.textContent = "Supprimer";
      deleteButton.addEventListener("click", () => deleteUser(user));
      actions.append(" ", deleteButton);
    }
  });
}

async function loadUsers() {
  try {
    [users, me] = await Promise.all([apiRequest("/users"), apiRequest("/auth/me")]);
    renderUsers();
  } catch (error) {
    showMessage(error.message, true);
  }
}

async function changeRole(user, select) {
  const role = select.value;
  try {
    await apiRequest(`/users/${user.id}`, { method: "PUT", body: JSON.stringify({ role }) });
    user.role = role;
    showMessage(`${user.username} est maintenant ${ROLE_LABELS[role].toLowerCase()}.`);
  } catch (error) {
    select.value = user.role; // refusé : on revient au rôle enregistré
    showMessage(error.message, true);
  }
}

async function deleteUser(user) {
  if (!confirm(`Supprimer le compte « ${user.username} » ?`)) return;
  try {
    await apiRequest(`/users/${user.id}`, { method: "DELETE" });
    showMessage(`Compte « ${user.username} » supprimé.`);
    await loadUsers();
  } catch (error) {
    showMessage(error.message, true);
  }
}

function openPasswordDialog(user) {
  passwordUserId = user.id;
  passwordTitle.textContent = `Nouveau mot de passe pour ${user.username}`;
  passwordForm.reset();
  passwordDialog.showModal();
  newPassword.focus();
}

passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const user = users.find((u) => u.id === passwordUserId);
  try {
    await apiRequest(`/users/${passwordUserId}`, {
      method: "PUT",
      body: JSON.stringify({ password: newPassword.value }),
    });
    passwordDialog.close();
    showMessage(`Mot de passe de ${user?.username ?? "l'utilisateur"} modifié.`);
  } catch (error) {
    passwordDialog.close();
    showMessage(error.message, true);
  }
});

document.getElementById("password-cancel").addEventListener("click", () => passwordDialog.close());

userForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = {
    username: document.getElementById("user-name").value.trim(),
    password: document.getElementById("user-password").value,
    role: document.getElementById("user-role").value,
  };

  try {
    await apiRequest("/users", { method: "POST", body: JSON.stringify(data) });
    userForm.reset();
    showMessage(`Compte « ${data.username} » créé (${ROLE_LABELS[data.role].toLowerCase()}).`);
    await loadUsers();
  } catch (error) {
    showMessage(error.message, true);
  }
});

loadUsers();
