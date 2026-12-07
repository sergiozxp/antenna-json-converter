# Antenna JSON Converter

Conversor modular de resultados electromagnéticos al formato JSON de [NEC2CG](https://nec2cg.charlygolf.com/), para CharlyGolf Antenna Runner y otras aplicaciones.

**Versión 0.3.2** (etiquetas `v0.2.0`, `v0.3.0` y `v0.3.1`; 0.3.2 pendiente de etiquetar; el historial está en el [CHANGELOG](CHANGELOG.md)). El contrato observado en tres exportaciones NEC2CG tiene 26 campos principales, `schemaVersion: 1` y `patternSeries.format: nec2c-pattern-series-v2`. El [esquema provisional](schema/nec2cg-v1.json) no sustituye las pruebas de importación en NEC2CG.

El repositorio contiene **una sola especificación de la conversión con dos implementaciones equivalentes**: Python (referencia, `converter.py` y `converters/`) y JavaScript (`js/`, la que usará NEC2CG en el navegador). Una prueba automática exige que ambas den exactamente el mismo JSON. No se duplica el código de conversión en otros repositorios.

## Uso inicial (Python 3)

```sh
python converter.py --engine razor2p dipolo.out dipolo.json
python converter.py --engine nec2 dipolo.out dipolo.json
python converter.py --engine mininec native_output.txt dipolo.json
python converter.py --engine momwire-api-3 --model entrada.json resultados.json dipolo.json   # API directa de Momwire
python -m unittest discover -s tests -v          # Python + equivalencia con JS (necesita Node)
node --test tests/js/converter.test.mjs          # solo JavaScript
python tools/make_golden.py                      # regenera tests/golden (revisar el diff)
```

Opciones nuevas: `--deck deck.nec` (se guarda como `sourceText`), `--meta meta.json` (versión y SHA-256 del motor informados por el ejecutor) y `--saved-at` (marca fija para pruebas). Uso en el navegador: ver [js/README.md](js/README.md).

Opciones: `--reference 7.1` (MHz), `--z0 50` (ohmios). Por defecto se elige la frecuencia simulada más cercana al punto medio del barrido. Los motores se seleccionan explícitamente; no se detectan ni verifican sus versiones todavía.

| Motor | Adaptador | Estado |
|---|---|---|
| Razor2P / BS2 NEC-5 | converters/nec.py, js/src/nec.mjs | Probado con 7 listados reales de Razor2P 0.99.0 (BS2 comparte el formato, sin listado propio todavía) |
| NEC-2c / Momwire NEC-2 | converters/nec.py, js/src/nec.mjs | Solo prueba sintética de la fila de 11 campos; falta un listado real de nec2c |
| MININEC | converters/mininec.py, js/src/mininec.mjs | Experimental, solo prueba sintética |
| Momwire API directa (`momwire-api-3`) | converters/momwire_api.py, js/src/momwire_api.mjs | Recibe entrada + resultados. Probado con resultados reales de Momwire 0.99.0 (BS2 y Razor2P); ver [docs/momwire-api-3.md](docs/momwire-api-3.md) |
| openEMS | Pendiente | Sin implementar |

Se extraen: frecuencia, impedancia, patrón (ganancia total, vertical y horizontal; −999,99 dB pasa a `null`), versión del motor, potencias, pérdidas y eficiencia, y la descripción del suelo. Con el deck (o, en `momwire-api-3`, con la entrada del modelo) se derivan `cards.FR/GN/GE/RP/LD`, el suelo y los materiales. Siguen en `null`/vacío: altura de instalación, polarización, frente/espalda. Ver [estado y limitaciones](docs/estado.md).

## Ampliación

Cada adaptador devuelve bloques por frecuencia con impedancia y puntos angulares. El módulo central normaliza al contrato NEC2CG. Para añadir un motor, incorpora un adaptador, regístralo en ENGINES, aporta listados reales y pruebas de regresión. No inventar parámetros faltantes; usar null. No interpolar mallas sin autorización explícita.

## Validación y distribución

Las pruebas usan listados reales de Razor2P (`tests/fixtures/razor2p`), archivos golden generados por la implementación de referencia y casos sintéticos para los formatos sin listado real. GitHub Actions ejecuta todo en Linux y Windows. La importación de los JSON generados se comprobó en «Comparar antenas» de NEC2CG (ver [estado](docs/estado.md)); faltan listados reales de nec2c, MININEC y BS2 (en formato NEC). El EXE autónomo y la API REST ya no forman parte de este repositorio: el ejecutor vivirá en `sergiozxp/antenna-runner`.

## Referencias de implementación

- [NEC-2c Windows](https://github.com/sergiozxp/nec2c-windows)
- [MININEC Windows](https://github.com/sergiozxp/mininec-windows)
- [Momwire Razor2P Windows](https://github.com/sergiozxp/momwire-nec5-razor2p-windows)
