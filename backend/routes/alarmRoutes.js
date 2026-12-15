const router = require("express").Router();

const { list, summary, acknowledge } = require("../controllers/alarmController");

router.get("/", list);
router.get("/summary", summary);
router.post("/:id/acknowledge", acknowledge);

module.exports = router;
