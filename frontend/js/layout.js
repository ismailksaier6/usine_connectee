// Commun à toutes les pages : thème clair / sombre et onglet actif.
// Chargé dans <head> pour appliquer le thème avant l'affichage.
(function () {
  const KEY = "theme";
  const ROLE_LABELS = { admin: "Administrateur", moderator: "Modérateur", operator: "Opérateur" };
  const root = document.documentElement;

  try {
    if (localStorage.getItem(KEY) === "dark") root.dataset.theme = "dark";
  } catch {
    // Stockage indisponible (navigation privée) : thème clair par défaut
  }

  const page = location.pathname.split("/").pop() || "index.html";
  const onLoginPage = page === "login.html";
  let currentUser = Promise.resolve(null);

  if (!onLoginPage) {
    // Toutes les pages font leurs appels avec fetch : une réponse 401
    // (pas connecté ou session expirée) renvoie vers la page de connexion
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const response = await nativeFetch(...args);
      if (response.status === 401) location.replace("login.html");
      return response;
    };

    currentUser = fetch("/api/auth/me", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((user) => {
        // Le CSS masque les actions .editor-only et .admin-only selon le rôle
        if (user) root.dataset.role = user.role;
        return user;
      })
      .catch(() => null);
  }

  // Nombre d'alarmes : pastille « à acquitter » du menu, et compteur du tableau de bord (évènement)
  const ALARM_REFRESH_MS = 5000;

  window.refreshAlarmBadge = async () => {
    try {
      const response = await fetch("/api/alarms/summary", { cache: "no-store" });
      if (!response.ok) return;
      const summary = await response.json();
      const badge = document.querySelector(".alarm-badge");
      badge.textContent = summary.unacknowledged;
      badge.title = `${summary.unacknowledged} alarme(s) à acquitter`;
      badge.hidden = summary.unacknowledged === 0;
      document.dispatchEvent(new CustomEvent("alarmsummary", { detail: summary }));
    } catch {
      // Réseau coupé : la pastille garde sa dernière valeur jusqu'au prochain essai
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    if (!onLoginPage) {
      window.refreshAlarmBadge();
      setInterval(window.refreshAlarmBadge, ALARM_REFRESH_MS);
    }

    // Onglet de la page courante
    document.querySelectorAll("header nav a").forEach((link) => {
      if (link.getAttribute("href") === page) {
        link.setAttribute("aria-current", "page");
      }
    });

    // Interrupteur du mode sombre
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "theme-toggle";
    toggle.textContent = "Mode sombre";
    toggle.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));

    toggle.addEventListener("click", () => {
      const dark = root.dataset.theme !== "dark";

      if (dark) root.dataset.theme = "dark";
      else delete root.dataset.theme;

      toggle.setAttribute("aria-pressed", String(dark));

      try {
        localStorage.setItem(KEY, dark ? "dark" : "light");
      } catch {
        // Le choix ne sera pas mémorisé
      }

      // Le tableau de bord recolore ses graphiques
      document.dispatchEvent(new Event("themechange"));
    });

    document.querySelector("header").append(toggle);

    // Utilisateur connecté et déconnexion
    currentUser.then((user) => {
      if (!user) return;

      // Gestion des utilisateurs : onglet visible pour l'administrateur seulement
      if (user.role === "admin") {
        const link = document.createElement("a");
        link.href = "users.html";
        link.textContent = "Utilisateurs";
        if (page === "users.html") link.setAttribute("aria-current", "page");
        document.querySelector("header nav")?.append(link);
      }

      const session = document.createElement("div");
      session.className = "session";

      const name = document.createElement("span");
      name.textContent = `${user.username} · ${ROLE_LABELS[user.role] || user.role}`;

      const logout = document.createElement("button");
      logout.type = "button";
      logout.textContent = "Déconnexion";
      logout.addEventListener("click", async () => {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        location.replace("login.html");
      });

      session.append(name, logout);
      document.querySelector("header").append(session);
    });
  });
})();
