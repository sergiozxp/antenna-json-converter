# Cambios

## 0.3.2
- `momwire-api-3`: los `advisories` del motor se agrupan en `notes`. Momwire repite el mismo aviso largo en cada frecuencia («13 MHz: texto»); ahora cada texto distinto aparece una vez, con el rango de frecuencias donde se emitió («… (35 frecuencias, de 13 a 14.7 MHz)»). `notes` baja de unos 45–110 KB a unos pocos KB. No se pierde ningún texto.

## 0.3.1
- Corregido: el adaptador `momwire-api-3` rechazaba `wire_conductivity` como lista por hilo (la API directa de Momwire la admite). Ahora un valor para todos los hilos da `LD 5 0 0 0 σ`; una lista con valores iguales da lo mismo; una lista con valores distintos da una tarjeta `LD 5 <hilo> 0 0 σ` por hilo (hilo numerado desde 1) y `wireLoss.sigmaSPerM = null` con la fuente indicada. Una lista de otra longitud que `wires` es error.
- Los fixtures sintéticos de `momwire-api-3` se reemplazaron por resultados reales de Momwire 0.99.0 (BS2 y Razor2P, dos antenas) con sus entradas; ver `tests/fixtures/momwire_api/LEEME.md`. Los casos de mapeo y error derivan de ellos.

## 0.3.0
- Nuevo: adaptador de la API directa de Momwire (`momwire-api-3`) en Python (`converters/momwire_api.py`, `convert_momwire_api`) y JavaScript (`js/src/momwire_api.mjs`, `convertMomwireApi`), con salida idéntica. Recibe el JSON de entrada del modelo **y** el JSON de resultados: de la entrada salen geometría, suelo (εr y σ, que la salida no repite), conductividad del hilo y frecuencias (`cards.FR`, `cards.GN`, `cards.LD`, `cards.RP`, `geometryHeights`, `wireLoss`, `conductorMaterials`); de los resultados, impedancia, potencia de entrada y patrón. La entrada canónica se guarda en `sourceText`.
- CLI: `python converter.py --engine momwire-api-3 --model entrada.json resultados.json salida.json`. `--z0` por defecto 50 (con `momwire-api-3`, el `reference_ohm` de los resultados).
- Ganancia nula: el piso de -200 dB de `momwire-api-3` se guarda como `null` (igual que NEC2CG con -999,99 dB). Un patrón ausente es «no disponible» (`pattern.status = "unavailable"`, `gainDb` vacío) y no se confunde con ganancia nula. Valores no numéricos, mallas incompletas o frecuencias sin patrón entre otras con patrón son error.
- Nuevo: `VERSION` (`converter.py`, `js/src/version.mjs`, `js/package.json`) para que las aplicaciones muestren la versión del conversor; una prueba exige que coincidan.
- Sin cambios en el esquema NEC2CG ni en los demás motores (los golden existentes no cambian).
- Corregido (ya en `main` tras 0.2.0): NEC y MININEC aceptan frecuencias con impedancia y sin patrón de radiación (barridos sin THETA/PHI). Los patrones presentes se conservan; no se inventan datos.

## 0.2.0
- Corregido: la impedancia de listados NEC-5 (Momwire Razor2P/BS2) salía con las columnas corridas
  (R = 0,0065 Ω y X = 66,36 Ω en lugar de 66,361 − j38,254 Ω). La fila NEC-5 tiene 12 campos
  (columna extra de fuente); ahora se leen los 9 últimos campos, válidos para NEC-2 y NEC-5.
- Nuevo: se extraen versión del motor (cabecera del listado), potencias, pérdidas y eficiencia
  (presupuesto de potencia) y la descripción del suelo (`ANTENNA ENVIRONMENT`).
- Nuevo: `sourceText` (deck de entrada) y `engineMeta` (versión y SHA-256 informados por el ejecutor);
  si el ejecutor y el listado discrepan en la versión, se anota en `notes`.
- Nuevo: implementación JavaScript (`js/`) idéntica a la de referencia en Python, para NEC2CG.
- Nuevo: pruebas con 7 listados reales de Momwire 0.99.0, archivos golden y equivalencia Python <-> JS.
- Nuevo: con el deck (`sourceText`) se rellenan `cards.FR/GN/GE/RP/LD`, `groundModel` y `conductorMaterials` con el mismo formato que NEC2CG
  (réplica de `comparisonSourceInfo`). Antes quedaban vacíos y «Comparar antenas» no detectaba suelos ni barridos distintos.
  Prueba con copias literales del validador y comparador de NEC2CG (`tests/fixtures/nec2cg`).
- Los saltos de línea se separan solo por CR/LF (antes Python también separaba por \x0c, \x85…).

- MININEC: si el deck de MININEC (FREQ, SWEEP, GROUND, THETA, PHI) se entrega como `sourceText`, el JSON incluye `cards.FR`, `cards.GN` y `cards.RP` equivalentes a las de NEC (`FR 0 n 0 0 f0 paso`, `GN 2 0 0 0 εr σ 0 0`, `RP 0 nθ nφ 1000 θ0 φ0 Δθ Δφ 0 0`), para que NEC2CG pueda compararlo con resultados NEC (exige FR, GN y RP idénticos). Los parámetros son los del deck; el modelo de suelo de MININEC no es el de NEC.

## 0.1.0
- Estructura modular y CLI experimental.
- Adaptadores iniciales NEC y MININEC; pruebas sintéticas.
