"""Equivalencia Python <-> JavaScript sobre todos los casos de tests/cases.json.

Incluye casos sin golden (barrido de 11 frecuencias, referencia y z0 distintos)
y compara también los mensajes de error. Requiere Node.js >= 18; sin Node la
prueba se omite, salvo que REQUIRE_NODE=1 (así la exige la integración continua).
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

TESTS = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS.parent / "tools"))
from make_golden import cargar_casos, ejecutar_caso  # noqa: E402


def canon(d):
    return json.loads(json.dumps(d, ensure_ascii=False, allow_nan=False))


class TestEquivalencia(unittest.TestCase):
    def test_python_igual_a_javascript(self):
        node = shutil.which("node")
        if not node:
            if os.environ.get("REQUIRE_NODE") == "1":
                self.fail("Node.js es obligatorio (REQUIRE_NODE=1) y no está instalado")
            self.skipTest("Node.js no disponible")
        with tempfile.TemporaryDirectory() as tmp:
            salida = Path(tmp) / "js.json"
            subprocess.run([node, str(TESTS / "js" / "ejecutar_casos.mjs"), str(salida)], check=True, timeout=300)
            js = json.loads(salida.read_text(encoding="utf-8"))
        saved_at, casos = cargar_casos()
        self.assertEqual(set(js), {c["id"] for c in casos})
        for caso in casos:
            with self.subTest(caso=caso["id"]):
                try:
                    py = ("ok", canon(ejecutar_caso(caso, saved_at)))
                except ValueError as exc:
                    py = ("error", str(exc))
                r = js[caso["id"]]
                jsr = ("ok", r["data"]) if r["ok"] else ("error", r["error"])
                self.assertEqual(py, jsr)


if __name__ == "__main__":
    unittest.main()
