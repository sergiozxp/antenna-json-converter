"""Regenera tests/golden/*.json con la implementación Python de referencia.

Uso (desde la raíz del repositorio):  python tools/make_golden.py
Revisar el diff antes de confirmar: los golden fijan el contrato de salida
y los comparan tanto las pruebas de Python como las de JavaScript.
"""
import gzip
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


def leer_json(ruta):
    """JSON de un fixture; admite .gz (los resultados reales de Momwire pesan MB)."""
    if str(ruta).endswith(".gz"):
        return json.loads(gzip.decompress(ruta.read_bytes()).decode("utf-8"))
    return json.loads(ruta.read_text(encoding="utf-8"))


def mutar(obj, operaciones):
    """Copia de obj con operaciones {ruta, valor | borrar}. En la ruta, "*" recorre todos los elementos de una lista.
    Solo para derivar casos de prueba de los datos reales (tipo de suelo, patrón ausente, errores)."""
    def aplicar(nodo, ruta, op):
        k = ruta[0]
        claves = range(len(nodo)) if k == "*" else [k]
        for c in claves:
            if len(ruta) == 1:
                if op.get("borrar"):
                    del nodo[c]
                else:
                    nodo[c] = op["valor"]
            else:
                aplicar(nodo[c], ruta[1:], op)
    obj = json.loads(json.dumps(obj))
    for op in operaciones or []:
        aplicar(obj, op["ruta"], op)
    return obj


def ejecutar_caso(caso, saved_at):
    """Convierte un caso de cases.json. Devuelve el dict resultante."""
    entrada = TESTS / caso["input"]
    meta = json.loads((TESTS / caso["meta"]).read_text(encoding="utf-8")) if caso.get("meta") else None
    if caso["engine"] == "momwire-api-3":
        mut = caso.get("mutar", {})
        modelo = mutar(leer_json(TESTS / caso["model"]), mut.get("modelo"))
        resultados = mutar(leer_json(entrada), mut.get("resultados"))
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
