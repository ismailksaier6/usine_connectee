const { isIP } = require("node:net");
const { compileFormula } = require("./formula");

function validatePLC(body) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    return { ok: false, error: "Corps JSON invalide" };
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const ip_address =
    typeof body.ip_address === "string" ? body.ip_address.trim() : "";
  const port = body.port === undefined ? 502 : body.port;
  const unit_id = body.unit_id === undefined ? 1 : body.unit_id;
  if (!name || name.length > 100)
    return { ok: false, error: "Nom invalide (1 à 100 caractères)" };
  if (!isIP(ip_address)) return { ok: false, error: "Adresse IP invalide" };
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    return { ok: false, error: "Port invalide" };
  if (!Number.isInteger(unit_id) || unit_id < 0 || unit_id > 255)
    return { ok: false, error: "Unit ID invalide" };
  return { ok: true, value: { name, ip_address, port, unit_id } };
}

function validateVariable(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Données JSON invalides" };
  }

  const {
    plc_id,
    name,
    register_address,
    register_type = "holding",
    data_type = "uint16",
    word_order = "ABCD",
    unit = "",
    interval_ms = 1000,
    enabled = true,
    keep_history = false,
    formula = null,
    min_value = null,
    max_value = null,
  } = body;

  if (!Number.isInteger(plc_id) || plc_id < 1) {
    return { ok: false, error: "Automate invalide" };
  }

  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
    return { ok: false, error: "Nom invalide" };
  }

  const types = ["int16", "uint16", "int32", "uint32", "float32"];
  const orders = ["ABCD", "CDAB", "BADC", "DCBA"];

  if (
    !Number.isInteger(register_address) ||
    register_address < 0 ||
    register_address > 65535
  ) {
    return { ok: false, error: "Adresse de registre invalide" };
  }

  if (
    !["holding", "input"].includes(register_type) ||
    !types.includes(data_type) ||
    !orders.includes(word_order)
  ) {
    return { ok: false, error: "Format Modbus invalide" };
  }

  const registerCount = ["int16", "uint16"].includes(data_type) ? 1 : 2;
  if (register_address + registerCount > 65536) {
    return { ok: false, error: "Registre hors plage" };
  }

  if (!Number.isInteger(interval_ms) || interval_ms < 200) {
    return { ok: false, error: "Intervalle invalide" };
  }

  if (
    typeof unit !== "string" ||
    unit.length > 24 ||
    typeof enabled !== "boolean"
  ) {
    return { ok: false, error: "Unité ou activation invalide" };
  }

  if (typeof keep_history !== "boolean") {
    return { ok: false, error: "Option de conservation invalide" };
  }

  // Vide = pas de conversion (valeur brute)
  if (formula !== null && typeof formula !== "string") {
    return { ok: false, error: "Équation invalide" };
  }
  const cleanFormula = formula && formula.trim() ? formula.trim() : null;
  if (cleanFormula) {
    try {
      compileFormula(cleanFormula);
    } catch (error) {
      return { ok: false, error: `Équation invalide : ${error.message}` };
    }
  }

  // Seuils d'alarme, dans l'unité affichée (après l'équation) ; null = pas de seuil
  if (min_value !== null && !Number.isFinite(min_value)) {
    return { ok: false, error: "Seuil min invalide" };
  }
  if (max_value !== null && !Number.isFinite(max_value)) {
    return { ok: false, error: "Seuil max invalide" };
  }
  if (min_value !== null && max_value !== null && min_value >= max_value) {
    return { ok: false, error: "Le seuil min doit être inférieur au max" };
  }

  return {
    ok: true,
    value: {
      plc_id,
      name: name.trim(),
      register_address,
      register_type,
      data_type,
      word_order,
      unit,
      interval_ms,
      enabled,
      keep_history,
      formula: cleanFormula,
      min_value,
      max_value,
    },
  };
}

module.exports = { validatePLC, validateVariable };
