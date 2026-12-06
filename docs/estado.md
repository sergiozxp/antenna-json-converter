# Estado

## Verificado (0.3.1)
- `momwire-api-3`: resultados reales de Momwire 0.99.0 (BS2 y Razor2P) de dos antenas, con sus entradas (`tests/fixtures/momwire_api`); Python y JavaScript dan el mismo JSON. Tres de los JSON convertidos (F vertical BS2 y Razor2P, E plegado BS2) se cargaron en «Comparar antenas» de NEC2CG el 2026-12-06: se aceptaron y se listaron (referencia 13,85 y 14,2 MHz, 35 y 101 patrones RP). NEC2CG rechazó compararlos con el E plegado solo porque el barrido FR difiere (13–14,7 MHz frente a 13,7–14,7 MHz), como exige su comparador.
- Listados NEC-5 reales de Momwire Razor2P 0.99.0 (7 decks: dipolo, dipolo sobre suelo real, barrido de 11 frecuencias, V invertida, delta loop, Yagi de 3 elementos, vertical con radiales): impedancia, ganancia de pico, malla del patrón, nulos, versión, potencias y suelo coinciden con los valores de referencia (`tests/fixtures/razor2p/referencia.json`, regresión propia, no certificada).
- Python y JavaScript producen exactamente el mismo JSON en todos los casos de `tests/cases.json`, incluidos los mensajes de error.

## Corregido
- Impedancia NEC-5 con columnas corridas (la fila tiene 12 campos, no 11). Ver CHANGELOG.

## No verificado
- Importación en NEC2CG: ver «Importación en NEC2CG» abajo; falta probar el resto de las pantallas del editor.
- nec2c y MININEC solo tienen pruebas sintéticas; BS2 no tiene listado propio.
- Más de una fuente, varios patrones por frecuencia y mallas distintas entre frecuencias: se rechazan con error, no se interpretan.

## Importación en NEC2CG
- 2026-12-06: dos JSON generados (`razor2p-dipolo_20m`, `razor2p-dipolo-meta-ejecutor`) se cargaron en «Comparar antenas» del sitio publicado (nec2cg.charlygolf.com) con el selector de archivos JSON: se aceptaron, se listaron con referencia 14,2 MHz y 1 patrón RP, y NEC2CG informó «FR y GN son compatibles».
- Además, las pruebas ejecutan copias literales de `comparisonValidateResultData` y `comparisonCompatibility` (`tests/fixtures/nec2cg/validador.cjs`) sobre todos los golden.
- 2026-12-06: un JSON del adaptador `momwire-api-3` (fixture sintético, ya reemplazado) se cargó junto a `razor2p-dipolo_20m` en «Comparar antenas»: sin errores; solo las advertencias esperadas de malla RP y de tarjetas GE distintas (FR y GN coinciden).

## Pendiente
- Altura de instalación, polarización, frente/espalda: quedan nulos o vacíos. `cards.GE` no se deriva de la entrada de `momwire-api-3` (no hay equivalente), así que la comparación con un listado NEC con `GE` solo avisa.
- Adaptador openEMS.
- Alinear `engineMeta` con la especificación del protocolo del ejecutor (`meta.json`).
