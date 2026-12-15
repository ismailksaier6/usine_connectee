const router = require("express").Router();

const {
  listPLCs,
  createPLC,
  updatePLC,
  deletePLC,
} = require("../controllers/plcController");
const { requireRole, EDITORS } = require("../middleware/auth");

// Lecture, ajout et modification pour tous ; suppression : modérateur ou administrateur
router.get("/", listPLCs);
router.post("/", createPLC);
router.put("/:id", updatePLC);
router.delete("/:id", requireRole(...EDITORS), deletePLC);

module.exports = router;
