"""Pruebas de regresión con listados reales de Momwire 0.99.0 (Razor2P).

Los .out de tests/fixtures/razor2p se generaron ejecutando los 7 decks de
sergiozxp/momwire-nec5-razor2p-windows (Release v0.99.0-es.1). referencia.json
contiene los valores medidos por ese repositorio; son de regresión, no están
certificados contra otro motor.
"""
import json
import unittest
from pathlib import Path

from converter import convert

TESTS = Path(__file__).resolve().parent
FIX = TESTS / "fixtures" / "razor2p"
SAVED_AT = "2000-01-01T00:00:00.000Z"


def leer(nombre):
    return (FIX / nombre).read_bytes().decode("latin-1")


def convertir(deck):
    salida = deck.replace(".nec", ".out")
    return convert(leer(salida), "razor2p", salida, saved_at=SAVED_AT)


class TestRazor2PReal(unittest.TestCase):
    def test_regresion_columnas_nec5(self):
        """Error original: la fila NEC-5 tiene 12 campos y R/X salían corridos."""
        d = convertir("dipolo_20m.nec")
        f = d["frequencies"][0]
        self.assertEqual(f["resistanceOhm"], 66.361)
        self.assertEqual(f["reactanceOhm"], -38.254)

    def test_referencia_json(self):
        ref = json.loads((FIX / "referencia.json").read_text(encoding="utf-8"))["decks"]
        self.assertEqual(len(ref), 7)
        for deck, esperado in ref.items():
            with self.subTest(deck=deck):
                d = convertir(deck)
                self.assertEqual(len(d["frequencies"]), len(esperado["impedancias_ohm"]))
                for f, (r, x) in zip(d["frequencies"], esperado["impedancias_ohm"]):
                    self.assertAlmostEqual(f["resistanceOhm"], r, delta=1e-4 * max(abs(r), 1))
                    self.assertAlmostEqual(f["reactanceOhm"], x, delta=1e-4 * max(abs(x), 1))
                pico = max(m["maximumGainDb"] for m in d["metrics"])
                self.assertAlmostEqual(pico, esperado["ganancia_pico_dbi"], delta=0.005 + 1e-9)

    def test_version_y_evidencia(self):
        e = convertir("dipolo_20m.nec")["engine"]
        self.assertEqual(e["version"], "0.99.0")
        self.assertIn("momwire 0.99.0 razor2p", e["versionEvidence"])

    def test_potencias_y_suelo(self):
        libre = convertir("dipolo_20m.nec")
        m = libre["metrics"][0]
        self.assertEqual(libre["groundModel"]["description"], "FREE SPACE")
        self.assertEqual(m["efficiencyPercent"], 100.0)
        self.assertEqual(m["structureLossW"], 0.0)
        self.assertIsNone(m["networkLossW"])  # Momwire no lo imprime
        self.assertAlmostEqual(m["radiatedPowerW"], m["inputPowerW"], delta=1e-12)
        suelo = convertir("dipolo_suelo_real.nec")["groundModel"]["description"]
        self.assertIn("SOMMERFELD", suelo)
        self.assertIn("RELATIVE DIELECTRIC CONST.= 13.000", suelo)
        self.assertIn("CONDUCTIVITY= 5.000E-03", suelo)
        self.assertNotIn("COMPLEX DIELECTRIC", suelo)

    def test_barrido(self):
        d = convertir("barrido_frecuencia.nec")
        self.assertEqual(len(d["frequencies"]), 11)
        self.assertEqual(len(d["metrics"]), 11)
        x = [f["reactanceOhm"] for f in d["frequencies"]]
        self.assertEqual(x, sorted(x))  # la reactancia crece con la frecuencia
        self.assertEqual(d["referenceFrequencyMHz"], 14.0)  # punto medio de 13.0-15.0 MHz

    def test_malla_y_nulos_del_patron(self):
        d = convertir("dipolo_20m.nec")
        self.assertEqual((d["cards"]["RP"][0]["nTheta"], d["cards"]["RP"][0]["nPhi"]), (19, 37))
        self.assertEqual(len(d["pattern"]["points"]), 703)
        self.assertAlmostEqual(d["maximumGainAtReference"], 2.12, delta=1e-9)
        # En el eje del dipolo (theta=90, phi=0) la ganancia impresa es -999,99 dB:
        # debe quedar como null, no como -999,99. En theta=0, phi=0 solo la
        # polarizacion horizontal es nula.
        eje = [p for p in d["pattern"]["points"] if p["thetaDeg"] == 90 and p["phiDeg"] == 0][0]
        self.assertEqual((eje["gainDb"], eje["verticalDb"], eje["horizontalDb"]), (None, None, None))
        cenit = [p for p in d["pattern"]["points"] if p["thetaDeg"] == 0 and p["phiDeg"] == 0][0]
        self.assertEqual((cenit["gainDb"], cenit["verticalDb"], cenit["horizontalDb"]), (2.12, 2.12, None))
        for p in d["pattern"]["points"]:
            for k in ("gainDb", "verticalDb", "horizontalDb"):
                self.assertTrue(p[k] is None or p[k] > -998)

    def test_sourcetext_con_lf(self):
        d = convert(leer("dipolo_20m.out"), "razor2p", "dipolo_20m.out",
                    saved_at=SAVED_AT, source_text=leer("dipolo_20m.nec"))
        self.assertNotIn("\r", d["sourceText"])
        self.assertTrue(d["sourceText"].startswith("CM Dipolo horizontal"))

    def test_meta_del_ejecutor(self):
        meta = {"version": "0.99.0", "sha256": "ab" * 32}
        d = convert(leer("dipolo_20m.out"), "razor2p", "dipolo_20m.out", saved_at=SAVED_AT, engine_meta=meta)
        self.assertIn("ejecutor", d["engine"]["versionEvidence"])
        self.assertIn("ab" * 32, d["engine"]["versionEvidence"])
        self.assertNotIn("Discrepancia", d["notes"])
        d2 = convert(leer("dipolo_20m.out"), "razor2p", "dipolo_20m.out", saved_at=SAVED_AT,
                     engine_meta={"version": "9.9.9"})
        self.assertEqual(d2["engine"]["version"], "9.9.9")
        self.assertIn("Discrepancia", d2["notes"])


if __name__ == "__main__":
    unittest.main()
