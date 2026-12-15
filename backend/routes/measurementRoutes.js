const router = require("express").Router();

const {
  latest,
  history,
  range,
  summary,
  exportCSV
} = require("../controllers/measurementController");

router.get("/", range);
router.get("/latest", latest);
router.get("/history", history);
router.get("/summary", summary);
router.get("/export", exportCSV);

module.exports = router;
