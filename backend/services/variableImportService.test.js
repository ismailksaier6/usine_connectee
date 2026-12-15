const test = require("node:test");
const assert = require("node:assert");
const { parseVariablesCSV, parseAddress, splitCSV } = require("./variableImportService");

test("parseAddress : %MW, %MD, %MF et nombre seul", () => {
  assert.deepStrictEqual(parseAddress("%MW401"), { register_address: 401, register_type: "holding", data_type: "int16", word_order: "ABCD" });
  assert.strictEqual(parseAddress("%md420").data_type, "int32");
  assert.strictEqual(parseAddress("MF430").word_order, "CDAB");
  assert.strictEqual(parseAddress(" 12 ").register_address, 12);
  assert.strictEqual(parseAddress("%IW3"), null);
  assert.strictEqual(parseAddress(""), null);
});

test("splitCSV : guillemets à la manière d'Excel", () => {
  assert.deepStrictEqual(splitCSV('a;"b;c";"dit ""oui"""\r\nd;;', ";"), [["a", "b;c", 'dit "oui"'], ["d", "", ""]]);
});

test("parseVariablesCSV : fichier valide, valeurs par défaut et colonnes facultatives", () => {
  const csv = "﻿Nom;Adresse;Unité;Équation;frequence_ms;historique\r\n" +
    "MesTemp;%MW401;°C;x / 100;500;oui\r\n" +
    "MesHum;403;%;;;\r\n" +
    "\r\n" +
    "Compteur;%MD420;;;;non\r\n";
  const { rows, errors } = parseVariablesCSV(csv, 4);
  assert.deepStrictEqual(errors, []);
  assert.deepStrictEqual(rows.map((r) => r.line), [2, 3, 5]);
  const [temp, hum, compteur] = rows.map((r) => r.value);
  assert.deepStrictEqual(
    [temp.plc_id, temp.name, temp.register_address, temp.data_type, temp.unit, temp.formula, temp.interval_ms, temp.keep_history],
    [4, "MesTemp", 401, "int16", "°C", "x / 100", 500, true],
  );
  assert.deepStrictEqual([hum.formula, hum.interval_ms, hum.keep_history, hum.enabled], [null, 1000, false, true]);
  assert.deepStrictEqual([compteur.data_type, compteur.word_order], ["int32", "CDAB"]);
});

test("parseVariablesCSV : les colonnes avancées remplacent ce que donne l'adresse", () => {
  const { rows } = parseVariablesCSV("nom;adresse;type_registre;type_donnees;ordre_mots\nP;%MW10;input;uint16;dcba\n", 1);
  assert.deepStrictEqual(
    [rows[0].value.register_type, rows[0].value.data_type, rows[0].value.word_order],
    ["input", "uint16", "DCBA"],
  );
});

test("parseVariablesCSV : séparateur virgule accepté", () => {
  const { rows, errors } = parseVariablesCSV("nom,adresse,equation\nA,%MW1,\"x / 100\"\n", 1);
  assert.deepStrictEqual(errors, []);
  assert.strictEqual(rows[0].value.formula, "x / 100");
});

test("parseVariablesCSV : erreurs avec numéro de ligne", () => {
  const csv = "nom;adresse;equation;historique;frequence_ms\n" +
    "Ok;%MW1;;;\n" +
    ";%MW2;;;\n" +
    "B;%XX3;;;\n" +
    "C;%MW4;x * €;;\n" +
    "D;%MW5;;peut-être;\n" +
    "E;%MW6;;;vite\n";
  const { errors } = parseVariablesCSV(csv, 1);
  assert.strictEqual(errors.length, 5);
  assert.match(errors[0], /^Ligne 3 : Nom invalide/);
  assert.match(errors[1], /^Ligne 4 : adresse « %XX3 » invalide/);
  assert.match(errors[2], /^Ligne 5 : Équation invalide/);
  assert.match(errors[3], /^Ligne 6 : .*oui ou non/);
  assert.match(errors[4], /^Ligne 7 : fréquence « vite » invalide/);
});

test("parseVariablesCSV : en-tête incomplet ou fichier vide", () => {
  assert.match(parseVariablesCSV("nom;unite\nA;°C\n", 1).errors[0], /« adresse » manquante/);
  assert.match(parseVariablesCSV("nom;adresse\n\n", 1).errors[0], /Aucune variable/);
});

test("parseVariablesCSV : colonnes min et max, virgule décimale acceptée", () => {
  const { rows, errors } = parseVariablesCSV("nom;adresse;min;max\nA;%MW1;20;80,5\nB;%MW2;;\nC;%MW3;-5;\n", 1);
  assert.deepStrictEqual(errors, []);
  assert.deepStrictEqual(rows.map((r) => [r.value.min_value, r.value.max_value]), [[20, 80.5], [null, null], [-5, null]]);
});

test("parseVariablesCSV : seuil illisible refusé avec sa ligne", () => {
  const { errors } = parseVariablesCSV("nom;adresse;min;max\nA;%MW1;abc;\nB;%MW2;90;10\n", 1);
  assert.match(errors[0], /^Ligne 2 : min « abc » invalide/);
  assert.match(errors[1], /^Ligne 3 : Le seuil min doit être inférieur au max/);
});
