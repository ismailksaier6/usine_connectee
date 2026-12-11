const pool = require("../config/database");
const { validateVariable } = require("../utils/validators");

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
       formula, created_by, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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

async function deleteVariable(req, res, next) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: "Identifiant de variable invalide",
    });
  }

  try {
    const result = await pool.query("DELETE FROM variables WHERE id = ?", [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: "Variable introuvable",
      });
    }

    res.json({
      message: "Variable supprimée avec succès",
    });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.errno === 1451) {
      return res.status(409).json({
        error:
          "Suppression impossible : cette variable possède des mesures historiques",
      });
    }

    next(error);
  }
}

module.exports = {
  listVariables,
  createVariable,
  updateVariable,
  deleteVariable,
};
