const test = require("node:test");
const assert = require("node:assert");
const { compileFormula, applyFormula } = require("./formula");

test("compileFormula : calculs et priorités", () => {
  assert.strictEqual(compileFormula("x / 100")(1976), 19.76);
  assert.strictEqual(compileFormula("(x - 2000) * 0,5")(2100), 50);
  assert.strictEqual(compileFormula("x * 2 + 3")(4), 11);
  assert.strictEqual(compileFormula("2 + 3 * X")(4), 14);
  assert.strictEqual(compileFormula("-x + .5")(1), -0.5);
  assert.strictEqual(compileFormula("x - -1")(1), 2);
});

test("compileFormula : refuse ce qui n'est pas une équation simple", () => {
  for (const bad of ["", "   ", "100", "x +", "(x", "x)", "x x", "x ** 2", "Math.max(x)",
    "process.exit()", "x; 1", "1e3 * x", "y / 100", "x".repeat(101)]) {
    assert.throws(() => compileFormula(bad), Error, bad);
  }
});

test("applyFormula : sans équation, division par zéro, équation illisible", () => {
  assert.strictEqual(applyFormula(null, 42), 42);
  assert.strictEqual(applyFormula("", 42), 42);
  assert.strictEqual(applyFormula("x / 100", 4626), 46.26);
  assert.strictEqual(applyFormula("x / 0", 5), null);
  assert.strictEqual(applyFormula("x +", 5), 5);
});

test("applyFormula : pas de bruit d'arrondi", () => {
  assert.strictEqual(applyFormula("x * 0.01", 1976), 19.76);
});

test("compileFormula : le message cite le caractère refusé", () => {
  assert.throws(() => compileFormula("x * Math.PI"), /« M »/);
  assert.throws(() => compileFormula("x / 100 €"), /« € »/);
});
