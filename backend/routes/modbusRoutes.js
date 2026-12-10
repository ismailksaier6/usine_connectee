const router = require("express").Router();

const {
  testModbusConnection,
  readHoldingRegister,
  readModbusValue
} = require("../controllers/modbusController");

router.post("/test", testModbusConnection);
router.post("/read-holding", readHoldingRegister);
router.post("/read-value", readModbusValue);

module.exports = router;