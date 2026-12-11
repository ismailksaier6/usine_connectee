const router = require("express").Router();

const {
  listPLCs,
  createPLC,
  updatePLC,
  deletePLC,
} = require("../controllers/plcController");
const { requireRole } = require("../middleware/auth");

router.get("/", listPLCs);
router.post("/", createPLC);
router.put("/:id", updatePLC);
router.delete("/:id", requireRole("admin"), deletePLC);

module.exports = router;
