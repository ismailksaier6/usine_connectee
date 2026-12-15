// Alarmes : une variable dont la valeur convertie sort de ses seuils min / max.
const pool = require("../config/database");

// La valeur doit rester ce temps dans la plage pour finir l'alarme :
// sans ce délai, une valeur qui oscille sur un seuil créerait une alarme par lecture
const ALARM_CLEAR_DELAY_MS = 10000;
const MAX_ROWS = 500;

// Seuil franchi (strictement) : "min", "max" ou null
function breachedLimit(value, { min, max }) {
  if (min !== null && value < min) return "min";
  if (max !== null && value > max) return "max";
  return null;
}

// Décide, sans toucher à la base, ce qu'une nouvelle valeur change à l'alarme en cours.
// current : null ou { id, kind, limit_value, worst_value, insideSince }
function nextAlarmStep(current, value, limits, now) {
  if (value === null) return { current, actions: [] }; // équation incalculable : on ne sait pas

  const kind = breachedLimit(value, limits);

  if (current && kind === null) {
    const insideSince = current.insideSince ?? now;
    if (now - insideSince >= ALARM_CLEAR_DELAY_MS) return { current: null, actions: [{ type: "end" }] };
    return { current: { ...current, insideSince }, actions: [] };
  }

  if (kind === null) return { current: null, actions: [] };

  if (current && current.kind === kind) {
    const worse = kind === "max" ? value > current.worst_value : value < current.worst_value;
    return {
      current: { ...current, insideSince: null, worst_value: worse ? value : current.worst_value },
      actions: worse ? [{ type: "worst", value }] : [],
    };
  }

  const limit_value = limits[kind];
  return {
    current: { id: null, kind, limit_value, worst_value: value, insideSince: null },
    actions: [...(current ? [{ type: "end" }] : []), { type: "start", kind, limit_value, value }],
  };
}

// Un float32 lu n'est pas exactement le nombre tapé (0,1 -> 0,10000000149) : sans cet arrondi
// à sa précision réelle, une valeur posée sur son seuil serait vue comme un dépassement
function comparableValue(value, dataType) {
  return value !== null && dataType === "float32" ? Number(value.toPrecision(7)) : value;
}

const openAlarms = new Map(); // variableId -> alarme en cours
const processing = new Set(); // variables dont une valeur est en cours de traitement

// Au démarrage : reprendre les alarmes encore ouvertes, pour ne pas les créer une 2e fois
async function loadOpenAlarms() {
  const rows = await pool.query(
    "SELECT id, variable_id, kind, limit_value, worst_value FROM alarms WHERE ended_at IS NULL",
  );
  openAlarms.clear();
  for (const { variable_id, ...alarm } of rows) openAlarms.set(variable_id, { ...alarm, insideSince: null });
}

// Appelé par la boucle de lecture avec la valeur convertie
async function processReading(variable, value) {
  // Deux lectures peuvent se chevaucher quand la configuration change : jamais deux alarmes
  if (processing.has(variable.id)) return;
  processing.add(variable.id);

  try {
    const now = new Date();
    const previous = openAlarms.get(variable.id) || null;
    const limits = { min: variable.min_value, max: variable.max_value };
    const { current, actions } = nextAlarmStep(
      previous,
      comparableValue(value, variable.data_type),
      limits,
      now.getTime(),
    );

    for (const action of actions) {
      if (action.type === "end") {
        await pool.query("UPDATE alarms SET ended_at = ? WHERE id = ? AND ended_at IS NULL", [now, previous.id]);
        openAlarms.delete(variable.id); // dès maintenant : si l'INSERT suivant échoue, elle reste finie
      } else if (action.type === "worst") {
        await pool.query("UPDATE alarms SET worst_value = ? WHERE id = ?", [action.value, previous.id]);
      } else {
        const result = await pool.query(
          "INSERT INTO alarms (variable_id, kind, limit_value, started_at, worst_value) VALUES (?, ?, ?, ?, ?)",
          [variable.id, action.kind, action.limit_value, now, action.value],
        );
        current.id = Number(result.insertId);
      }
    }

    // Mémorisé seulement si la base a suivi : sinon la prochaine lecture réessaie
    if (current) openAlarms.set(variable.id, current);
    else openAlarms.delete(variable.id);
  } finally {
    processing.delete(variable.id);
  }
}

// state "open" = en cours ou pas encore acquittée ; from / to filtrent sur le début
async function listAlarms({ state, variableId, from, to }) {
  return pool.query(
    `SELECT a.id, a.variable_id, v.name AS variable_name, v.unit,
            v.min_value, v.max_value, a.kind, a.limit_value, a.worst_value,
            a.started_at, a.ended_at, a.acknowledged_at, u.username AS acknowledged_by_name
     FROM alarms a
     JOIN variables v ON v.id = a.variable_id
     LEFT JOIN users u ON u.id = a.acknowledged_by
     WHERE (? = 'all' OR a.ended_at IS NULL OR a.acknowledged_at IS NULL)
       AND (? IS NULL OR a.variable_id = ?)
       AND (? IS NULL OR a.started_at >= ?)
       AND (? IS NULL OR a.started_at <= ?)
     ORDER BY (a.ended_at IS NULL) DESC, (a.acknowledged_at IS NULL) DESC, a.started_at DESC
     LIMIT ?`,
    [state, variableId, variableId, from, from, to, to, MAX_ROWS],
  );
}

async function getSummary() {
  const [row] = await pool.query(
    `SELECT COUNT(CASE WHEN ended_at IS NULL THEN 1 END) AS active,
            COUNT(CASE WHEN acknowledged_at IS NULL THEN 1 END) AS unacknowledged
     FROM alarms`,
  );
  return { active: Number(row.active), unacknowledged: Number(row.unacknowledged) };
}

// false si l'alarme n'existe pas ou a déjà été acquittée (le premier acquittement compte)
async function acknowledge(id, userId) {
  const result = await pool.query(
    "UPDATE alarms SET acknowledged_at = ?, acknowledged_by = ? WHERE id = ? AND acknowledged_at IS NULL",
    [new Date(), userId, id],
  );
  return result.affectedRows > 0;
}

module.exports = { nextAlarmStep, loadOpenAlarms, processReading, listAlarms, getSummary, acknowledge };
