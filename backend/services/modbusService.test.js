const test = require("node:test");
const assert = require("node:assert");
const { decodeRegisters } = require("./modbusService");

test("decodeRegisters : types 16 bits", () => {
  assert.strictEqual(decodeRegisters([0xfffe], "uint16"), 65534);
  assert.strictEqual(decodeRegisters([0xfffe], "int16"), -2);
});

test("decodeRegisters : int32 0x12345678 dans les quatre ordres", () => {
  const cases = {
    ABCD: [0x1234, 0x5678],
    CDAB: [0x5678, 0x1234],
    BADC: [0x3412, 0x7856],
    DCBA: [0x7856, 0x3412],
  };
  for (const [order, registers] of Object.entries(cases)) {
    assert.strictEqual(decodeRegisters(registers, "int32", order), 0x12345678, order);
  }
});

test("decodeRegisters : signe sur 32 bits", () => {
  assert.strictEqual(decodeRegisters([0xffff, 0xfffe], "int32"), -2);
  assert.strictEqual(decodeRegisters([0xffff, 0xfffe], "uint32"), 4294967294);
});

test("decodeRegisters : float32 21.5 (0x41AC0000)", () => {
  assert.strictEqual(decodeRegisters([0x41ac, 0x0000], "float32", "ABCD"), 21.5);
  assert.strictEqual(decodeRegisters([0x0000, 0x41ac], "float32", "CDAB"), 21.5);
  assert.strictEqual(decodeRegisters([0xac41, 0x0000], "float32", "BADC"), 21.5);
  assert.strictEqual(decodeRegisters([0x0000, 0xac41], "float32", "DCBA"), 21.5);
});

test("decodeRegisters : erreurs", () => {
  assert.throws(() => decodeRegisters([], "uint16"), /Aucun registre/);
  assert.throws(() => decodeRegisters([0x41ac], "float32"), /deux registres/);
  assert.throws(() => decodeRegisters([0, 0], "float32", "XYZ"), /Ordre des mots invalide/);
});
