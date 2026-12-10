const router = require("express").Router();

const {
  listVariables,
  createVariable,
  updateVariable,
  deleteVariable,
} = require("../controllers/variableController");

router.get("/", listVariables);
router.post("/", createVariable);
router.put("/:id", updateVariable);
router.delete("/:id", deleteVariable);

module.exports = router;
