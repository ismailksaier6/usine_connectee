// Commun à toutes les pages : thème clair / sombre et onglet actif.
// Chargé dans <head> pour appliquer le thème avant l'affichage.
(function () {
  const KEY = "theme";
  const root = document.documentElement;

  try {
    if (localStorage.getItem(KEY) === "dark") root.dataset.theme = "dark";
  } catch {
    // Stockage indisponible (navigation privée) : thème clair par défaut
  }

  document.addEventListener("DOMContentLoaded", () => {
    // Onglet de la page courante
    const page = location.pathname.split("/").pop() || "index.html";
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
  });
})();
