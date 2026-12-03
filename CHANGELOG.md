# Cambios

## MININEC: patrón opcional
- MININEC acepta frecuencias con impedancia y sin patrón de radiación (barridos sin THETA/PHI), igual que NEC2c. Los patrones presentes se conservan; no se inventan datos.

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

## 0.1.0
- Estructura modular y CLI experimental.
- Adaptadores iniciales NEC y MININEC; pruebas sintéticas.

## MININEC: tarjetas FR/GN/RP derivadas del deck
- Si el deck de MININEC (FREQ, SWEEP, GROUND, THETA, PHI) se entrega como `sourceText`, el JSON incluye `cards.FR`, `cards.GN` y `cards.RP` equivalentes a las de NEC (`FR 0 n 0 0 f0 paso`, `GN 2 0 0 0 εr σ 0 0`, `RP 0 nθ nφ 1000 θ0 φ0 Δθ Δφ 0 0`), para que NEC2CG pueda compararlo con resultados NEC (exige FR, GN y RP idénticos). Los parámetros son los del deck; el modelo de suelo de MININEC no es el de NEC.
