// El JSON del conversor debe ser aceptado y comparado por NEC2CG como su propio JSON.
// Usa copias literales de comparisonValidateResultData/comparisonCompatibility (tests/fixtures/nec2cg/validador.cjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { convert } from "../../js/src/converter.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const F = (...p) => path.join(aqui, "..", "fixtures", ...p);
const { comparisonValidateResultData: validar, comparisonCompatibility: comparar } =
  createRequire(import.meta.url)(F("nec2cg", "validador.cjs"));

const cargar = (n, motor = "razor2p") =>
  convert(readFileSync(F("razor2p", n + ".out"), "latin1"), motor, n + ".out",
    { sourceText: readFileSync(F("razor2p", n + ".nec"), "latin1"), engineMeta: { version: "0.99.0", sha256: "x" } });

const dip = cargar("dipolo_20m"), suelo = cargar("dipolo_suelo_real"), barrido = cargar("barrido_frecuencia");

test("NEC2CG acepta el JSON del conversor tras serializarlo", () => {
  for (const j of [dip, suelo, barrido]) validar(JSON.parse(JSON.stringify(j)));
});

test("las tarjetas salen del deck con el formato de NEC2CG", () => {
  assert.deepEqual(dip.cards.GN, ["GN -1"]);
  assert.deepEqual(dip.cards.GE, ["GE 0"]);
  assert.equal(dip.cards.FR[0].raw, "FR 0 1 0 0 14.2 0");
  assert.deepEqual(dip.cards.FR[0].values, [0, 1, 0, 0, 14.2, 0]);
  assert.equal(dip.cards.RP[0].raw, "RP 0 19 37 1000 0 0 10 10");
  assert.equal(dip.cards.RP[0].nTheta, 19);
  assert.equal(dip.cards.RP[0].thetaStop, 180);
  assert.equal(suelo.cards.GN[0], "GN 2 0 0 0 13 0.005");
  assert.deepEqual(suelo.groundModel.modelTypeCodes, [2]);
});

test("misma antena: sin errores; suelo distinto: error GN; barrido distinto: error FR", () => {
  const c0 = comparar([dip, cargar("dipolo_20m")]);
  assert.deepEqual(c0.errors, []);
  assert.match(comparar([dip, suelo]).errors.join("|"), /suelo GN difiere/);
  assert.match(comparar([dip, barrido]).errors.join("|"), /barrido FR difiere/);
});
