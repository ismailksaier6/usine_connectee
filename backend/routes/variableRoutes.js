const router = require("express").Router();

const {
  listVariables,
  createVariable,
  updateVariable,
  deleteVariable,
} = require("../controllers/variableController");
const { requireRole } = require("../middleware/auth");

router.get("/", listVariables);
router.post("/", createVariable);
router.put("/:id", updateVariable);
router.delete("/:id", requireRole("admin"), deleteVariable);

module.exports = router;
