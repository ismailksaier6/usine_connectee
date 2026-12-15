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
const { requireRole } = require("../middleware/auth");

router.get("/", listVariables);
router.get("/status", variableStatus);
router.post("/", createVariable);
// Corps en texte CSV brut, pas en JSON : la limite JSON générale (20 ko) est trop petite
router.post("/import", express.text({ type: ["text/csv", "text/plain"], limit: "1mb" }), importVariables);
router.put("/:id", updateVariable);
router.delete("/:id", requireRole("admin"), deleteVariable);

module.exports = router;
