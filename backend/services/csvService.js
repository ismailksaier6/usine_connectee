// Séparateur « ; » : Excel en français l'ouvre directement en colonnes
const SEPARATOR = ";";

// Échapper un champ texte (guillemets, séparateur, retour à la ligne)
function escapeField(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Texte saisi par l'utilisateur : empêcher Excel de l'interpréter comme une formule
function safeText(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

// Mesures -> texte CSV
function generateCSV(rows) {
  const header = ["date_utc", "variable_id", "variable", "valeur", "unite"];
  const lines = rows.map((m) =>
    [
      new Date(m.recorded_at).toISOString(),
      m.variable_id,
      safeText(m.variable_name),
      m.value,
      safeText(m.unit),
    ].map(escapeField).join(SEPARATOR)
  );
  // BOM UTF-8 : Excel affiche correctement les accents et « ° »
  return "﻿" + [header.join(SEPARATOR), ...lines].join("\r\n") + "\r\n";
}

module.exports = { generateCSV, escapeField };
