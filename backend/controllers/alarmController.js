const alarmService = require("../services/alarmService");

// Paramètre vide ou absent = pas de filtre
const isEmpty = (value) => value === undefined || value === "";

// GET /api/alarms?state=open|all&variableId=&from=&to=
async function list(req, res, next) {
  const { state = "all" } = req.query;
  const variableId = isEmpty(req.query.variableId) ? null : Number(req.query.variableId);
  const from = isEmpty(req.query.from) ? null : new Date(req.query.from);
  const to = isEmpty(req.query.to) ? null : new Date(req.query.to);

  if (!["open", "all"].includes(state)) {
    return res.status(400).json({ error: "État invalide (open ou all)" });
  }
  if (variableId !== null && (!Number.isSafeInteger(variableId) || variableId <= 0)) {
    return res.status(400).json({ error: "Identifiant de variable invalide" });
  }
  if ([from, to].some((date) => date && Number.isNaN(date.getTime()))) {
    return res.status(400).json({ error: "Date invalide" });
  }

  try {
    res.json(await alarmService.listAlarms({ state, variableId, from, to }));
  } catch (error) {
    next(error);
  }
}

// GET /api/alarms/summary
async function summary(_req, res, next) {
  try {
    res.json(await alarmService.getSummary());
  } catch (error) {
    next(error);
  }
}

// POST /api/alarms/:id/acknowledge
async function acknowledge(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Identifiant d'alarme invalide" });
  }

  try {
    if (!(await alarmService.acknowledge(id, req.user.id))) {
      return res.status(404).json({ error: "Alarme introuvable ou déjà acquittée" });
    }
    res.json({ message: "Alarme acquittée" });
  } catch (error) {
    next(error);
  }
}

module.exports = { list, summary, acknowledge };
