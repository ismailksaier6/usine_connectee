const pool = require("../config/database");
const { applyFormula } = require("../utils/formula");

// La base garde la valeur brute ; l'équation de la variable s'applique à la lecture,
// donc corriger une équation corrige aussi tout l'historique
function convert(rows) {
  return rows.map(({ formula, ...row }) => ({ ...row, value: applyFormula(formula, row.value) }));
}

// Enregistrer une mesure horodatée
async function saveMeasurement(variableId, value, recordedAt = new Date()) {
  await pool.query(
    "INSERT INTO measurements (variable_id, value, recorded_at) VALUES (?, ?, ?)",
    [variableId, value, recordedAt]
  );
}

// Dernière mesure de chaque variable
async function getLatestValues() {
  return convert(await pool.query(`
    SELECT m.variable_id, m.value, m.recorded_at, v.formula
    FROM measurements m
    JOIN variables v ON v.id = m.variable_id
    JOIN (
      SELECT variable_id, MAX(recorded_at) AS recorded_at
      FROM measurements
      GROUP BY variable_id
    ) last ON last.variable_id = m.variable_id AND last.recorded_at = m.recorded_at
  `));
}

// Les N dernières mesures d'une variable, dans l'ordre chronologique
async function getHistory(variableId, limit) {
  const rows = await pool.query(
    `SELECT m.variable_id, m.value, m.recorded_at, v.formula
     FROM measurements m
     JOIN variables v ON v.id = m.variable_id
     WHERE m.variable_id = ?
     ORDER BY m.recorded_at DESC
     LIMIT ?`,
    [variableId, limit]
  );
  return convert(rows).reverse();
}

// Mesures entre deux dates, pour une variable ou toutes (variableId = null)
async function getHistoricalData(variableId, from, to, limit) {
  return convert(await pool.query(
    `SELECT m.variable_id, v.name AS variable_name, v.unit, m.value, m.recorded_at, v.formula
     FROM measurements m
     JOIN variables v ON v.id = m.variable_id
     WHERE m.recorded_at BETWEEN ? AND ?
       AND (? IS NULL OR m.variable_id = ?)
     ORDER BY m.recorded_at, m.variable_id
     LIMIT ?`,
    [from, to, variableId, variableId, limit]
  ));
}

module.exports = { saveMeasurement, getLatestValues, getHistory, getHistoricalData };
