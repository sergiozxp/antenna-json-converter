// Adaptador momwire-api-3 con resultados reales de Momwire 0.99.0 (BS2 y Razor2P) y sus JSON de entrada.
// Los casos «mapeo» y «error» derivan de esos datos reales con pequeñas mutaciones (ver cases.json); no hay fixtures sintéticos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { convert, VERSION } from "../../js/src/converter.mjs";
import { cargarCasos, ejecutarCaso } from "./casos.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const F = (...p) => path.join(aqui, "..", "fixtures", ...p);
const { comparisonValidateResultData: validar, comparisonCompatibility: comparar } =
  createRequire(import.meta.url)(F("nec2cg", "validador.cjs"));
const { savedAt, cases } = cargarCasos();
const caso = (id) => ejecutarCaso(cases.find((c) => c.id === id), savedAt);

test("NEC2CG acepta el JSON de las cuatro combinaciones reales", () => {
  for (const id of ["api-E_plegado-bs2", "api-E_plegado-razor2p", "api-F_vertical-bs2", "api-F_vertical-razor2p"]) {
    validar(JSON.parse(JSON.stringify(caso(id))));
  }
});

test("E plegado (entrada escalar): FR, GN, LD, RP, Z0 y geometría salen de la entrada", () => {
  const d = caso("api-E_plegado-bs2");
  assert.equal(d.cards.FR[0].raw, "FR 0 101 0 0 13.7 0.01");
  assert.deepEqual(d.cards.GN, ["GN 2 0 0 0 13 0.005"]);
  assert.deepEqual(d.groundModel.modelTypeCodes, [2]);
  assert.deepEqual(d.cards.LD.map((c) => c.raw), ["LD 5 0 0 0 58000000"]);
  assert.equal(d.wireLoss.sigmaSPerM, 58000000);
  assert.equal(d.cards.RP[0].raw, "RP 0 19 37 1000 0 0 5 10");
  assert.equal(d.impedanceReferenceOhm, 300);
  assert.equal(d.frequencies.length, 101);
  assert.deepEqual([d.geometryHeights.minimumWireZ_M, d.geometryHeights.maximumWireZ_M, d.geometryHeights.feedpointZ_M], [10, 10.1, 10]);
  assert.equal(d.engine.name, "momwire-bs2");
  assert.equal(d.engine.version, "0.99.0");
  assert.match(d.notes, /insulation_radius, insulation_eps_r, insulation_loss_tangent, junctions/);
  assert.match(d.sourceText, /"reference_ohm":300/);
});

test("F vertical (conductividad por hilo): una tarjeta LD por hilo", () => {
  const d = caso("api-F_vertical-razor2p");
  assert.deepEqual(d.cards.LD.map((c) => c.raw), [1, 2, 3, 4, 5, 6].map((i) => `LD 5 ${i} 0 0 ${i === 2 ? 35000000 : 58000000}`));
  assert.equal(d.wireLoss.included, true);
  assert.equal(d.wireLoss.sigmaSPerM, null);
  assert.equal(d.cards.FR[0].raw, "FR 0 35 0 0 13 0.05");
  assert.equal(d.geometryHeights.feedpointZ_M, 0.05);
  assert.equal(d.geometryHeights.minimumWireZ_M, -0.05);
  assert.equal(d.engine.name, "momwire-razor2p");
  assert.equal(caso("api-mapeo-conductividad-igual-por-hilo").cards.LD[0].raw, "LD 5 0 0 0 58000000");
});

test("ganancia nula real (-200 dB) es null; las componentes nulas de la vertical también", () => {
  const d = caso("api-F_vertical-bs2");
  const nulos = d.pattern.points.filter((p) => p.gainDb === null);
  assert.deepEqual([...new Set(nulos.map((p) => p.thetaDeg))].sort((a, b) => a - b), [0, 90]);
  assert.ok(d.pattern.points.some((p) => p.verticalDb !== null && p.horizontalDb === null));
  assert.ok(d.pattern.points.every((p) => p.gainDb === null || p.gainDb > -200));
  assert.ok(d.maximumGainAtReference > -200);
  assert.match(d.notes, /Puntos con ganancia nula: 210\./);
});

test("el aviso que Momwire repite en cada frecuencia se agrupa en notes", () => {
  const d = caso("api-F_vertical-bs2");
  assert.equal(d.notes.split("a conductor lies within a few radii of the ground").length, 2);
  assert.match(d.notes, /\(35 frecuencias, de 13 a 14\.7 MHz\)/);
  assert.ok(d.notes.length < 5000);
  assert.ok(caso("api-E_plegado-razor2p").notes.length < 5000);
});

test("sin gain_dbi el patrón es «no disponible», no ganancia nula", () => {
  const d = caso("api-mapeo-sin-patron");
  assert.equal(d.pattern.status, "unavailable");
  assert.ok(d.patternSeries.frequencies.every((f) => f.gainDb.length === 0));
  assert.equal(d.maximumGainAtReference, null);
  assert.equal(d.metrics[0].maximumGainDb, null);
});

test("tarjetas GN de cada tipo de suelo y barrido no uniforme", () => {
  assert.deepEqual(caso("api-mapeo-libre").cards.GN, ["GN -1"]);
  assert.deepEqual(caso("api-mapeo-pec").cards.GN, ["GN 1 0 0 0 0 0"]);
  assert.deepEqual(caso("api-mapeo-reflexion-sigma-pequeno").cards.GN, ["GN 0 0 0 0 4 0.00001"]);
  assert.equal(caso("api-mapeo-frecuencias-no-uniformes").cards.FR.length, 35);
});

test("referencia y Z0 explícitos, y versión del ejecutor", () => {
  const d = caso("api-F_vertical-ref-13.4-z0-75");
  assert.equal(d.impedanceReferenceOhm, 75);
  assert.equal(d.referenceFrequencyMHz, 13.4);
  assert.match(caso("api-F_vertical-meta-ejecutor").engine.versionEvidence, /ejecutor local/);
});

test("misma antena que un listado NEC: se compara con FR y GN iguales o avisa de la diferencia real", () => {
  const nec = convert(readFileSync(F("razor2p", "dipolo_suelo_real.out"), "latin1"), "razor2p", "dipolo_suelo_real.out",
    { sourceText: readFileSync(F("razor2p", "dipolo_suelo_real.nec"), "latin1") });
  const r = comparar([nec, caso("api-E_plegado-bs2")]);
  assert.match(r.errors.join("|"), /barrido FR difiere/);
  assert.ok(!/suelo GN difiere/.test(r.errors.join("|"))); // mismo suelo: GN 2 0 0 0 13 0.005
  assert.deepEqual(comparar([caso("api-E_plegado-bs2"), caso("api-E_plegado-razor2p")]).errors, []);
});

test("la versión del conversor coincide en package.json y en converter.py", () => {
  assert.equal(JSON.parse(readFileSync(path.join(aqui, "..", "..", "js", "package.json"), "utf8")).version, VERSION);
  assert.match(readFileSync(path.join(aqui, "..", "..", "converter.py"), "utf8"), new RegExp(`VERSION="${VERSION.replace(/\./g, "\\.")}"`));
});
