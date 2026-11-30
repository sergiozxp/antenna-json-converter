"""La implementación Python debe reproducir exactamente los archivos golden."""
import json
import sys
import unittest
from pathlib import Path

TESTS = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS.parent / "tools"))
from make_golden import cargar_casos, ejecutar_caso  # noqa: E402


def canon(d):
    return json.loads(json.dumps(d, ensure_ascii=False, allow_nan=False))


class TestGolden(unittest.TestCase):
    def test_casos(self):
        saved_at, casos = cargar_casos()
        self.assertGreaterEqual(len(casos), 10)
        for caso in casos:
            with self.subTest(caso=caso["id"]):
                if caso.get("expectError"):
                    with self.assertRaisesRegex(ValueError, caso["expectError"]):
                        ejecutar_caso(caso, saved_at)
                elif caso.get("golden"):
                    esperado = json.loads((TESTS / "golden" / (caso["id"] + ".json")).read_text(encoding="utf-8"))
                    self.assertEqual(canon(ejecutar_caso(caso, saved_at)), esperado)


if __name__ == "__main__":
    unittest.main()
