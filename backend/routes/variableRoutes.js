const express = require("express");
const router = express.Router();

const {
  listVariables,
  variableStatus,
  createVariable,
  updateVariable,
  deleteVariable,
  importVariables,
} = require("../controllers/variableController");
const { requireRole, EDITORS } = require("../middleware/auth");
const editors = requireRole(...EDITORS);

router.get("/", listVariables);
router.get("/status", variableStatus);
// Lecture, ajout, import et modification pour tous ; suppression : modérateur ou administrateur
router.post("/", createVariable);
// Corps en texte CSV brut, pas en JSON : la limite JSON générale (20 ko) est trop petite
router.post("/import", express.text({ type: ["text/csv", "text/plain"], limit: "1mb" }), importVariables);
router.put("/:id", updateVariable);
router.delete("/:id", editors, deleteVariable);

module.exports = router;
