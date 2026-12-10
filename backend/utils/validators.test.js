const test = require("node:test");
const assert = require("node:assert");
const { validateVariable } = require("./validators");

const base = { plc_id: 1, name: "Température", register_address: 100 };

test("validateVariable : keep_history vaut false par défaut et doit être booléen", () => {
  assert.strictEqual(validateVariable(base).value.keep_history, false);
  assert.strictEqual(validateVariable({ ...base, keep_history: true }).value.keep_history, true);
  assert.strictEqual(validateVariable({ ...base, keep_history: "oui" }).ok, false);
});
