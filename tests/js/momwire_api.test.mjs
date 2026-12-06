// Adaptador momwire-api-3: contrato, ganancia nula frente a dato no disponible y compatibilidad con NEC2CG.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { convert, convertMomwireApi, VERSION } from "../../js/src/converter.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const F = (...p) => path.join(aqui, "..", "fixtures", ...p);
const J = (n) => JSON.parse(readFileSync(F("momwire_api", n), "utf8"));
const { comparisonValidateResultData: validar, comparisonCompatibility: comparar } =
  createRequire(import.meta.url)(F("nec2cg", "validador.cjs"));
const api = (n, o = {}) => convertMomwireApi(J(n + "-entrada.json"), J(n + "-resultados.json"), n + "-resultados.json", o);

test("NEC2CG acepta el JSON del adaptador tras serializarlo", () => {
  for (const n of ["libre-1f", "sommerfeld-barrido", "reflexion-no-uniforme", "pec-sin-patron"]) {
    validar(JSON.parse(JSON.stringify(api(n))));
  }
});

test("cards.FR, GN, LD y RP salen de la entrada; el suelo trae εr y σ que la salida no repite", () => {
  const d = api("sommerfeld-barrido");
  assert.equal(d.cards.FR[0].raw, "FR 0 3 0 0 7 0.1");
  assert.deepEqual(d.cards.GN, ["GN 2 0 0 0 13 0.005"]);
  assert.deepEqual(d.groundModel.modelTypeCodes, [2]);
  assert.equal(d.cards.LD[0].raw, "LD 5 0 0 0 58000000");
  assert.equal(d.conductorMaterials[0].conductivitySPerM, 58000000);
  assert.equal(d.cards.RP[0].raw, "RP 0 4 5 1000 0 0 30 90");
  assert.equal(d.impedanceReferenceOhm, 75);
  assert.equal(d.geometryHeights.minimumWireZ_M, 6);
  assert.equal(d.geometryHeights.maximumWireZ_M, 8);
  assert.equal(d.engine.name, "momwire-bs2");
  assert.equal(d.engine.version, "0.99.0");
  assert.match(d.sourceText, /"frequencies_mhz":\[7,7\.1,7\.2\]/);
});

test("barrido no uniforme: una tarjeta FR por frecuencia; sigma pequeño sin notación científica", () => {
  const d = api("reflexion-no-uniforme");
  assert.deepEqual(d.cards.FR.map((c) => c.raw), ["FR 0 1 0 0 3.5 0", "FR 0 1 0 0 3.6 0", "FR 0 1 0 0 3.9 0"]);
  assert.deepEqual(d.cards.GN, ["GN 0 0 0 0 4 0.00001"]);
  assert.equal(d.wireLoss.included, null);
  assert.deepEqual(d.cards.LD, []);
});

test("ganancia nula (-200 dB) es null; sin patrón es «no disponible», no nulo", () => {
  const s = api("sommerfeld-barrido");
  const nulos = s.pattern.points.filter((p) => p.gainDb === null);
  assert.ok(nulos.length > 0 && nulos.every((p) => p.thetaDeg === 90));
  assert.ok(s.patternSeries.frequencies[0].gainDb.includes(null));
  assert.ok(s.pattern.points.every((p) => p.gainDb === null || p.gainDb > -200));
  assert.ok(s.maximumGainAtReference > -200);
  const sin = api("pec-sin-patron");
  assert.equal(sin.pattern.status, "unavailable");
  assert.deepEqual(sin.patternSeries.frequencies[0].gainDb, []);
  assert.equal(sin.maximumGainAtReference, null);
  assert.equal(sin.metrics[0].maximumGainDb, null);
  assert.equal(sin.geometryHeights.feedpointZ_M, null);
});

test("misma antena que un listado NEC: FR y GN coinciden; solo avisa de la malla RP", () => {
  const nec = convert(readFileSync(F("razor2p", "dipolo_20m.out"), "latin1"), "razor2p", "dipolo_20m.out",
    { sourceText: readFileSync(F("razor2p", "dipolo_20m.nec"), "latin1") });
  const r = comparar([nec, api("libre-1f")]);
  assert.deepEqual(r.errors, []);
  assert.match(r.warnings.join("|"), /malla RP difiere/);
});

test("el aislamiento y otros parámetros sin campo propio se anotan y se conservan en sourceText", () => {
  const d = api("sommerfeld-barrido");
  assert.match(d.notes, /insulation_radius, insulation_eps_r/);
  assert.match(d.notes, /Puntos con ganancia nula: 15\./);
  assert.match(d.notes, /aviso de ejemplo/);
  assert.match(d.sourceText, /"insulation_radius":0\.0035/);
});

test("la versión del conversor coincide en package.json y en converter.py", () => {
  assert.equal(JSON.parse(readFileSync(path.join(aqui, "..", "..", "js", "package.json"), "utf8")).version, VERSION);
  assert.match(readFileSync(path.join(aqui, "..", "..", "converter.py"), "utf8"), new RegExp(`VERSION="${VERSION.replace(/\./g, "\\.")}"`));
});
