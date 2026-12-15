const {
  getLatestValues,
  getHistory,
  getHistoricalData,
  getSummary
} = require("../services/measurementService");
const { generateCSV } = require("../services/csvService");

const MAX_LIMIT = 1000;
// Nombre de points de la courbe d'un résumé
const DEFAULT_POINTS = 300;
const MAX_POINTS = 1000;
// shortcut: export chargé en mémoire en une fois, passer en streaming si les exports dépassent ce plafond
const MAX_EXPORT_ROWS = 100000;

// GET /api/measurements/latest
async function latest(_req, res, next) {
  try {
    res.json(await getLatestValues());
  } catch (error) {
    next(error);
  }
}

// GET /api/measurements/history?variableId=1&limit=30
async function history(req, res, next) {
  const variableId = Number(req.query.variableId);
  const limit = req.query.limit === undefined ? 100 : Number(req.query.limit);

  if (!Number.isSafeInteger(variableId) || variableId <= 0) {
    return res.status(400).json({ error: "Identifiant de variable invalide" });
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    return res.status(400).json({ error: `Limite invalide (1 à ${MAX_LIMIT})` });
  }

  try {
    res.json(await getHistory(variableId, limit));
  } catch (error) {
    next(error);
  }
}

// Filtres communs : variableId (optionnel), from, to (dates ISO)
function parseRange(query) {
  const variableId =
    query.variableId === undefined || query.variableId === ""
      ? null
      : Number(query.variableId);
  const from = new Date(query.from);
  const to = new Date(query.to);

  if (variableId !== null && (!Number.isSafeInteger(variableId) || variableId <= 0)) {
    return { error: "Identifiant de variable invalide" };
  }
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return { error: "Dates de début et de fin obligatoires" };
  }
  if (from > to) {
    return { error: "La date de début doit précéder la date de fin" };
  }
  return { variableId, from, to };
}

// GET /api/measurements?variableId=&from=&to=&order=desc  (aperçu, MAX_LIMIT lignes)
async function range(req, res, next) {
  const filters = parseRange(req.query);
  if (filters.error) return res.status(400).json({ error: filters.error });

  const order = req.query.order ?? "asc";
  if (order !== "asc" && order !== "desc") {
    return res.status(400).json({ error: "Ordre invalide (asc ou desc)" });
  }

  try {
    const { variableId, from, to } = filters;
    res.json(await getHistoricalData(variableId, from, to, MAX_LIMIT, order === "desc"));
  } catch (error) {
    next(error);
  }
}

// GET /api/measurements/summary?variableId=&from=&to=&points=300
// Courbe (min / moyenne / max par tranche) et statistiques de la période
async function summary(req, res, next) {
  const filters = parseRange(req.query);
  if (filters.error) return res.status(400).json({ error: filters.error });

  const points =
    req.query.points === undefined ? DEFAULT_POINTS : Number(req.query.points);
  if (!Number.isInteger(points) || points < 10 || points > MAX_POINTS) {
    return res.status(400).json({ error: `Nombre de points invalide (10 à ${MAX_POINTS})` });
  }

  try {
    const { variableId, from, to } = filters;
    res.json(await getSummary(variableId, from, to, points));
  } catch (error) {
    next(error);
  }
}

// GET /api/measurements/export?variableId=&from=&to=  (fichier CSV)
async function exportCSV(req, res, next) {
  const filters = parseRange(req.query);
  if (filters.error) return res.status(400).json({ error: filters.error });

  try {
    const { variableId, from, to } = filters;
    const rows = await getHistoricalData(variableId, from, to, MAX_EXPORT_ROWS + 1);

    if (rows.length > MAX_EXPORT_ROWS) {
      return res.status(413).json({
        error: `Plus de ${MAX_EXPORT_ROWS} mesures : réduisez la période`
      });
    }

    const day = new Date().toISOString().slice(0, 10);
    res.attachment(`mesures_${day}.csv`);
    res.type("text/csv; charset=utf-8");
    res.send(generateCSV(rows));
  } catch (error) {
    next(error);
  }
}

module.exports = { latest, history, range, summary, exportCSV };
