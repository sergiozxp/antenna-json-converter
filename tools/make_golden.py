"""Regenera tests/golden/*.json con la implementación Python de referencia.

Uso (desde la raíz del repositorio):  python tools/make_golden.py
Revisar el diff antes de confirmar: los golden fijan el contrato de salida
y los comparan tanto las pruebas de Python como las de JavaScript.
"""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
from converter import convert, convert_momwire_api  # noqa: E402

TESTS = RAIZ / "tests"


def cargar_casos():
    c = json.loads((TESTS / "cases.json").read_text(encoding="utf-8"))
    return c["savedAt"], c["cases"]


def ejecutar_caso(caso, saved_at):
    """Convierte un caso de cases.json. Devuelve el dict resultante."""
    entrada = TESTS / caso["input"]
    meta = json.loads((TESTS / caso["meta"]).read_text(encoding="utf-8")) if caso.get("meta") else None
    if caso["engine"] == "momwire-api-3":
        modelo = json.loads((TESTS / caso["model"]).read_text(encoding="utf-8"))
        resultados = json.loads(entrada.read_text(encoding="utf-8"))
        return convert_momwire_api(modelo, resultados, entrada.name, caso.get("reference"), caso.get("z0"), saved_at, meta)
    deck = (TESTS / caso["deck"]).read_text(encoding="latin-1") if caso.get("deck") else ""
    return convert(entrada.read_text(encoding="latin-1"), caso["engine"], entrada.name,
                   caso.get("reference"), caso.get("z0", 50), saved_at, deck, meta)


def main():
    saved_at, casos = cargar_casos()
    for caso in casos:
        if not caso.get("golden"):
            continue
        d = ejecutar_caso(caso, saved_at)
        destino = TESTS / "golden" / (caso["id"] + ".json")
        destino.write_text(json.dumps(d, ensure_ascii=False, allow_nan=False, separators=(",", ":"), sort_keys=True) + "\n",
                           encoding="utf-8", newline="\n")
        print("golden:", destino.relative_to(RAIZ))


if __name__ == "__main__":
    main()
