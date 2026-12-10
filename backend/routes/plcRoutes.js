const router = require("express").Router();

const {
  listPLCs,
  createPLC,
  updatePLC,
  deletePLC,
} = require("../controllers/plcController");

router.get("/", listPLCs);
router.post("/", createPLC);
router.put("/:id", updatePLC);
router.delete("/:id", deletePLC);

module.exports = router;
