const test = require("node:test");
const assert = require("node:assert");
const { nextAlarmStep } = require("./alarmService");

const limits = { min: 20, max: 80 };
const maxAlarm = (over = {}) => ({ id: 1, kind: "max", limit_value: 80, worst_value: 85, insideSince: null, ...over });

test("nextAlarmStep : dans la plage ou exactement sur le seuil, pas d'alarme", () => {
  for (const value of [50, 20, 80]) {
    assert.deepStrictEqual(nextAlarmStep(null, value, limits, 0), { current: null, actions: [] });
  }
});

test("nextAlarmStep : dépassement du max ou du min démarre une alarme", () => {
  const high = nextAlarmStep(null, 85, limits, 0);
  assert.deepStrictEqual(high.actions, [{ type: "start", kind: "max", limit_value: 80, value: 85 }]);
  assert.deepStrictEqual(high.current, { id: null, kind: "max", limit_value: 80, worst_value: 85, insideSince: null });
  const low = nextAlarmStep(null, -3, limits, 0);
  assert.deepStrictEqual(low.actions, [{ type: "start", kind: "min", limit_value: 20, value: -3 }]);
});

test("nextAlarmStep : un seul seuil défini", () => {
  assert.deepStrictEqual(nextAlarmStep(null, -999, { min: null, max: 80 }, 0).actions, []);
  assert.deepStrictEqual(nextAlarmStep(null, 999, { min: 20, max: null }, 0).actions, []);
});

test("nextAlarmStep : garde la pire valeur", () => {
  const worse = nextAlarmStep(maxAlarm(), 90, limits, 0);
  assert.deepStrictEqual(worse.actions, [{ type: "worst", value: 90 }]);
  const better = nextAlarmStep(worse.current, 82, limits, 0);
  assert.deepStrictEqual(better.actions, []);
  assert.strictEqual(better.current.worst_value, 90);

  const minAlarm = { id: 2, kind: "min", limit_value: 20, worst_value: 10, insideSince: null };
  assert.deepStrictEqual(nextAlarmStep(minAlarm, 5, limits, 0).actions, [{ type: "worst", value: 5 }]);
});

test("nextAlarmStep : ne se termine qu'après 10 s de suite dans la plage", () => {
  const back = nextAlarmStep(maxAlarm(), 70, limits, 0);
  assert.deepStrictEqual(back.actions, []);
  assert.strictEqual(back.current.insideSince, 0);
  assert.deepStrictEqual(nextAlarmStep(back.current, 70, limits, 9999).actions, []);
  assert.deepStrictEqual(nextAlarmStep(back.current, 70, limits, 10000), { current: null, actions: [{ type: "end" }] });
});

test("nextAlarmStep : ressortir de la plage relance le délai", () => {
  const out = nextAlarmStep(maxAlarm({ insideSince: 0 }), 83, limits, 5000);
  assert.deepStrictEqual(out.actions, []);
  assert.strictEqual(out.current.insideSince, null);
  const back = nextAlarmStep(out.current, 70, limits, 6000);
  assert.deepStrictEqual(nextAlarmStep(back.current, 70, limits, 12000).actions, []);
});

test("nextAlarmStep : du max au min directement, une alarme finit et l'autre commence", () => {
  const { current, actions } = nextAlarmStep(maxAlarm(), 10, limits, 0);
  assert.deepStrictEqual(actions, [{ type: "end" }, { type: "start", kind: "min", limit_value: 20, value: 10 }]);
  assert.strictEqual(current.kind, "min");
});

test("nextAlarmStep : seuils supprimés pendant une alarme, elle se termine après 10 s", () => {
  const none = { min: null, max: null };
  const first = nextAlarmStep(maxAlarm(), 500, none, 0);
  assert.deepStrictEqual(first.actions, []);
  assert.deepStrictEqual(nextAlarmStep(first.current, 500, none, 10000).actions, [{ type: "end" }]);
});

test("nextAlarmStep : valeur incalculable ignorée", () => {
  const current = maxAlarm({ insideSince: 3 });
  assert.deepStrictEqual(nextAlarmStep(current, null, limits, 60000), { current, actions: [] });
  assert.deepStrictEqual(nextAlarmStep(null, null, limits, 0), { current: null, actions: [] });
});

// processReading avec une fausse base : on observe les requêtes envoyées
const pool = require("../config/database");
const alarmService = require("./alarmService");

function fakePool(t, rows = []) {
  const calls = [];
  const fake = { calls, failOn: null };
  t.mock.method(pool, "query", async (sql, params) => {
    if (fake.failOn && sql.startsWith(fake.failOn)) throw new Error("base indisponible");
    calls.push(sql.split(" ")[0] + (sql.includes("ended_at = ?") ? " end" : ""));
    if (sql.startsWith("SELECT")) return rows;
    return { insertId: 7n, affectedRows: 1 };
  });
  return fake;
}

test("processReading : un float32 posé exactement sur son seuil ne déclenche pas d'alarme", async (t) => {
  const { calls } = fakePool(t);
  const variable = (over) => ({ id: 901, data_type: "float32", min_value: null, max_value: null, ...over });
  await alarmService.processReading(variable({ max_value: 0.1 }), Math.fround(0.1));
  await alarmService.processReading(variable({ max_value: 22.6 }), Math.fround(22.6));
  await alarmService.processReading(variable({ min_value: 80.2 }), Math.fround(80.2));
  await alarmService.processReading(variable({ max_value: 0.1 }), null);
  assert.deepStrictEqual(calls, []);
  await alarmService.processReading(variable({ max_value: 0.1 }), Math.fround(0.10001));
  assert.deepStrictEqual(calls, ["INSERT"]);
});

test("processReading : une alarme reprise au démarrage n'est pas créée une 2e fois", async (t) => {
  const { calls } = fakePool(t, [{ id: 3, variable_id: 902, kind: "max", limit_value: 80, worst_value: 85 }]);
  await alarmService.loadOpenAlarms();
  await alarmService.processReading({ id: 902, data_type: "int16", min_value: 20, max_value: 80 }, 84);
  assert.deepStrictEqual(calls, ["SELECT"]);
});

test("processReading : base en panne entre la fin et le début, l'alarme suivante est quand même créée", async (t) => {
  const fake = fakePool(t);
  const variable = { id: 903, data_type: "int16", min_value: 20, max_value: 80 };
  await alarmService.processReading(variable, 85);
  fake.failOn = "INSERT";
  await assert.rejects(alarmService.processReading(variable, 10));
  fake.failOn = null;
  await alarmService.processReading(variable, 90);
  assert.deepStrictEqual(fake.calls, ["INSERT", "UPDATE end", "INSERT"]);
});
