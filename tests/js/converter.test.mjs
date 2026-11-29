import test from "node:test";
import assert from "node:assert/strict";
import { cargarCasos, ejecutarCaso, leerJson, leerLatin1, mismoJson } from "./casos.mjs";
import { convert } from "../../js/src/converter.mjs";
import { parse } from "../../js/src/nec.mjs";

const { savedAt, cases } = cargarCasos();

for (const caso of cases) {
  if (caso.golden) {
    test(`golden: ${caso.id}`, () => {
      const golden = leerJson(`golden/${caso.id}.json`);
      mismoJson(ejecutarCaso(caso, savedAt), golden);
    });
  }
  if (caso.expectError) {
    test(`error esperado: ${caso.id}`, () => {
      assert.throws(() => ejecutarCaso(caso, savedAt), { message: new RegExp(caso.expectError) });
    });
  }
}

// Regresión del error original: en NEC-5 la fila tiene 12 campos y la
// impedancia estaba corrida (R salía 0,0065 Ω y X 66,36 Ω).
test("NEC-5 real: impedancia del dipolo 66,361 - j38,254 ohm", () => {
  const d = convert(leerLatin1("fixtures/razor2p/dipolo_20m.out"), "razor2p", "dipolo_20m.out", { savedAt });
  assert.equal(d.frequencies[0].resistanceOhm, 66.361);
  assert.equal(d.frequencies[0].reactanceOhm, -38.254);
  assert.equal(d.engine.version, "0.99.0");
});

test("referencia.json: impedancias y ganancia de pico de los 7 decks", () => {
  const ref = leerJson("fixtures/razor2p/referencia.json").decks;
  for (const [deck, esperado] of Object.entries(ref)) {
    const salida = deck.replace(/\.nec$/, ".out");
    const d = convert(leerLatin1(`fixtures/razor2p/${salida}`), "razor2p", salida, { savedAt });
    assert.equal(d.frequencies.length, esperado.impedancias_ohm.length, deck);
    d.frequencies.forEach((f, i) => {
      const [r, x] = esperado.impedancias_ohm[i];
      assert.ok(Math.abs(f.resistanceOhm - r) <= 1e-4 * Math.max(Math.abs(r), 1), `${deck} R[${i}]`);
      assert.ok(Math.abs(f.reactanceOhm - x) <= 1e-4 * Math.max(Math.abs(x), 1), `${deck} X[${i}]`);
    });
    const pico = Math.max(...d.metrics.map((m) => m.maximumGainDb));
    assert.ok(Math.abs(pico - esperado.ganancia_pico_dbi) <= 0.005 + 1e-9, `${deck} ganancia`);
  }
});

test("fila NEC-2 de 11 campos y fila NEC-5 de 12 campos dan la misma impedancia", () => {
  const cab = "FREQUENCY= 7.1 MHZ\n ANTENNA INPUT PARAMETERS\n";
  const pat = " RADIATION PATTERNS\n  90.00  0.00  -999.99  2.10  2.10  0.0  0.0  LINEAR  1.0  0  1.0  0\n";
  const f2 = "   1    20  1.0E+00  0.0E+00  1.3E-02  -1.1E-03  7.5E+01  6.5E+00  1.3E-02  -1.1E-03  6.5E-03\n";
  const f5 = "   1    20 1  1.0E+00  0.0E+00  1.3E-02  -1.1E-03  7.5E+01  6.5E+00  1.3E-02  -1.1E-03  6.5E-03\n";
  assert.deepEqual(parse(cab + f2 + pat)[0].impedance, [75, 6.5]);
  assert.deepEqual(parse(cab + f5 + pat)[0].impedance, [75, 6.5]);
});

test("listado con CRLF y con LF dan el mismo resultado", () => {
  const crlf = leerLatin1("fixtures/razor2p/dipolo_suelo_real.out");
  const lf = crlf.replace(/\r\n/g, "\n");
  mismoJson(convert(crlf, "razor2p", "x.out", { savedAt }), convert(lf, "razor2p", "x.out", { savedAt }));
});
