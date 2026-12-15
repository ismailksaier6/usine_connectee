// Import de variables depuis un fichier CSV (une variable par ligne, en-tête obligatoire).
// Lecture et vérification seulement : l'écriture en base est faite par le contrôleur.
const { validateVariable } = require("../utils/validators");

const MAX_ROWS = 1000;

// Repère Schneider : %MW400 (mot), %MD400 (double mot), %MF400 (réel) ou 400.
// Même règle que le formulaire (frontend/js/variables.js) : %MD/%MF = mot de poids faible en premier.
const REGISTER_KINDS = {
  MW: { data_type: "int16", word_order: "ABCD" },
  MD: { data_type: "int32", word_order: "CDAB" },
  MF: { data_type: "float32", word_order: "CDAB" },
};

function parseAddress(text) {
  const match = /^\s*%?\s*(M[WDF])?\s*(\d{1,5})\s*$/i.exec(text);
  if (!match) return null;
  const kind = REGISTER_KINDS[(match[1] || "MW").toUpperCase()];
  return { register_address: Number(match[2]), register_type: "holding", ...kind };
}

// Découpe le texte en lignes de champs ; gère les guillemets comme Excel ("a;b", "dit ""oui""")
function splitCSV(text, separator) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === separator) { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  row.push(field);
  rows.push(row);
  return rows;
}

// « Unité », « unite », « UNITE » → « unite »
const normalize = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

const BOOLEANS = { oui: true, vrai: true, true: true, 1: true, non: false, faux: false, false: false, 0: false };

// Renvoie { rows: [{ line, value }], errors: ["Ligne 3 : ..."] } ; value est prête pour l'INSERT
function parseVariablesCSV(text, plcId) {
  const clean = String(text).replace(/^﻿/, "");
  const firstLine = clean.split("\n", 1)[0];
  const separator = firstLine.includes(";") || !firstLine.includes(",") ? ";" : ",";
  const [header, ...lines] = splitCSV(clean, separator);
  const columns = header.map(normalize);

  for (const required of ["nom", "adresse"]) {
    if (!columns.includes(required)) {
      return { rows: [], errors: [`Colonne « ${required} » manquante dans la première ligne`] };
    }
  }

  const rows = [];
  const errors = [];
  let count = 0;

  lines.forEach((cells, index) => {
    const line = index + 2; // la ligne 1 est l'en-tête
    if (cells.every((c) => !c.trim())) return; // lignes vides (souvent en fin de fichier)
    if (++count > MAX_ROWS) {
      if (count === MAX_ROWS + 1) errors.push(`Plus de ${MAX_ROWS} variables : découpez le fichier`);
      return;
    }

    const cell = (name) => {
      const i = columns.indexOf(name);
      return i === -1 || cells[i] === undefined ? "" : cells[i].trim();
    };
    const fail = (message) => errors.push(`Ligne ${line} : ${message}`);

    const address = parseAddress(cell("adresse"));
    if (!address) return fail(`adresse « ${cell("adresse")} » invalide (ex. %MW400 ou 400)`);

    const body = { plc_id: plcId, name: cell("nom"), unit: cell("unite"), formula: cell("equation"), ...address };

    for (const [column, key] of [["type_registre", "register_type"], ["type_donnees", "data_type"], ["ordre_mots", "word_order"]]) {
      if (cell(column)) body[key] = cell(column).toLowerCase().replace(/^(abcd|cdab|badc|dcba)$/, (m) => m.toUpperCase());
    }

    if (cell("frequence_ms")) {
      body.interval_ms = Number(cell("frequence_ms"));
      if (!Number.isInteger(body.interval_ms)) return fail(`fréquence « ${cell("frequence_ms")} » invalide`);
    }

    for (const [column, key] of [["min", "min_value"], ["max", "max_value"]]) {
      if (!cell(column)) continue;
      body[key] = Number(cell(column).replace(",", "."));
      if (!Number.isFinite(body[key])) return fail(`${column} « ${cell(column)} » invalide`);
    }

    for (const [column, key] of [["activee", "enabled"], ["historique", "keep_history"]]) {
      const raw = normalize(cell(column));
      if (!raw) continue;
      if (!(raw in BOOLEANS)) return fail(`« ${cell(column)} » dans ${column} : mettez oui ou non`);
      body[key] = BOOLEANS[raw];
    }

    const validation = validateVariable(body);
    if (!validation.ok) return fail(validation.error);
    rows.push({ line, value: validation.value });
  });

  if (rows.length === 0 && errors.length === 0) errors.push("Aucune variable dans le fichier");
  return { rows, errors };
}

module.exports = { parseVariablesCSV, parseAddress, splitCSV };
