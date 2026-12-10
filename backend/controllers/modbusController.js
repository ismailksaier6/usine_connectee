const {
  testConnection,
  readHoldingRegisters,
  readAndDecodeRegister
} = require("../services/modbusService");


// Tester la connexion Modbus TCP
async function testModbusConnection(req, res) {
  const {
    ip,
    port = 502,
    unitId = 1
  } = req.body;

  if (!ip || typeof ip !== "string") {
    return res.status(400).json({
      success: false,
      message: "Adresse IP obligatoire"
    });
  }

  const result = await testConnection(
    ip,
    port,
    unitId
  );

  if (!result.success) {
    return res.status(503).json(result);
  }

  res.json(result);
}


// Lire un ou plusieurs Holding Registers
async function readHoldingRegister(req, res) {
  const {
    ip,
    port = 502,
    unitId = 1,
    address,
    quantity = 1
  } = req.body;

  if (!ip || typeof ip !== "string") {
    return res.status(400).json({
      success: false,
      message: "Adresse IP obligatoire"
    });
  }

  if (!Number.isInteger(address) || address < 0) {
    return res.status(400).json({
      success: false,
      message: "Adresse de registre invalide"
    });
  }

  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 125
  ) {
    return res.status(400).json({
      success: false,
      message: "Quantité de registres invalide"
    });
  }

  const result = await readHoldingRegisters(
    ip,
    port,
    unitId,
    address,
    quantity
  );

  if (!result.success) {
    return res.status(503).json(result);
  }

  res.json(result);
}


// Lire et décoder automatiquement une valeur Modbus
async function readModbusValue(req, res) {
  const {
    ip,
    port = 502,
    unitId = 1,
    address,
    dataType = "uint16",
    wordOrder = "ABCD",
    registerType = "holding"
  } = req.body;


  // Vérification de l'adresse IP
  if (!ip || typeof ip !== "string") {
    return res.status(400).json({
      success: false,
      message: "Adresse IP obligatoire"
    });
  }


  // Vérification de l'adresse du registre
  if (!Number.isInteger(address) || address < 0) {
    return res.status(400).json({
      success: false,
      message: "Adresse de registre invalide"
    });
  }


  // Types de registres autorisés
  const allowedRegisterTypes = [
    "holding",
    "input"
  ];

  if (!allowedRegisterTypes.includes(registerType)) {
    return res.status(400).json({
      success: false,
      message: "Type de registre invalide"
    });
  }


  // Types de données autorisés
  const allowedDataTypes = [
    "uint16",
    "int16",
    "uint32",
    "int32",
    "float32"
  ];

  if (!allowedDataTypes.includes(dataType)) {
    return res.status(400).json({
      success: false,
      message: "Type de donnée invalide"
    });
  }


  // Ordres autorisés
  const allowedWordOrders = [
    "ABCD",
    "CDAB",
    "BADC",
    "DCBA"
  ];

  if (!allowedWordOrders.includes(wordOrder)) {
    return res.status(400).json({
      success: false,
      message: "Ordre des mots invalide"
    });
  }


  // Lecture + décodage
  const result = await readAndDecodeRegister(
    ip,
    port,
    unitId,
    address,
    dataType,
    wordOrder,
    registerType
  );


  if (!result.success) {
    return res.status(503).json(result);
  }


  res.json(result);
}


module.exports = {
  testModbusConnection,
  readHoldingRegister,
  readModbusValue
};