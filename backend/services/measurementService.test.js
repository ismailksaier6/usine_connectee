const test = require("node:test");
const assert = require("node:assert");

// Le service charge le pool MariaDB : un faux module suffit pour les fonctions pures
require.cache[require.resolve("../config/database")] = { exports: {} };
const { bucketSize, summarize } = require("./measurementService");

const from = new Date("2026-12-11T08:00:00.000Z");

test("bucketSize : découpe la période, 1 s minimum", () => {
  const to = new Date(from.getTime() + 3600000);
  assert.strictEqual(bucketSize(from, to, 300), 12000);
  assert.strictEqual(bucketSize(from, new Date(from.getTime() + 60000), 300), 1000);
});

test("summarize : courbe et statistiques par variable, équation appliquée", () => {
  const base = { variable_id: 1, variable_name: "Four", unit: "°C", formula: "x / 10" };
  const result = summarize(
    [
      // mesures brutes 200 et 220, puis 300
      { ...base, bucket: 0, count: 2n, min: 200, avg: 210, max: 220, sumsq: 200 ** 2 + 220 ** 2 },
      { ...base, bucket: 2, count: 1n, min: 300, avg: 300, max: 300, sumsq: 300 ** 2 },
      // mesures brutes 1, 1, 3, 3
      { variable_id: 2, variable_name: "Pompe", unit: null, formula: "-x", bucket: "1", count: 4, min: 1, avg: 2, max: 3, sumsq: 20 },
    ],
    from,
    10000,
  );

  assert.strictEqual(result.bucket_ms, 10000);
  const [four, pompe] = result.variables;

  assert.deepStrictEqual(four.points, [
    { t: "2026-12-11T08:00:05.000Z", min: 20, avg: 21, max: 22, count: 2 },
    { t: "2026-12-11T08:00:25.000Z", min: 30, avg: 30, max: 30, count: 1 },
  ]);
  assert.strictEqual(four.count, 3);
  assert.strictEqual(four.min, 20);
  assert.strictEqual(four.max, 30);
  assert.strictEqual(four.avg, 24);
  assert.strictEqual(four.range, 10);
  // Brut : moyenne 240, variance (40² + 20² + 60²) / 3 -> écart-type 43,2 ; converti / 10
  assert.ok(Math.abs(four.stddev - Math.sqrt(5600 / 3) / 10) < 1e-9);
  assert.strictEqual("formula" in four, false);

  // Équation décroissante : le min brut devient le max converti
  assert.deepStrictEqual(pompe.points[0], { t: "2026-12-11T08:00:15.000Z", min: -3, avg: -2, max: -1, count: 4 });
  assert.strictEqual(pompe.count, 4);
  assert.strictEqual(pompe.avg, -2);
  assert.strictEqual(pompe.stddev, 1);
  assert.strictEqual(pompe.range, 2);
});

test("summarize : aucune mesure -> aucune variable", () => {
  assert.deepStrictEqual(summarize([], from, 1000), { bucket_ms: 1000, variables: [] });
});
