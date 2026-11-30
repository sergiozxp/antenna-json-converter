# Estado

## Verificado (0.2.0, rama fix/nec5-y-javascript)
- Listados NEC-5 reales de Momwire Razor2P 0.99.0 (7 decks: dipolo, dipolo sobre suelo real, barrido de 11 frecuencias, V invertida, delta loop, Yagi de 3 elementos, vertical con radiales): impedancia, ganancia de pico, malla del patrón, nulos, versión, potencias y suelo coinciden con los valores de referencia (`tests/fixtures/razor2p/referencia.json`, regresión propia, no certificada).
- Python y JavaScript producen exactamente el mismo JSON en todos los casos de `tests/cases.json`, incluidos los mensajes de error.

## Corregido
- Impedancia NEC-5 con columnas corridas (la fila tiene 12 campos, no 11). Ver CHANGELOG.

## No verificado
- Importación real de estos JSON en NEC2CG («Comparar antenas»): no se recuperó el código del importador. El esquema se dedujo de tres exportaciones.
- nec2c y MININEC solo tienen pruebas sintéticas; BS2 no tiene listado propio.
- Más de una fuente, varios patrones por frecuencia y mallas distintas entre frecuencias: se rechazan con error, no se interpretan.

## Pendiente
- Tarjetas (`cards.*`), `groundModel.cards/modelTypeCodes`, altura de instalación, materiales, polarización, frente/espalda: quedan nulos o vacíos.
- Adaptador openEMS.
- Alinear `engineMeta` con la especificación del protocolo del ejecutor (`meta.json`).
