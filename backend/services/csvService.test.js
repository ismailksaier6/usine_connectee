const test = require("node:test");
const assert = require("node:assert");
const { generateCSV } = require("./csvService");

test("generateCSV : en-tête, échappement et protection des formules", () => {
  const csv = generateCSV([
    { recorded_at: "2026-11-28T18:00:00.000Z", variable_id: 1, variable_name: 'Four "A"; zone 1', value: -2.5, unit: "°C" },
    { recorded_at: new Date("2026-11-28T18:00:01.000Z"), variable_id: 2, variable_name: "=1+1", value: 3, unit: null },
  ]);
  const lines = csv.replace(/^﻿/, "").trimEnd().split("\r\n");

  assert.strictEqual(lines[0], "date_utc;variable_id;variable;valeur;unite");
  assert.strictEqual(lines[1], '2026-11-28T18:00:00.000Z;1;"Four ""A""; zone 1";-2.5;°C');
  assert.strictEqual(lines[2], "2026-11-28T18:00:01.000Z;2;'=1+1;3;");
});
