# Implementación JavaScript

Módulo ES sin dependencias (navegador y Node ≥ 18) que NEC2CG usará para convertir listados en el navegador del usuario. Es un port exacto de la implementación de referencia en Python: ambas producen el mismo JSON, comprobado con los mismos listados reales y con pruebas de equivalencia automáticas (`tests/test_equivalence.py`).

```js
import { convert } from "./src/converter.mjs";

// textoSalida: contenido del .out; textoDeck: contenido del .nec (opcional)
const json = convert(textoSalida, "razor2p", "dipolo_20m.out", {
  sourceText: textoDeck,                                // opcional
  engineMeta: { version: "0.99.0", sha256: "…" },       // opcional: lo informa el ejecutor
  reference: 14.2,                                      // MHz, opcional
  z0: 50,                                               // ohmios, opcional
});
```

- API directa de Momwire (`momwire-api-3`): `convertMomwireApi(entrada, resultados, "nombre.json", { reference, z0, savedAt, engineMeta })`, con los dos JSON ya analizados (`JSON.parse`). Ver [docs/momwire-api-3.md](../docs/momwire-api-3.md).
- `VERSION` (exportada por `converter.mjs`) es la versión del conversor, para mostrarla en la aplicación.
- Motores: `nec2`, `momwire-nec2`, `razor2p`, `bs2`, `mininec`.
- Lanza `Error` con el mismo mensaje en español que la versión Python.
- Leer el listado como texto tal cual (UTF-8 o Latin-1 dan igual: el listado es ASCII). Los saltos CRLF se admiten.
- `sourceText` se guarda siempre con saltos LF.
- No hay un segundo código de conversión en otros repositorios: NEC2CG debe importar estos archivos (`js/src/*.mjs`).

Pruebas: `node --test tests/js/*.test.mjs` desde la raíz del repositorio.
