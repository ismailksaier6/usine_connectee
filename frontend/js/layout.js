// Commun à toutes les pages : thème sombre / clair, couleurs adaptées et onglet actif.
// Chargé dans <head> pour appliquer le thème avant l'affichage.
(function () {
  // Texte, clé (attribut data- et stockage), valeur activée, valeur désactivée
  const SWITCHES = [
    ["Mode clair", "theme", "light", "dark"],
    ["Couleurs adaptées", "colors", "adapted", "default"],
  ];
  const ROLE_LABELS = { admin: "Administrateur", moderator: "Modérateur", operator: "Opérateur" };
  const root = document.documentElement;

  try {
    SWITCHES.forEach(([, key, on]) => {
      if (localStorage.getItem(key) === on) root.dataset[key] = on;
    });
  } catch {
    // Stockage indisponible (navigation privée) : affichage par défaut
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

  // Nom d'une icône du menu : visible au survol, toujours lu par les lecteurs d'écran
  function railLabel(text) {
    const label = document.createElement("span");
    label.className = "rail-label";
    label.textContent = text;
    return label;
  }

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

    // Interrupteurs d'affichage (mode sombre, couleurs adaptées)
    SWITCHES.forEach(([label, key, on, off]) => {
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "rail-button";
      toggle.dataset.action = key;
      toggle.append(railLabel(label));
      toggle.setAttribute("aria-pressed", String(root.dataset[key] === on));

      toggle.addEventListener("click", () => {
        const active = root.dataset[key] !== on;

        if (active) root.dataset[key] = on;
        else delete root.dataset[key];

        toggle.setAttribute("aria-pressed", String(active));

        try {
          localStorage.setItem(key, active ? on : off);
        } catch {
          // Le choix ne sera pas mémorisé
        }

        // Le tableau de bord recolore ses graphiques
        document.dispatchEvent(new Event("themechange"));
      });

      document.querySelector("header").append(toggle);
    });

    // Utilisateur connecté et déconnexion
    currentUser.then((user) => {
      if (!user) return;

      // Gestion des utilisateurs : onglet visible pour l'administrateur seulement
      if (user.role === "admin") {
        const link = document.createElement("a");
        link.href = "users.html";
        link.append(railLabel("Utilisateurs"));
        if (page === "users.html") link.setAttribute("aria-current", "page");
        document.querySelector("header nav")?.append(link);
      }

      const session = document.createElement("p");
      session.className = "session";
      session.textContent = `${user.username}, ${(ROLE_LABELS[user.role] || user.role).toLowerCase()}`;
      document.querySelector(".page-heading").append(session);

      const logout = document.createElement("button");
      logout.type = "button";
      logout.className = "rail-button";
      logout.dataset.action = "logout";
      logout.append(railLabel("Déconnexion"));
      logout.addEventListener("click", async () => {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        location.replace("login.html");
      });

      document.querySelector("header").append(logout);
    });
  });
})();
