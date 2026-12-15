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

// Mesures entre deux dates, pour une variable ou toutes (variableId = null).
// newestFirst : les plus récentes d'abord (aperçu de l'historique)
async function getHistoricalData(variableId, from, to, limit, newestFirst = false) {
  const order = newestFirst ? "DESC" : "ASC";
  return convert(await pool.query(
    `SELECT m.variable_id, v.name AS variable_name, v.unit, m.value, m.recorded_at, v.formula
     FROM measurements m
     JOIN variables v ON v.id = m.variable_id
     WHERE m.recorded_at BETWEEN ? AND ?
       AND (? IS NULL OR m.variable_id = ?)
     ORDER BY m.recorded_at ${order}, m.variable_id
     LIMIT ?`,
    [from, to, variableId, variableId, limit]
  ));
}

// Durée d'une tranche pour découper [from, to] en `points` tranches (1 s minimum)
function bucketSize(from, to, points) {
  return Math.max(1000, Math.ceil((to.getTime() - from.getTime()) / points));
}

// Lignes groupées par variable et par tranche -> courbe et statistiques par variable.
// L'équation s'applique aux valeurs brutes agrégées (min, moyenne, max, écart-type) :
// exact pour une équation affine (x / 100, x * 0.1 - 40…), approché sinon.
function summarize(rows, from, bucketMs) {
  const variables = new Map();
  const round = (value) => Number(value.toPrecision(12));

  for (const row of rows) {
    let v = variables.get(row.variable_id);
    if (!v) {
      v = {
        variable_id: row.variable_id,
        variable_name: row.variable_name,
        unit: row.unit,
        formula: row.formula,
        count: 0,
        min: null,
        max: null,
        rawSum: 0,
        rawSumSq: 0,
        points: []
      };
      variables.set(row.variable_id, v);
    }

    const convert1 = (raw) => applyFormula(row.formula, Number(raw));
    const a = convert1(row.min);
    const b = convert1(row.max);
    const avg = convert1(row.avg);
    if (a === null || b === null || avg === null) continue;

    const count = Number(row.count);
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    const start = from.getTime() + Number(row.bucket) * bucketMs;

    v.points.push({ t: new Date(start + bucketMs / 2).toISOString(), min, avg, max, count });
    v.count += count;
    v.rawSum += Number(row.avg) * count;
    v.rawSumSq += Number(row.sumsq);
    v.min = v.min === null ? min : Math.min(v.min, min);
    v.max = v.max === null ? max : Math.max(v.max, max);
  }

  return {
    bucket_ms: bucketMs,
    variables: [...variables.values()].map(({ formula, rawSum, rawSumSq, ...v }) => {
      if (!v.count) return { ...v, avg: null, stddev: null, range: null };
      const rawMean = rawSum / v.count;
      // Écart-type de la population ; max(0, …) absorbe les erreurs d'arrondi
      const rawStd = Math.sqrt(Math.max(0, rawSumSq / v.count - rawMean ** 2));
      const mean = applyFormula(formula, rawMean);
      const shifted = applyFormula(formula, rawMean + rawStd);
      return {
        ...v,
        avg: mean === null ? null : round(mean),
        stddev: mean === null || shifted === null ? null : round(Math.abs(shifted - mean)),
        range: round(v.max - v.min)
      };
    })
  };
}

// Résumé d'une période : courbe en `points` tranches (min, moyenne, max) et
// statistiques par variable (dont écart-type et amplitude), calculés par la base sans renvoyer chaque mesure
async function getSummary(variableId, from, to, points) {
  const bucketMs = bucketSize(from, to, points);
  // TIMESTAMPDIFF depuis `from` : même conversion de fuseau que recorded_at
  const rows = await pool.query(
    `SELECT m.variable_id, v.name AS variable_name, v.unit, v.formula,
            FLOOR(TIMESTAMPDIFF(MICROSECOND, ?, m.recorded_at) / ?) AS bucket,
            COUNT(*) AS count, MIN(m.value) AS min, AVG(m.value) AS avg, MAX(m.value) AS max,
            SUM(m.value * m.value) AS sumsq
     FROM measurements m
     JOIN variables v ON v.id = m.variable_id
     WHERE m.recorded_at BETWEEN ? AND ?
       AND (? IS NULL OR m.variable_id = ?)
     GROUP BY m.variable_id, v.name, v.unit, v.formula, bucket
     ORDER BY m.variable_id, bucket`,
    [from, bucketMs * 1000, from, to, variableId, variableId]
  );
  return summarize(rows, from, bucketMs);
}

module.exports = {
  saveMeasurement,
  getLatestValues,
  getHistory,
  getHistoricalData,
  getSummary,
  bucketSize,
  summarize
};
