const ModbusRTU = require("modbus-serial");

/**
 * Teste la connexion Modbus TCP avec un automate
 * ou un simulateur Modbus.
 */
async function testConnection(ip, port = 502, unitId = 1) {
  const client = new ModbusRTU();

  try {
    await client.connectTCP(ip, {
      port: Number(port)
    });

    client.setID(Number(unitId));
    client.setTimeout(2000);

    return {
      success: true,
      message: "Connexion Modbus réussie"
    };

  } catch (error) {
    return {
      success: false,
      message: `Connexion Modbus impossible : ${error.message}`
    };

  } finally {
    if (client.isOpen) {
      client.close();
    }
  }
}


/**
 * Lit un ou plusieurs Holding Registers.
 */
async function readHoldingRegisters(
  ip,
  port = 502,
  unitId = 1,
  address,
  quantity = 1
) {
  const client = new ModbusRTU();

  try {
    await client.connectTCP(ip, {
      port: Number(port)
    });

    client.setID(Number(unitId));
    client.setTimeout(2000);

    const result = await client.readHoldingRegisters(
      Number(address),
      Number(quantity)
    );

    return {
      success: true,
      address: Number(address),
      values: result.data
    };

  } catch (error) {
    return {
      success: false,
      message: `Lecture Holding Register impossible : ${error.message}`
    };

  } finally {
    if (client.isOpen) {
      client.close();
    }
  }
}


/**
 * Lit un ou plusieurs Input Registers.
 */
async function readInputRegisters(
  ip,
  port = 502,
  unitId = 1,
  address,
  quantity = 1
) {
  const client = new ModbusRTU();

  try {
    await client.connectTCP(ip, {
      port: Number(port)
    });

    client.setID(Number(unitId));
    client.setTimeout(2000);

    const result = await client.readInputRegisters(
      Number(address),
      Number(quantity)
    );

    return {
      success: true,
      address: Number(address),
      values: result.data
    };

  } catch (error) {
    return {
      success: false,
      message: `Lecture Input Register impossible : ${error.message}`
    };

  } finally {
    if (client.isOpen) {
      client.close();
    }
  }
}


/**
 * Décode les registres Modbus.
 *
 * Types supportés :
 * - uint16
 * - int16
 * - uint32
 * - int32
 * - float32
 *
 * Ordres supportés :
 * - ABCD
 * - CDAB
 * - BADC
 * - DCBA
 */
function decodeRegisters(
  registers,
  dataType,
  wordOrder = "ABCD"
) {
  if (!Array.isArray(registers) || registers.length === 0) {
    throw new Error("Aucun registre à décoder");
  }

  /*
   * ==========================
   * Types 16 bits
   * ==========================
   */

  if (dataType === "uint16") {
    return registers[0];
  }

  if (dataType === "int16") {
    const buffer = Buffer.alloc(2);

    buffer.writeUInt16BE(
      registers[0],
      0
    );

    return buffer.readInt16BE(0);
  }

  /*
   * ==========================
   * Types 32 bits
   * ==========================
   */

  if (registers.length < 2) {
    throw new Error(
      `Le type ${dataType} nécessite deux registres Modbus`
    );
  }

  const source = Buffer.alloc(4);

  // Premier registre
  source.writeUInt16BE(
    registers[0],
    0
  );

  // Deuxième registre
  source.writeUInt16BE(
    registers[1],
    2
  );

  let bytes;

  /*
   * ==========================
   * Gestion de l'ordre
   * des octets / mots
   * ==========================
   */

  switch (wordOrder) {

    // ABCD : ordre normal
    case "ABCD":
      bytes = Buffer.from([
        source[0],
        source[1],
        source[2],
        source[3]
      ]);
      break;

    // CDAB : inversion des deux mots 16 bits
    case "CDAB":
      bytes = Buffer.from([
        source[2],
        source[3],
        source[0],
        source[1]
      ]);
      break;

    // BADC : inversion des octets dans chaque mot
    case "BADC":
      bytes = Buffer.from([
        source[1],
        source[0],
        source[3],
        source[2]
      ]);
      break;

    // DCBA : inversion complète
    case "DCBA":
      bytes = Buffer.from([
        source[3],
        source[2],
        source[1],
        source[0]
      ]);
      break;

    default:
      throw new Error(
        `Ordre des mots invalide : ${wordOrder}`
      );
  }

  /*
   * ==========================
   * Conversion finale
   * ==========================
   */

  switch (dataType) {

    case "uint32":
      return bytes.readUInt32BE(0);

    case "int32":
      return bytes.readInt32BE(0);

    case "float32":
      return bytes.readFloatBE(0);

    default:
      throw new Error(
        `Type de donnée non supporté : ${dataType}`
      );
  }
}


/**
 * Lit et décode automatiquement une valeur Modbus.
 *
 * registerType :
 * - holding
 * - input
 *
 * dataType :
 * - uint16
 * - int16
 * - uint32
 * - int32
 * - float32
 *
 * Les types 16 bits utilisent 1 registre.
 * Les types 32 bits utilisent 2 registres.
 */
async function readAndDecodeRegister(
  ip,
  port = 502,
  unitId = 1,
  address,
  dataType = "uint16",
  wordOrder = "ABCD",
  registerType = "holding"
) {
  /*
   * ==========================
   * Nombre de registres
   * ==========================
   */

  const types32Bits = [
    "uint32",
    "int32",
    "float32"
  ];

  const quantity = types32Bits.includes(dataType)
    ? 2
    : 1;

  let result;

  /*
   * ==========================
   * Choix du type de registre
   * ==========================
   */

  if (registerType === "holding") {

    result = await readHoldingRegisters(
      ip,
      port,
      unitId,
      address,
      quantity
    );

  } else if (registerType === "input") {

    result = await readInputRegisters(
      ip,
      port,
      unitId,
      address,
      quantity
    );

  } else {

    return {
      success: false,
      message: `Type de registre invalide : ${registerType}`
    };
  }

  /*
   * ==========================
   * Vérification de la lecture
   * ==========================
   */

  if (!result.success) {
    return result;
  }

  /*
   * ==========================
   * Décodage de la valeur
   * ==========================
   */

  try {
    const value = decodeRegisters(
      result.values,
      dataType,
      wordOrder
    );

    return {
      success: true,
      registerType,
      address: Number(address),
      dataType,
      wordOrder,
      rawValues: result.values,
      value
    };

  } catch (error) {

    return {
      success: false,
      message: `Décodage Modbus impossible : ${error.message}`
    };
  }
}


/**
 * Fonctions accessibles depuis
 * les autres fichiers du backend.
 */
module.exports = {
  testConnection,
  readHoldingRegisters,
  readInputRegisters,
  decodeRegisters,
  readAndDecodeRegister
};