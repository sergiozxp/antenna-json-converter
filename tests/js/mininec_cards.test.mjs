// Un resultado de MININEC debe poder compararse en NEC2CG con resultados NEC: las tarjetas FR, GN y RP se derivan del deck.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { convert } from "../../js/src/converter.mjs";

const dir = new URL("../fixtures/mininec-cards/", import.meta.url);
const deck = readFileSync(new URL("dipolo_v.txt", dir), "utf8");
const out = readFileSync(new URL("dipolo_v.native_output.txt", dir), "latin1");

test("MININEC: tarjetas FR/GN/RP equivalentes a las de NEC, derivadas del deck", () => {
  const j = convert(out, "mininec", "dipolo_v.txt", { sourceText: deck });
  assert.equal(j.cards.FR.length, 1);
  assert.equal(j.cards.FR[0].raw, "FR 0 3 0 0 6.5 0.5");
  assert.deepEqual(j.cards.FR[0].values, [0, 3, 0, 0, 6.5, 0.5]);
  assert.deepEqual(j.cards.GN, ["GN 2 0 0 0 13 0.005 0 0"]);
  assert.equal(j.cards.RP[0].raw, "RP 0 3 5 1000 0 0 45 90 0 0");
  assert.equal(j.cards.RP[0].nTheta, 3);
  assert.deepEqual(j.groundModel.modelTypeCodes, [2]);
});

test("MININEC: suelo perfecto y espacio libre", () => {
  const perfecto = convert(out, "mininec", "x.txt", { sourceText: deck.replace("GROUND 13 0.005 0", "GROUND 0 0 0") });
  assert.deepEqual(perfecto.cards.GN, ["GN 1"]);
  const libre = convert(out, "mininec", "x.txt", { sourceText: deck.replace("GROUND 13 0.005 0\n", "") });
  assert.deepEqual(libre.cards.GN, ["GN -1"]);
});

test("MININEC sin deck: tarjetas vacías como antes", () => {
  const j = convert(out, "mininec", "x.txt", {});
  assert.deepEqual(j.cards.FR, []);
  assert.deepEqual(j.cards.GN, []);
});

test("CONDUCTIVITY del deck MININEC se informa como LD 5 (cobre)", async () => {
  const { mininecDeckCards } = await import("../../js/src/deck.mjs");
  const c = mininecDeckCards("FREQ 3\nCONDUCTIVITY 58000000\nGROUND 13.0 0.005 0\n");
  assert.equal(c.LD.length, 1);
  assert.equal(c.LD[0].raw, "LD 5 0 0 0 58000000 0 0");
  assert.equal(mininecDeckCards("FREQ 3\n").LD.length, 0);
});
