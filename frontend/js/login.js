const loginForm = document.getElementById("login-form");
const loginMessage = document.getElementById("login-message");
const loginButton = loginForm.querySelector('button[type="submit"]');
const passwordInput = document.getElementById("password");
const passwordToggle = document.getElementById("password-toggle");

// Afficher / masquer le mot de passe
passwordToggle.addEventListener("click", () => {
  const show = passwordInput.type === "password";
  passwordInput.type = show ? "text" : "password";
  passwordToggle.setAttribute("aria-pressed", String(show));
  passwordToggle.setAttribute("aria-label", show ? "Masquer le mot de passe" : "Afficher le mot de passe");
});

// Champ obligatoire : message sous le champ tant qu'il est vide
function checkField(id) {
  const input = document.getElementById(id);
  const valid = input.value.trim() !== "";
  input.setAttribute("aria-invalid", String(!valid));
  document.getElementById(`${id}-error`).hidden = valid;
  return valid;
}

["username", "password"].forEach((id) => {
  document.getElementById(id).addEventListener("input", () => checkField(id));
});

function setLoading(loading) {
  loginButton.disabled = loading;
  loginButton.classList.toggle("loading", loading);
  loginButton.querySelector(".label").textContent = loading ? "Connexion…" : "Se connecter";
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginMessage.textContent = "";
  loginMessage.classList.remove("login-error");

  const valid = [checkField("username"), checkField("password")].every(Boolean);
  if (!valid) {
    loginForm.querySelector('[aria-invalid="true"]').focus();
    return;
  }

  setLoading(true);

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: document.getElementById("username").value,
        password: passwordInput.value,
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || `Erreur HTTP ${response.status}`);
    }

    location.replace("index.html");
  } catch (error) {
    loginMessage.textContent = error.message;
    loginMessage.classList.add("login-error");
    passwordInput.select();
    setLoading(false);
  }
});
