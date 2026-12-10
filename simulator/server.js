const ModbusRTU = require("modbus-serial");

/*
 * ==========================
 * Registres simulés
 * ==========================
 */

// Holding Registers
const holdingRegisters = new Array(1000).fill(0);

// Input Registers
const inputRegisters = new Array(1000).fill(0);


/*
 * ==========================
 * Valeurs Holding Registers
 * ==========================
 */

holdingRegisters[100] = 25;
holdingRegisters[101] = 50;
holdingRegisters[102] = 75;


/*
 * ==========================
 * Valeurs Input Registers
 * ==========================
 */

inputRegisters[200] = 123;
inputRegisters[201] = 456;
inputRegisters[202] = 789;


/*
 * ==========================
 * Fonctions Modbus
 * ==========================
 */

const vector = {

  // Lecture Holding Register
  getHoldingRegister(address) {
    const value = holdingRegisters[address];

    console.log(
      `Lecture Holding Register ${address} -> ${value}`
    );

    return value ?? 0;
  },


  // Lecture Input Register
  getInputRegister(address) {
    const value = inputRegisters[address];

    console.log(
      `Lecture Input Register ${address} -> ${value}`
    );

    return value ?? 0;
  }
};


/*
 * ==========================
 * Serveur Modbus TCP
 * ==========================
 */

const serverTCP = new ModbusRTU.ServerTCP(
  vector,
  {
    host: "0.0.0.0",
    port: 502,
    debug: true,
    unitID: 1
  }
);


/*
 * ==========================
 * Informations console
 * ==========================
 */

console.log("Simulateur Modbus TCP démarré");
console.log("Port : 502");
console.log("Unit ID : 1");

console.log("----------------------------");

console.log("Holding Registers :");
console.log("HR100 = 25");
console.log("HR101 = 50");
console.log("HR102 = 75");

console.log("----------------------------");

console.log("Input Registers :");
console.log("IR200 = 123");
console.log("IR201 = 456");
console.log("IR202 = 789");