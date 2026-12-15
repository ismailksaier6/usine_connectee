const test = require("node:test");
const assert = require("node:assert");
const { validateVariable } = require("./validators");

const base = { plc_id: 1, name: "Température", register_address: 100 };

test("validateVariable : keep_history vaut false par défaut et doit être booléen", () => {
  assert.strictEqual(validateVariable(base).value.keep_history, false);
  assert.strictEqual(validateVariable({ ...base, keep_history: true }).value.keep_history, true);
  assert.strictEqual(validateVariable({ ...base, keep_history: "oui" }).ok, false);
});

test("validateVariable : équation facultative, vérifiée et nettoyée", () => {
  assert.strictEqual(validateVariable(base).value.formula, null);
  assert.strictEqual(validateVariable({ ...base, formula: "  " }).value.formula, null);
  assert.strictEqual(validateVariable({ ...base, formula: " x / 100 " }).value.formula, "x / 100");
  assert.match(validateVariable({ ...base, formula: "x +" }).error, /Équation invalide/);
  assert.strictEqual(validateVariable({ ...base, formula: 3 }).ok, false);
});

test("validateVariable : seuils min/max facultatifs, numériques, min < max", () => {
  const none = validateVariable(base).value;
  assert.strictEqual(none.min_value, null);
  assert.strictEqual(none.max_value, null);

  const both = validateVariable({ ...base, min_value: 20, max_value: 80.5 }).value;
  assert.deepStrictEqual([both.min_value, both.max_value], [20, 80.5]);
  assert.strictEqual(validateVariable({ ...base, min_value: 0 }).value.min_value, 0);

  assert.match(validateVariable({ ...base, min_value: "20" }).error, /Seuil min invalide/);
  assert.match(validateVariable({ ...base, max_value: Infinity }).error, /Seuil max invalide/);
  const order = /Le seuil min doit être inférieur au max/;
  assert.match(validateVariable({ ...base, min_value: 80, max_value: 20 }).error, order);
  assert.match(validateVariable({ ...base, min_value: 80, max_value: 80 }).error, order);
});
