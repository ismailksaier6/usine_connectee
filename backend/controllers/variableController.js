const pool = require("../config/database");
const { validateVariable } = require("../utils/validators");
const { parseVariablesCSV } = require("../services/variableImportService");
const { getConnectionStatus } = require("../services/monitoringService");

// Récupérer toutes les variables
async function listVariables(req, res, next) {
  try {
    const rows = await pool.query(`
      SELECT v.*, p.name AS plc_name
      FROM variables v
      JOIN plcs p ON p.id = v.plc_id
      ORDER BY v.id
    `);

    res.json(rows);
  } catch (error) {
    next(error);
  }
}

// GET /api/variables/status : état de connexion des variables en cours d'acquisition
function variableStatus(_req, res) {
  res.json(getConnectionStatus());
}

// Ajouter une variable
async function createVariable(req, res, next) {
  const validation = validateVariable(req.body);

  if (!validation.ok) {
    return res.status(400).json({
      error: validation.error,
    });
  }

  const v = validation.value;

  try {
    const plc = await pool.query("SELECT id FROM plcs WHERE id = ?", [
      v.plc_id,
    ]);

    if (plc.length === 0) {
      return res.status(404).json({
        error: "Automate introuvable",
      });
    }

    const result = await pool.query(
      `
      INSERT INTO variables
      (plc_id, name, register_address,
       register_type, data_type, word_order,
       unit, interval_ms, enabled, keep_history,
       formula, min_value, max_value, created_by, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        v.plc_id,
        v.name,
        v.register_address,
        v.register_type,
        v.data_type,
        v.word_order,
        v.unit,
        v.interval_ms,
        v.enabled,
        v.keep_history,
        v.formula,
        v.min_value,
        v.max_value,
        req.user.id,
        req.user.id,
      ],
    );

    res.status(201).json({
      id: Number(result.insertId),
      message: "Variable ajoutée avec succès",
    });
  } catch (error) {
    next(error);
  }
}

async function updateVariable(req, res, next) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: "Identifiant de variable invalide",
    });
  }

  const validation = validateVariable(req.body);

  if (!validation.ok) {
    return res.status(400).json({
      error: validation.error,
    });
  }

  const v = validation.value;

  try {
    const plc = await pool.query("SELECT id FROM plcs WHERE id = ?", [
      v.plc_id,
    ]);

    if (plc.length === 0) {
      return res.status(404).json({
        error: "Automate associé introuvable",
      });
    }

    const result = await pool.query(
      `
      UPDATE variables
      SET plc_id = ?,
          name = ?,
          register_address = ?,
          register_type = ?,
          data_type = ?,
          word_order = ?,
          unit = ?,
          interval_ms = ?,
          enabled = ?,
          keep_history = ?,
          formula = ?,
          min_value = ?,
          max_value = ?,
          updated_by = ?
      WHERE id = ?
    `,
      [
        v.plc_id,
        v.name,
        v.register_address,
        v.register_type,
        v.data_type,
        v.word_order,
        v.unit,
        v.interval_ms,
        v.enabled,
        v.keep_history,
        v.formula,
        v.min_value,
        v.max_value,
        req.user.id,
        id,
      ],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: "Variable introuvable",
      });
    }

    res.json({
      message: "Variable modifiée avec succès",
    });
  } catch (error) {
    next(error);
  }
}

// DELETE /api/variables/:id[?withHistory=true]
// Sans withHistory : refusée (409) si la variable a des mesures, avec leur nombre
// pour que l'interface demande confirmation ; avec : supprime mesures et variable ensemble
async function deleteVariable(req, res, next) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: "Identifiant de variable invalide",
    });
  }

  const withHistory = req.query.withHistory === "true";
  let conn;

  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    // Verrou sur la variable : la boucle de lecture ne peut plus y ajouter de mesure
    // entre la suppression de l'historique et celle de la variable
    const found = await conn.query("SELECT id FROM variables WHERE id = ? FOR UPDATE", [id]);
    if (found.length === 0) {
      await conn.rollback();
      return res.status(404).json({
        error: "Variable introuvable",
      });
    }

    const [counts] = await conn.query(
      `SELECT (SELECT COUNT(*) FROM measurements WHERE variable_id = ?) AS measurements,
              (SELECT COUNT(*) FROM alarms WHERE variable_id = ?) AS alarms`,
      [id, id],
    );
    const measurements = Number(counts.measurements);
    const alarms = Number(counts.alarms);

    if (measurements + alarms > 0 && !withHistory) {
      await conn.rollback();
      return res.status(409).json({
        error: `Cette variable possède un historique (mesures : ${measurements}, alarmes : ${alarms})`,
        measurements,
        alarms,
      });
    }

    // Les alarmes partent avec la variable (ON DELETE CASCADE)
    await conn.query("DELETE FROM measurements WHERE variable_id = ?", [id]);
    await conn.query("DELETE FROM variables WHERE id = ?", [id]);
    await conn.commit();

    res.json({
      message: "Variable supprimée avec succès",
      measurements_deleted: measurements,
    });
  } catch (error) {
    if (conn) await conn.rollback().catch(() => {});
    next(error);
  } finally {
    if (conn) conn.release();
  }
}

// POST /api/variables/import?plcId=4  (corps : le fichier CSV)
// Une ligne invalide bloque tout l'import ; une adresse déjà présente sur l'automate
// (ou en double dans le fichier) est ignorée et signalée
async function importVariables(req, res, next) {
  const plcId = Number(req.query.plcId);
  if (!Number.isSafeInteger(plcId) || plcId <= 0) {
    return res.status(400).json({ error: "Automate invalide" });
  }
  if (typeof req.body !== "string" || !req.body.trim()) {
    return res.status(400).json({ error: "Fichier CSV vide ou illisible" });
  }

  const { rows, errors } = parseVariablesCSV(req.body, plcId);
  if (errors.length > 0) {
    return res.status(400).json({ error: "Fichier refusé, aucune variable importée", errors });
  }

  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const plc = await conn.query("SELECT id FROM plcs WHERE id = ?", [plcId]);
    if (plc.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: "Automate introuvable" });
    }

    const existing = await conn.query(
      "SELECT register_type, register_address FROM variables WHERE plc_id = ?",
      [plcId],
    );
    const taken = new Set(existing.map((v) => `${v.register_type}:${v.register_address}`));

    const skipped = [];
    let imported = 0;

    for (const { line, value: v } of rows) {
      const key = `${v.register_type}:${v.register_address}`;
      if (taken.has(key)) {
        skipped.push({ line, name: v.name, register_address: v.register_address });
        continue;
      }
      taken.add(key);

      await conn.query(
        `INSERT INTO variables
         (plc_id, name, register_address, register_type, data_type, word_order,
          unit, interval_ms, enabled, keep_history, formula, min_value, max_value,
          created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [v.plc_id, v.name, v.register_address, v.register_type, v.data_type, v.word_order,
          v.unit, v.interval_ms, v.enabled, v.keep_history, v.formula, v.min_value, v.max_value,
          req.user.id, req.user.id],
      );
      imported++;
    }

    await conn.commit();
    res.status(201).json({ imported, skipped });
  } catch (error) {
    if (conn) await conn.rollback().catch(() => {});
    next(error);
  } finally {
    if (conn) conn.release();
  }
}

module.exports = {
  listVariables,
  variableStatus,
  createVariable,
  updateVariable,
  deleteVariable,
  importVariables,
};
