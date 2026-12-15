const pool = require("../config/database");
const { readAndDecodeRegister } = require("./modbusService");
const { saveMeasurement } = require("./measurementService");
const { processReading } = require("./alarmService");
const { applyFormula } = require("../utils/formula");

// Relecture de la configuration : les changements sont pris en compte sans redémarrage
const SYNC_INTERVAL_MS = 5000;

// variableId -> { key, timer, busy, lastError, lastResult, lastReadAt }
const tasks = new Map();
let syncTimer = null;

// Variables actives dont l'automate est actif
async function loadActiveVariables() {
  return pool.query(`
    SELECT v.id, v.register_address, v.register_type, v.data_type,
           v.word_order, v.interval_ms, v.formula, v.min_value, v.max_value,
           p.ip_address, p.port, p.unit_id
    FROM variables v
    JOIN plcs p ON p.id = v.plc_id
    WHERE v.enabled = TRUE AND p.enabled = TRUE
  `);
}

// Une lecture : automate -> décodage -> base de données
async function readOnce(variable, task) {
  if (task.busy) return; // la lecture précédente n'est pas terminée
  task.busy = true;

  try {
    // shortcut: une connexion TCP par lecture, à mutualiser par automate si beaucoup de variables
    const result = await readAndDecodeRegister(
      variable.ip_address,
      variable.port,
      variable.unit_id,
      variable.register_address,
      variable.data_type,
      variable.word_order,
      variable.register_type
    );

    if (!result.success) throw new Error(result.message);
    if (!Number.isFinite(result.value)) throw new Error("Valeur non numérique");

    await saveMeasurement(variable.id, result.value);
    task.lastResult = "ok";
    task.lastReadAt = new Date();
    // Seuils comparés à la valeur affichée, donc après l'équation
    await processReading(variable, applyFormula(variable.formula, result.value));

    if (task.lastError) {
      console.log(`Variable ${variable.id} : lecture rétablie`);
      task.lastError = null;
    }
  } catch (error) {
    task.lastResult = "error";
    // Un seul message par nouvelle erreur, pour ne pas saturer les logs
    if (task.lastError !== error.message) {
      console.warn(`Variable ${variable.id} : ${error.message}`);
      task.lastError = error.message;
    }
  } finally {
    task.busy = false;
  }
}

// Démarrer, redémarrer ou arrêter les tâches selon la configuration en base
async function syncTasks() {
  let variables;

  try {
    variables = await loadActiveVariables();
  } catch (error) {
    console.warn(`Supervision : configuration illisible (${error.message})`);
    return;
  }

  const activeIds = new Set();

  for (const variable of variables) {
    activeIds.add(variable.id);
    const key = JSON.stringify(variable);
    const existing = tasks.get(variable.id);

    if (existing && existing.key === key) continue;
    if (existing) clearInterval(existing.timer);

    const task = { key, busy: false, lastError: null, lastResult: null, lastReadAt: null };
    task.timer = setInterval(() => readOnce(variable, task), variable.interval_ms);
    tasks.set(variable.id, task);
  }

  for (const [id, task] of tasks) {
    if (!activeIds.has(id)) {
      clearInterval(task.timer);
      tasks.delete(id);
    }
  }
}

function startMonitoring() {
  if (syncTimer) return;
  syncTasks();
  syncTimer = setInterval(syncTasks, SYNC_INTERVAL_MS);
}

function stopMonitoring() {
  clearInterval(syncTimer);
  syncTimer = null;
  for (const task of tasks.values()) clearInterval(task.timer);
  tasks.clear();
}

// État de connexion d'une tâche d'acquisition, d'après sa dernière lecture :
// "connected" (lecture réussie), "disconnected" (lecture en échec) ou "pending"
// (aucune lecture terminée depuis le démarrage ou la dernière modification)
function describeTask(variableId, task) {
  const state =
    task.lastResult === "ok" ? "connected" : task.lastResult === "error" ? "disconnected" : "pending";
  return {
    variable_id: variableId,
    state,
    last_read_at: task.lastReadAt ? task.lastReadAt.toISOString() : null,
    error: state === "disconnected" ? task.lastError : null
  };
}

// Variables lues en ce moment ; une variable absente n'est pas acquise
// (variable ou automate désactivé)
function getConnectionStatus() {
  return [...tasks].map(([id, task]) => describeTask(id, task));
}

module.exports = { startMonitoring, stopMonitoring, syncTasks, getConnectionStatus, describeTask };
