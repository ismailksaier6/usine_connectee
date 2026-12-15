const pool = require("../config/database");
const { validatePLC } = require("../utils/validators");

async function listPLCs(_req, res, next) {
  try {
    const rows = await pool.query(
      "SELECT id, name, ip_address, port, unit_id, enabled, created_at FROM plcs ORDER BY id",
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
}

async function createPLC(req, res, next) {
  const validation = validatePLC(req.body);
  if (!validation.ok) return res.status(400).json({ error: validation.error });
  const { name, ip_address, port, unit_id } = validation.value;
  try {
    const result = await pool.query(
      "INSERT INTO plcs (name, ip_address, port, unit_id, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?)",
      [name, ip_address, port, unit_id, req.user.id, req.user.id],
    );
    res.status(201).json({
      id: Number(result.insertId),
      name,
      ip_address,
      port,
      unit_id,
      enabled: true,
    });
  } catch (error) {
    next(error);
  }
}

async function updatePLC(req, res, next) {
  const validation = validatePLC(req.body);

  if (!validation.ok) {
    return res.status(400).json({ error: validation.error });
  }

  const { name, ip_address, port, unit_id } = validation.value;

  try {
    const result = await pool.query(
      `UPDATE plcs
       SET name = ?, ip_address = ?, port = ?, unit_id = ?, updated_by = ?
       WHERE id = ?`,
      [name, ip_address, port, unit_id, req.user.id, req.params.id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: "Automate introuvable",
      });
    }

    res.json({
      message: "Automate modifié avec succès",
    });
  } catch (error) {
    next(error);
  }
}

async function deletePLC(req, res, next) {
  try {
    const result = await pool.query("DELETE FROM plcs WHERE id = ?", [
      req.params.id,
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: "Automate introuvable",
      });
    }

    res.json({
      message: "Automate supprimé avec succès",
    });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        error: "Cet automate possède des variables associées",
      });
    }

    next(error);
  }
}

module.exports = {
  listPLCs,
  createPLC,
  updatePLC,
  deletePLC,
};
