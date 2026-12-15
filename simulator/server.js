const ModbusRTU = require("modbus-serial");

// Automate simulé : des valeurs qui varient comme de vrais capteurs.
// Registres entiers, donc valeurs multipliées par 100 (équation x / 100 dans l'application).
// Chaque signal oscille de ± amplitude autour de sa moyenne, en « période » secondes.
const SIGNALS = [
  { name: "Température (°C)", mean: 22, amplitude: 2, period: 150, noise: 0.1 },
  { name: "Humidité (%)", mean: 48, amplitude: 4, period: 240, noise: 0.2 },
  // Dépasse 3,4 bar environ 40 s toutes les 2 minutes : pratique pour montrer une alarme
  { name: "Pression (bar)", mean: 3.2, amplitude: 0.4, period: 120, noise: 0.01 },
];

const HOLDING_START = 100; // 100, 101, 102
const INPUT_START = 200; // 200, 201, 202 : mêmes signaux

function readSignal(index) {
  const signal = SIGNALS[index];
  if (!signal) return 0;

  const wave = signal.amplitude * Math.sin((2 * Math.PI * Date.now()) / 1000 / signal.period);
  const noise = signal.noise * (2 * Math.random() - 1);
  return Math.round((signal.mean + wave + noise) * 100);
}

const vector = {
  getHoldingRegister: (address) => readSignal(address - HOLDING_START),
  getInputRegister: (address) => readSignal(address - INPUT_START),
};

new ModbusRTU.ServerTCP(vector, { host: "0.0.0.0", port: 502, unitID: 1 });

console.log("Simulateur Modbus TCP démarré (port 502, Unit ID 1)");
SIGNALS.forEach(({ name }, i) => {
  console.log(`${name} : holding ${HOLDING_START + i}, input ${INPUT_START + i}`);
});
