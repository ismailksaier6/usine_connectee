const test = require("node:test");
const assert = require("node:assert");

// Le service charge le pool MariaDB : un faux module suffit pour les fonctions pures
require.cache[require.resolve("../config/database")] = { exports: {} };
const { describeTask, getConnectionStatus } = require("./monitoringService");

test("describeTask : connectée après une lecture réussie", () => {
  const at = new Date("2026-12-15T08:00:00.000Z");
  assert.deepStrictEqual(describeTask(4, { lastResult: "ok", lastReadAt: at, lastError: null }), {
    variable_id: 4,
    state: "connected",
    last_read_at: "2026-12-15T08:00:00.000Z",
    error: null,
  });
});

test("describeTask : déconnectée avec le message d'erreur", () => {
  const status = describeTask(4, { lastResult: "error", lastReadAt: null, lastError: "Port Not Open" });
  assert.strictEqual(status.state, "disconnected");
  assert.strictEqual(status.error, "Port Not Open");
});

test("describeTask : en attente avant la première lecture", () => {
  const status = describeTask(4, { lastResult: null, lastReadAt: null, lastError: null });
  assert.strictEqual(status.state, "pending");
  assert.strictEqual(status.error, null);
});

test("getConnectionStatus : aucune tâche au démarrage", () => {
  assert.deepStrictEqual(getConnectionStatus(), []);
});
